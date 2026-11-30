-- =============================================================================
-- Fase 3B (parte 1) — Recebimentos na receção, packs de sessões, dívida e caixa.
--
-- Regras (Rodrigo, 2026-11-30):
--  * Packs com prazo definido em cada pack (ou sem prazo); a receção prolonga com motivo.
--  * Marcação feita ("Chegou"/"Concluída") sem pagamento nem pack fica em dívida.
--  * Pagamentos só na clínica por agora (online mais tarde, com fornecedor a escolher).
--  * Cada recebimento tem um estado de faturação: por faturar → faturado (com NIF ou a
--    consumidor final). Não existe "sem fatura" (dúvida n.º 28).
--  * Nada se apaga: pagamentos e faturas só se anulam com motivo.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Tipos de pack (Definições → Preçário → Packs)
-- -----------------------------------------------------------------------------
create table public.pack_types (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (length(btrim(name)) between 2 and 100),
  sessions      smallint not null check (sessions between 1 and 200),
  price_cents   integer not null check (price_cents >= 0),
  validity_days smallint check (validity_days between 1 and 1825),
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
comment on column public.pack_types.validity_days is 'Prazo em dias a contar da compra (vazio = sem prazo).';
create unique index pack_types_name_key on public.pack_types (lower(name));
create trigger pack_types_updated_at before update on public.pack_types
  for each row execute function private.set_updated_at();

-- Em que serviços se pode usar cada pack.
create table public.pack_type_services (
  pack_type_id uuid not null references public.pack_types (id) on delete cascade,
  service_id   uuid not null references public.services (id),
  primary key (pack_type_id, service_id)
);
create index pack_type_services_service_idx on public.pack_type_services (service_id);

-- -----------------------------------------------------------------------------
-- Packs vendidos a clientes
-- -----------------------------------------------------------------------------
create table public.client_packs (
  id             uuid primary key default gen_random_uuid(),
  client_id      uuid not null references public.clients (id),
  pack_type_id   uuid not null references public.pack_types (id),
  -- Cópia no momento da venda (mudar o pack nas Definições não muda os vendidos).
  name           text not null,
  sessions_total smallint not null check (sessions_total between 1 and 200),
  price_cents    integer not null check (price_cents >= 0),
  starts_on      date not null default (now() at time zone 'Europe/Lisbon')::date,
  expires_on     date,
  created_by     uuid references public.staff_members (id) default rls.current_staff_id(),
  created_at     timestamptz not null default now(),
  cancelled_at   timestamptz,
  cancelled_by   uuid references public.staff_members (id),
  cancel_reason  text check (length(cancel_reason) <= 200),
  check (expires_on is null or expires_on >= starts_on),
  check ((cancelled_at is null) = (cancel_reason is null))
);
create index client_packs_client_idx on public.client_packs (client_id, created_at desc);

-- Prolongamentos do prazo (com motivo).
create table public.client_pack_changes (
  id          uuid primary key default gen_random_uuid(),
  pack_id     uuid not null references public.client_packs (id),
  old_expires date,
  new_expires date,
  reason      text not null check (length(btrim(reason)) between 3 and 200),
  created_by  uuid references public.staff_members (id) default rls.current_staff_id(),
  created_at  timestamptz not null default now()
);
create index client_pack_changes_pack_idx on public.client_pack_changes (pack_id);

alter table public.appointments add column client_pack_id uuid references public.client_packs (id);
create index appointments_client_pack_idx on public.appointments (client_pack_id) where client_pack_id is not null;
comment on column public.appointments.client_pack_id is
  'Sessão paga por um pack. A sessão fica gasta enquanto a marcação estiver ligada ao pack (cancelar liberta).';

-- Sessões usadas de um pack (marcações não canceladas ligadas a ele).
create function private.pack_used(p_pack uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::int from public.appointments a
   where a.client_pack_id = p_pack and private.is_active_status(a.status);
$$;
revoke all on function private.pack_used(uuid) from public, anon, authenticated;

create function private.billing_error(p_hint text, p_message text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  raise exception '%', p_message using errcode = 'check_violation', hint = p_hint;
end;
$$;

-- Marcação paga por pack: do mesmo cliente, serviço incluído, dentro do prazo e com sessões.
create function private.appointments_check_pack()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.client_packs%rowtype;
  v_day date;
begin
  if new.client_pack_id is null or not private.is_active_status(new.status) then
    return new;
  end if;
  if tg_op = 'UPDATE'
     and new.client_pack_id is not distinct from old.client_pack_id
     and new.service_id = old.service_id and new.client_id = old.client_id
     and new.starts_at = old.starts_at
     and private.is_active_status(old.status) then
    return new;
  end if;
  -- Bloqueia o pack: duas marcações ao mesmo tempo não gastam a última sessão duas vezes.
  select * into p from public.client_packs where id = new.client_pack_id for update;
  if p.id is null or p.client_id <> new.client_id then
    perform private.billing_error('pack_client', 'Este pack não é deste cliente.');
  end if;
  if p.cancelled_at is not null then
    perform private.billing_error('pack_cancelled', 'Este pack foi cancelado.');
  end if;
  if not exists (select 1 from public.pack_type_services
                  where pack_type_id = p.pack_type_id and service_id = new.service_id) then
    perform private.billing_error('pack_service', 'Este pack não inclui este serviço.');
  end if;
  v_day := (new.starts_at at time zone 'Europe/Lisbon')::date;
  if p.expires_on is not null and v_day > p.expires_on then
    perform private.billing_error('pack_expired',
      format('O pack termina a %s.', to_char(p.expires_on, 'DD/MM/YYYY')));
  end if;
  if (select count(*) from public.appointments a
       where a.client_pack_id = p.id and a.id <> new.id
         and private.is_active_status(a.status)) >= p.sessions_total then
    perform private.billing_error('pack_empty', 'Este pack já não tem sessões.');
  end if;
  return new;
end;
$$;
create trigger appointments_check_pack
  before insert or update of client_pack_id, service_id, client_id, starts_at, status
  on public.appointments
  for each row execute function private.appointments_check_pack();

-- -----------------------------------------------------------------------------
-- Pagamentos: de marcações e de packs (além dos do Pilates)
-- -----------------------------------------------------------------------------
alter table public.manual_payments
  add column appointment_id uuid references public.appointments (id),
  add column client_pack_id uuid references public.client_packs (id),
  add constraint manual_payments_appointment_link
    check (kind <> 'appointment' or appointment_id is not null),
  add constraint manual_payments_pack_link
    check (kind <> 'pack' or client_pack_id is not null);
create index manual_payments_appointment_idx on public.manual_payments (appointment_id)
  where appointment_id is not null;
create index manual_payments_pack_idx on public.manual_payments (client_pack_id)
  where client_pack_id is not null;
create index manual_payments_paid_on_idx on public.manual_payments (paid_on);

-- A marcação/pack pago tem de ser do mesmo cliente.
create function private.payments_check_links()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.appointment_id is not null and not exists (
       select 1 from public.appointments where id = new.appointment_id and client_id = new.client_id) then
    perform private.billing_error('payment_client', 'A marcação não é deste cliente.');
  end if;
  if new.client_pack_id is not null and not exists (
       select 1 from public.client_packs where id = new.client_pack_id and client_id = new.client_id) then
    perform private.billing_error('payment_client', 'O pack não é deste cliente.');
  end if;
  return new;
end;
$$;
create trigger manual_payments_check_links
  before insert on public.manual_payments
  for each row execute function private.payments_check_links();

-- -----------------------------------------------------------------------------
-- Faturas dos recebimentos (emitidas no programa de faturação; por agora regista-se
-- à mão o número; com o Moloni ligado, passa a ser automático).
-- Sem linha ativa = "Por faturar".
-- -----------------------------------------------------------------------------
create table public.payment_invoices (
  id          uuid primary key default gen_random_uuid(),
  payment_id  uuid not null references public.manual_payments (id),
  number      text not null check (length(btrim(number)) between 1 and 60),
  issued_on   date not null,
  nif         text check (nif ~ '^[0-9]{9}$'),
  created_by  uuid references public.staff_members (id) default rls.current_staff_id(),
  created_at  timestamptz not null default now(),
  voided_at   timestamptz,
  voided_by   uuid references public.staff_members (id),
  void_reason text check (length(void_reason) <= 200),
  check ((voided_at is null) = (void_reason is null))
);
comment on column public.payment_invoices.nif is 'NIF na fatura (vazio = consumidor final).';
create unique index payment_invoices_one_active on public.payment_invoices (payment_id)
  where voided_at is null;
create trigger payment_invoices_only_void
  before update or delete on public.payment_invoices
  for each row execute function private.payment_only_void();

-- Estado de faturação de um pagamento.
create function private.invoice_state(p_payment uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select case when i.nif is null then 'final' else 'nif' end
      from public.payment_invoices i
     where i.payment_id = p_payment and i.voided_at is null), 'pending');
$$;
revoke all on function private.invoice_state(uuid) from public, anon, authenticated;

-- Valor em dívida de uma marcação (feita, sem pack): preço − desconto − pagamentos.
create function private.appointment_due(p_appt uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(
           greatest(coalesce(a.price_cents, 0) - coalesce(a.discount_cents, 0), 0)
           - coalesce((select sum(p.amount_cents) from public.manual_payments p
                        where p.appointment_id = a.id and p.voided_at is null), 0),
           0)::int
    from public.appointments a
   where a.id = p_appt
     and a.client_pack_id is null
     and a.status in ('arrived', 'completed');
$$;
revoke all on function private.appointment_due(uuid) from public, anon, authenticated;

create function private.pack_paid(p_pack uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(amount_cents), 0)::int from public.manual_payments
   where client_pack_id = p_pack and voided_at is null;
$$;
revoke all on function private.pack_paid(uuid) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.pack_types enable row level security;
alter table public.pack_type_services enable row level security;
alter table public.client_packs enable row level security;
alter table public.client_pack_changes enable row level security;
alter table public.payment_invoices enable row level security;

create policy pack_types_select on public.pack_types
  for select to authenticated using (rls.is_staff());
create policy pack_types_insert on public.pack_types
  for insert to authenticated with check (rls.has_permission('catalog.manage'));
create policy pack_types_update on public.pack_types
  for update to authenticated
  using (rls.has_permission('catalog.manage')) with check (rls.has_permission('catalog.manage'));
create policy pack_type_services_select on public.pack_type_services
  for select to authenticated using (rls.is_staff());
create policy pack_type_services_insert on public.pack_type_services
  for insert to authenticated with check (rls.has_permission('catalog.manage'));
create policy pack_type_services_delete on public.pack_type_services
  for delete to authenticated using (rls.has_permission('catalog.manage'));
-- Packs vendidos: a equipa vê (a agenda mostra-os ao marcar); escrever só por funções.
create policy client_packs_select on public.client_packs
  for select to authenticated using (rls.is_staff());
create policy client_pack_changes_select on public.client_pack_changes
  for select to authenticated using (rls.is_staff());
create policy payment_invoices_select on public.payment_invoices
  for select to authenticated
  using (rls.has_permission('payments.manage') or rls.has_permission('reports.billing'));

select audit.track('public.pack_types');
select audit.track('public.pack_type_services');
select audit.track('public.client_packs');
select audit.track('public.client_pack_changes');
select audit.track('public.payment_invoices');

-- -----------------------------------------------------------------------------
-- Funções
-- -----------------------------------------------------------------------------

-- Guardar um tipo de pack e os serviços onde se usa (RLS aplica-se: catalog.manage).
create function public.pack_type_save(
  p_id uuid, p_name text, p_sessions smallint, p_price_cents integer,
  p_validity_days smallint, p_active boolean, p_services uuid[])
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if coalesce(array_length(p_services, 1), 0) = 0 then
    perform private.billing_error('pack_services', 'Escolhe pelo menos um serviço.');
  end if;
  if p_id is null then
    insert into public.pack_types (name, sessions, price_cents, validity_days, is_active)
    values (btrim(p_name), p_sessions, p_price_cents, p_validity_days, coalesce(p_active, true))
    returning id into v_id;
  else
    update public.pack_types
       set name = btrim(p_name), sessions = p_sessions, price_cents = p_price_cents,
           validity_days = p_validity_days, is_active = coalesce(p_active, true)
     where id = p_id
    returning id into v_id;
    if v_id is null then
      raise exception 'Sem permissão.' using errcode = 'insufficient_privilege', hint = 'no_permission';
    end if;
    delete from public.pack_type_services where pack_type_id = v_id;
  end if;
  insert into public.pack_type_services (pack_type_id, service_id)
  select v_id, s from unnest(p_services) s
  on conflict do nothing;
  return v_id;
end;
$$;

-- Vender um pack (o pagamento regista-se à parte, já ou mais tarde → dívida).
create function public.pack_sell(p_client uuid, p_pack_type uuid, p_starts_on date)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.pack_types%rowtype;
  v_start date := coalesce(p_starts_on, private.lisbon_today());
  v_id uuid;
begin
  perform private.require_permission('payments.manage');
  select * into t from public.pack_types where id = p_pack_type and is_active;
  if t.id is null then
    perform private.billing_error('pack_inactive', 'Este pack não está disponível.');
  end if;
  if not exists (select 1 from public.clients where id = p_client) then
    raise exception 'cliente não encontrado' using errcode = 'no_data_found';
  end if;
  insert into public.client_packs (client_id, pack_type_id, name, sessions_total, price_cents,
                                   starts_on, expires_on)
  values (p_client, t.id, t.name, t.sessions, t.price_cents, v_start,
          case when t.validity_days is null then null else v_start + t.validity_days end)
  returning id into v_id;
  return v_id;
end;
$$;

-- Mudar o prazo (prolongar) com motivo.
create function public.pack_extend(p_pack uuid, p_expires_on date, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.client_packs%rowtype;
begin
  perform private.require_permission('payments.manage');
  select * into p from public.client_packs where id = p_pack for update;
  if p.id is null or p.cancelled_at is not null then
    perform private.billing_error('not_found', 'Pack não encontrado ou cancelado.');
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 3 then
    perform private.billing_error('note_required', 'Escreve o motivo.');
  end if;
  if p_expires_on is not null and p_expires_on < p.starts_on then
    perform private.billing_error('pack_dates', 'A data de fim não pode ser antes do início.');
  end if;
  insert into public.client_pack_changes (pack_id, old_expires, new_expires, reason)
  values (p.id, p.expires_on, p_expires_on, btrim(p_reason));
  update public.client_packs set expires_on = p_expires_on where id = p.id;
end;
$$;

-- Cancelar um pack (ex.: devolução, com nota de crédito no programa de faturação).
-- As sessões já usadas continuam ligadas às marcações.
create function public.pack_cancel(p_pack uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('payments.manage');
  if length(btrim(coalesce(p_reason, ''))) < 3 then
    perform private.billing_error('note_required', 'Escreve o motivo.');
  end if;
  update public.client_packs
     set cancelled_at = now(), cancelled_by = rls.current_staff_id(), cancel_reason = btrim(p_reason)
   where id = p_pack and cancelled_at is null;
  if not found then
    perform private.billing_error('not_found', 'Pack não encontrado ou já cancelado.');
  end if;
end;
$$;

-- Registar a fatura de um recebimento (número, data, NIF ou consumidor final).
create function public.payment_set_invoice(p_payment uuid, p_number text, p_issued_on date, p_nif text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_nif text := nullif(regexp_replace(coalesce(p_nif, ''), '\s', '', 'g'), '');
begin
  perform private.require_permission('payments.manage');
  if not exists (select 1 from public.manual_payments where id = p_payment and voided_at is null) then
    perform private.billing_error('not_found', 'Pagamento não encontrado ou anulado.');
  end if;
  if length(btrim(coalesce(p_number, ''))) = 0 then
    perform private.billing_error('invoice_number', 'Escreve o número da fatura.');
  end if;
  if v_nif is not null and v_nif !~ '^[0-9]{9}$' then
    perform private.billing_error('invoice_nif', 'O NIF tem 9 algarismos.');
  end if;
  if exists (select 1 from public.payment_invoices where payment_id = p_payment and voided_at is null) then
    perform private.billing_error('invoice_exists', 'Este pagamento já tem fatura. Anula-a primeiro para corrigir.');
  end if;
  insert into public.payment_invoices (payment_id, number, issued_on, nif)
  values (p_payment, btrim(p_number), coalesce(p_issued_on, private.lisbon_today()), v_nif)
  returning id into v_id;
  return v_id;
end;
$$;

create function public.payment_invoice_void(p_invoice uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('payments.manage');
  if length(btrim(coalesce(p_reason, ''))) < 3 then
    perform private.billing_error('note_required', 'Escreve o motivo.');
  end if;
  update public.payment_invoices
     set voided_at = now(), voided_by = rls.current_staff_id(), void_reason = btrim(p_reason)
   where id = p_invoice and voided_at is null;
  if not found then
    perform private.billing_error('not_found', 'Fatura não encontrada ou já anulada.');
  end if;
end;
$$;

-- Lista de pagamentos com o estado da fatura (para a conta do cliente e a caixa).
create function private.payment_json(p public.manual_payments)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p.id, 'client_id', p.client_id, 'kind', p.kind, 'amount_cents', p.amount_cents,
    'method', p.method, 'paid_on', p.paid_on, 'note', p.note,
    'appointment_id', p.appointment_id, 'client_pack_id', p.client_pack_id,
    'voided', p.voided_at is not null, 'void_reason', p.void_reason,
    'invoice', (select jsonb_build_object('id', i.id, 'number', i.number,
                                          'issued_on', i.issued_on, 'nif', i.nif)
                  from public.payment_invoices i
                 where i.payment_id = p.id and i.voided_at is null),
    'state', case when p.voided_at is not null then 'voided' else private.invoice_state(p.id) end);
$$;
revoke all on function private.payment_json(public.manual_payments) from public, anon, authenticated;

-- Conta do cliente: packs (sessões, prazo, pago), marcações em dívida, pagamentos.
create function public.client_account(p_client uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('payments.manage');
  return jsonb_build_object(
    'packs', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', cp.id, 'name', cp.name, 'sessions_total', cp.sessions_total,
               'used', private.pack_used(cp.id), 'price_cents', cp.price_cents,
               'paid_cents', private.pack_paid(cp.id), 'starts_on', cp.starts_on,
               'expires_on', cp.expires_on, 'cancelled', cp.cancelled_at is not null,
               'cancel_reason', cp.cancel_reason,
               'services', (select coalesce(jsonb_agg(s.service_id), '[]'::jsonb)
                              from public.pack_type_services s where s.pack_type_id = cp.pack_type_id))
             order by (cp.cancelled_at is null) desc, cp.created_at desc)
        from public.client_packs cp where cp.client_id = p_client), '[]'::jsonb),
    'unpaid', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', a.id, 'starts_at', a.starts_at, 'service', s.name,
               'due_cents', private.appointment_due(a.id),
               'price_cents', greatest(coalesce(a.price_cents, 0) - a.discount_cents, 0))
             order by a.starts_at)
        from public.appointments a
        join public.services s on s.id = a.service_id
       where a.client_id = p_client and private.appointment_due(a.id) > 0), '[]'::jsonb),
    'payments', coalesce((
      select jsonb_agg(private.payment_json(p) order by p.paid_on desc, p.created_at desc)
        from (select * from public.manual_payments where client_id = p_client
               order by paid_on desc, created_at desc limit 100) p), '[]'::jsonb));
end;
$$;

-- Dívida total de um cliente (marcações feitas por pagar + packs por pagar).
create function private.client_debt(p_client uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select (
    coalesce((select sum(private.appointment_due(a.id)) from public.appointments a
               where a.client_id = p_client and a.client_pack_id is null
                 and a.status in ('arrived', 'completed')), 0)
  + coalesce((select sum(greatest(cp.price_cents - private.pack_paid(cp.id), 0))
                from public.client_packs cp
               where cp.client_id = p_client and cp.cancelled_at is null), 0))::int;
$$;
revoke all on function private.client_debt(uuid) from public, anon, authenticated;

-- Resumo para a marcação: o que deve, packs que servem para este serviço.
create function public.appointment_billing(p_appt uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  a public.appointments%rowtype;
begin
  perform private.require_permission('payments.manage');
  select * into a from public.appointments where id = p_appt;
  if a.id is null then raise exception 'marcação não encontrada' using errcode = 'no_data_found'; end if;
  return jsonb_build_object(
    'price_cents', greatest(coalesce(a.price_cents, 0) - a.discount_cents, 0),
    'paid_cents', coalesce((select sum(amount_cents) from public.manual_payments
                             where appointment_id = a.id and voided_at is null), 0),
    'client_pack_id', a.client_pack_id,
    'client_debt_cents', private.client_debt(a.client_id),
    'payments', coalesce((select jsonb_agg(private.payment_json(p) order by p.created_at)
                            from public.manual_payments p where p.appointment_id = a.id), '[]'::jsonb),
    'packs', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', cp.id, 'name', cp.name,
               'remaining', cp.sessions_total - private.pack_used(cp.id), 'expires_on', cp.expires_on)
             order by cp.expires_on nulls last)
        from public.client_packs cp
       where cp.client_id = a.client_id and cp.cancelled_at is null
         and (cp.expires_on is null or cp.expires_on >= (a.starts_at at time zone 'Europe/Lisbon')::date)
         and exists (select 1 from public.pack_type_services t
                      where t.pack_type_id = cp.pack_type_id and t.service_id = a.service_id)
         and (cp.id = a.client_pack_id or private.pack_used(cp.id) < cp.sessions_total)), '[]'::jsonb));
end;
$$;

-- Caixa: totais de um período por forma de pagamento e por estado da fatura,
-- e listas de pagamentos por faturar e de quem deve.
create function public.cash_summary(p_from date, p_to date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (rls.has_permission('payments.manage') or rls.has_permission('reports.billing')
          or auth.role() = 'service_role') then
    raise exception 'Sem permissão.' using errcode = 'insufficient_privilege', hint = 'no_permission';
  end if;
  if p_to < p_from or p_to - p_from > 400 then
    perform private.billing_error('range', 'Período inválido (máximo ~1 ano).');
  end if;
  return jsonb_build_object(
    'totals', coalesce((
      select jsonb_agg(jsonb_build_object('method', t.method, 'state', t.state,
                                          'count', t.n, 'amount_cents', t.total))
        from (select p.method, private.invoice_state(p.id) as state,
                     count(*)::int as n, sum(p.amount_cents)::bigint as total
                from public.manual_payments p
               where p.voided_at is null and p.paid_on between p_from and p_to
               group by 1, 2) t), '[]'::jsonb),
    'payments', coalesce((
      select jsonb_agg(private.payment_json(p) || jsonb_build_object('client_name', c.full_name, 'client_nif', c.nif)
                       order by p.paid_on desc, p.created_at desc)
        from public.manual_payments p
        join public.clients c on c.id = p.client_id
       where p.paid_on between p_from and p_to), '[]'::jsonb),
    -- Por faturar: todos, de qualquer data (para nada ficar esquecido).
    'pending', coalesce((
      select jsonb_agg(private.payment_json(p) || jsonb_build_object('client_name', c.full_name, 'client_nif', c.nif)
                       order by p.paid_on, p.created_at)
        from public.manual_payments p
        join public.clients c on c.id = p.client_id
       where p.voided_at is null and private.invoice_state(p.id) = 'pending'), '[]'::jsonb),
    'debtors', coalesce((
      select jsonb_agg(jsonb_build_object('client_id', d.id, 'client_name', d.full_name,
                                          'debt_cents', d.debt) order by d.debt desc)
        from (select c.id, c.full_name, private.client_debt(c.id) as debt
                from public.clients c
               where exists (select 1 from public.appointments a
                              where a.client_id = c.id and a.client_pack_id is null
                                and a.status in ('arrived', 'completed'))
                  or exists (select 1 from public.client_packs cp
                              where cp.client_id = c.id and cp.cancelled_at is null)) d
       where d.debt > 0), '[]'::jsonb));
end;
$$;

-- Portal: os packs do próprio cliente (sessões que restam e prazo).
create function public.portal_packs()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'name', cp.name, 'sessions_total', cp.sessions_total,
           'remaining', cp.sessions_total - private.pack_used(cp.id), 'expires_on', cp.expires_on)
         order by cp.created_at desc), '[]'::jsonb)
    from public.client_packs cp
   where cp.client_id = private.current_client_id()
     and cp.cancelled_at is null
     and (cp.expires_on is null or cp.expires_on >= private.lisbon_today());
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'public.pack_type_save(uuid, text, smallint, integer, smallint, boolean, uuid[])',
    'public.pack_sell(uuid, uuid, date)',
    'public.pack_extend(uuid, date, text)',
    'public.pack_cancel(uuid, text)',
    'public.payment_set_invoice(uuid, text, date, text)',
    'public.payment_invoice_void(uuid, text)',
    'public.client_account(uuid)',
    'public.appointment_billing(uuid)',
    'public.cash_summary(date, date)',
    'public.portal_packs()'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;
revoke all on function private.billing_error(text, text) from public, anon, authenticated;
