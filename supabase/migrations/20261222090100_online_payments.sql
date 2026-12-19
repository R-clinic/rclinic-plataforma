-- =============================================================================
-- Pagamentos online — parte A (pedido do Rodrigo, 2026-12-19).
--
-- O cliente paga por MB WAY ou referência Multibanco, na área de cliente ou por um
-- link enviado pela receção. Cada possibilidade tem um interruptor (Definições →
-- Pagamentos online), todos desligados por omissão:
--   1. mensalidade do Pilates     (allow_pilates)
--   2. packs                      (allow_packs)
--   3. consultas feitas em dívida (allow_debts)
--   7. pedido de pagamento por email, enviado pela receção (allow_requests)
-- (4, 5 e 6 — pagar ao marcar, antes da consulta e aulas avulsas — chegam nas partes B e C.)
--
-- Regras:
--  * A BD decide o que se pode pagar e quanto (o cliente só escolhe as linhas).
--  * Um pagamento em curso "guarda" as suas linhas: não entram noutro pagamento online.
--  * Só o servidor (chave secreta), depois de o fornecedor confirmar, regista o
--    pagamento: cria os recebimentos (manual_payments, ligados a online_payments) e,
--    com o Moloni ligado, pede logo a fatura-recibo (NIF da ficha; email se houver).
--  * Dinheiro recebido nunca se perde: se, entretanto, a linha já foi paga na receção,
--    o valor fica como "Outro" e o pagamento online fica marcado "para rever".
--  * Nada se apaga. O link do pedido não mostra nomes nem o que se paga (só o valor).
--  * O telemóvel do MB WAY não se guarda (só os 3 últimos algarismos).
-- =============================================================================

alter table public.manual_payments add column online_payment_id uuid;
comment on column public.manual_payments.online_payment_id is
  'Recebimento criado por um pagamento online (MB WAY / referência Multibanco).';

-- -----------------------------------------------------------------------------
-- Definições
-- -----------------------------------------------------------------------------
create table public.online_payment_settings (
  id               boolean primary key default true check (id),
  allow_pilates    boolean not null default false,
  allow_packs      boolean not null default false,
  allow_debts      boolean not null default false,
  allow_requests   boolean not null default false,
  method_mbway     boolean not null default true,
  method_reference boolean not null default true,
  reference_days   smallint not null default 3 check (reference_days between 1 and 30),
  request_days     smallint not null default 7 check (request_days between 1 and 60),
  updated_at       timestamptz not null default now(),
  check (method_mbway or method_reference)
);
comment on table public.online_payment_settings is
  'O que os clientes podem pagar online e como. Muda quem tem billing.manage.';
insert into public.online_payment_settings default values;
alter table public.online_payment_settings enable row level security;
create policy online_payment_settings_select on public.online_payment_settings
  for select to authenticated
  using (rls.has_permission('billing.manage') or rls.has_permission('payments.manage'));
create policy online_payment_settings_update on public.online_payment_settings
  for update to authenticated
  using (rls.has_permission('billing.manage')) with check (rls.has_permission('billing.manage'));
revoke all on public.online_payment_settings from anon, authenticated;
grant select, update on public.online_payment_settings to authenticated;
create trigger online_payment_settings_updated_at before update on public.online_payment_settings
  for each row execute function private.set_updated_at();
select audit.track('public.online_payment_settings');

-- -----------------------------------------------------------------------------
-- Pedidos de pagamento enviados pela receção (link por email)
-- -----------------------------------------------------------------------------
create table public.payment_requests (
  id            uuid primary key default gen_random_uuid(),
  client_id     uuid not null references public.clients (id),
  -- Código do link (/pagar/<código>): aleatório, impossível de adivinhar.
  code          text not null unique default encode(extensions.gen_random_bytes(18), 'hex'),
  lines         jsonb not null check (jsonb_typeof(lines) = 'array' and jsonb_array_length(lines) between 1 and 30),
  amount_cents  integer not null check (amount_cents between 1 and 1000000),
  status        text not null default 'open' check (status in ('open', 'paid', 'cancelled')),
  expires_at    timestamptz not null,
  email_status  text check (email_status in ('sent', 'test', 'failed', 'no_email')),
  email_error   text check (length(email_error) <= 300),
  created_by    uuid references public.staff_members (id) default rls.current_staff_id(),
  created_at    timestamptz not null default now(),
  paid_at       timestamptz,
  cancelled_at  timestamptz,
  cancelled_by  uuid references public.staff_members (id),
  cancel_reason text check (length(cancel_reason) <= 200),
  updated_at    timestamptz not null default now(),
  check ((status = 'cancelled') = (cancelled_at is not null)),
  check ((cancelled_at is null) = (cancel_reason is null))
);
comment on table public.payment_requests is
  'Pedidos de pagamento enviados por email (link /pagar/<código>). O link só mostra o valor.';
create index payment_requests_client_idx on public.payment_requests (client_id, created_at desc);
create trigger payment_requests_updated_at before update on public.payment_requests
  for each row execute function private.set_updated_at();
alter table public.payment_requests enable row level security;
-- Leitura pela app só com payments.manage e sem o código (o link só sai por funções).
create policy payment_requests_select on public.payment_requests
  for select to authenticated using (rls.has_permission('payments.manage'));
revoke all on public.payment_requests from anon, authenticated;
grant select (id, client_id, lines, amount_cents, status, expires_at, email_status, created_by,
              created_at, paid_at, cancelled_at, cancel_reason)
  on public.payment_requests to authenticated;
select audit.track('public.payment_requests');

-- -----------------------------------------------------------------------------
-- Pagamentos online (um por tentativa)
-- -----------------------------------------------------------------------------
create table public.online_payments (
  id            uuid primary key default gen_random_uuid(),
  client_id     uuid not null references public.clients (id),
  request_id    uuid references public.payment_requests (id),
  method        text not null check (method in ('mbway', 'mb_reference')),
  amount_cents  integer not null check (amount_cents between 1 and 1000000),
  -- [{key, kind, label, amount_cents, plan_id?, month?, client_pack_id?, appointment_id?}]
  lines         jsonb not null check (jsonb_typeof(lines) = 'array' and jsonb_array_length(lines) between 1 and 30),
  status        text not null default 'pending'
                check (status in ('pending', 'paid', 'failed', 'cancelled')),
  provider      text not null check (length(provider) between 1 and 40),
  provider_ref  text check (length(provider_ref) <= 200),
  mb_entity     text check (mb_entity ~ '^[0-9]{5}$'),
  mb_reference  text check (mb_reference ~ '^[0-9]{9}$'),
  phone_hint    text check (phone_hint ~ '^[0-9]{3}$'),
  expires_at    timestamptz not null,
  paid_at       timestamptz,
  error         text check (length(error) <= 300),
  needs_review  boolean not null default false,
  review_note   text check (length(review_note) <= 300),
  reviewed_at   timestamptz,
  reviewed_by   uuid references public.staff_members (id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check ((status = 'paid') = (paid_at is not null))
);
comment on table public.online_payments is
  'Pagamentos online (MB WAY / referência Multibanco). Escrita só por funções; confirmação só pelo servidor.';
create index online_payments_client_idx on public.online_payments (client_id, created_at desc);
create index online_payments_created_idx on public.online_payments (created_at desc);
create index online_payments_pending_idx on public.online_payments (client_id) where status = 'pending';
create unique index online_payments_provider_ref_key on public.online_payments (provider, provider_ref)
  where provider_ref is not null;
create trigger online_payments_updated_at before update on public.online_payments
  for each row execute function private.set_updated_at();
alter table public.online_payments enable row level security;
create policy online_payments_select on public.online_payments
  for select to authenticated using (rls.has_permission('payments.manage'));
revoke all on public.online_payments from anon, authenticated;
grant select on public.online_payments to authenticated;
select audit.track('public.online_payments');

alter table public.manual_payments
  add constraint manual_payments_online_fk foreign key (online_payment_id) references public.online_payments (id);
create index manual_payments_online_idx on public.manual_payments (online_payment_id)
  where online_payment_id is not null;

-- Nada se apaga.
create function private.online_no_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Os pagamentos online não se apagam.' using errcode = 'insufficient_privilege';
end;
$$;
revoke all on function private.online_no_delete() from public, anon, authenticated;
create trigger online_payments_no_delete before delete on public.online_payments
  for each row execute function private.online_no_delete();
create trigger payment_requests_no_delete before delete on public.payment_requests
  for each row execute function private.online_no_delete();

-- "janeiro de 2027"
create function private.month_label(p_month date)
returns text
language sql
immutable
set search_path = ''
as $$
  select (array['janeiro','fevereiro','março','abril','maio','junho','julho','agosto',
                'setembro','outubro','novembro','dezembro'])[extract(month from p_month)::int]
         || ' de ' || extract(year from p_month)::int;
$$;
revoke all on function private.month_label(date) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- O que um cliente pode pagar (linhas com chave estável)
--   m:<plano>:<mês>  mensalidade do Pilates (por pagar, até ao mês seguinte)
--   p:<pack>         pack por pagar (o que falta)
--   a:<marcação>     consulta "Chegou"/"Concluída" por pagar
-- p_kinds: que tipos entram ('pilates', 'pack', 'appointment').
-- Linhas já guardadas por um pagamento online em curso não aparecem.
-- -----------------------------------------------------------------------------
create function private.client_payables(p_client uuid, p_kinds text[])
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with held as (
    select l ->> 'key' as key
      from public.online_payments op
     cross join lateral jsonb_array_elements(op.lines) l
     where op.client_id = p_client and op.status = 'pending' and op.expires_at > now()
  ), lines as (
    select 'm:' || m.plan_id || ':' || m.month as key, 'pilates' as kind,
           'Pilates ' || m.product_name || ' — ' || private.month_label(m.month) as label,
           m.price_cents as amount_cents, m.due_on, (m.due_on <= private.lisbon_today()) as overdue,
           jsonb_build_object('plan_id', m.plan_id, 'month', m.month) as refs, m.month::text as sort
      from private.pilates_months(
             p_client,
             coalesce((select min(pp.starts_on) from public.pilates_plans pp
                        where pp.client_id = p_client and pp.cancelled_at is null), private.lisbon_today()),
             (date_trunc('month', private.lisbon_today()) + interval '1 month')::date) m
     where 'pilates' = any (p_kinds) and m.payment_id is null and m.price_cents > 0
    union all
    select 'p:' || cp.id, 'pack', cp.name,
           cp.price_cents - private.pack_paid(cp.id), cp.starts_on, true,
           jsonb_build_object('client_pack_id', cp.id), cp.starts_on::text
      from public.client_packs cp
     where 'pack' = any (p_kinds) and cp.client_id = p_client and cp.cancelled_at is null
       and cp.price_cents - private.pack_paid(cp.id) > 0
    union all
    select 'a:' || a.id, 'appointment',
           'Consulta de ' || to_char(a.starts_at at time zone 'Europe/Lisbon', 'DD/MM/YYYY'),
           private.appointment_due(a.id), (a.starts_at at time zone 'Europe/Lisbon')::date, true,
           jsonb_build_object('appointment_id', a.id), a.starts_at::text
      from public.appointments a
     where 'appointment' = any (p_kinds) and a.client_id = p_client and a.client_pack_id is null
       and a.status in ('arrived', 'completed') and private.appointment_due(a.id) > 0
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'key', l.key, 'kind', l.kind, 'label', l.label, 'amount_cents', l.amount_cents,
           'due_on', l.due_on, 'overdue', l.overdue) || l.refs
         order by l.kind = 'pilates', l.sort), '[]'::jsonb)
    from lines l
   where l.key not in (select h.key from held h where h.key is not null);
$$;
revoke all on function private.client_payables(uuid, text[]) from public, anon, authenticated;

-- Tipos ligados nas Definições (para o portal).
create function private.online_kinds()
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select array_remove(array[
           case when s.allow_pilates then 'pilates' end,
           case when s.allow_packs then 'pack' end,
           case when s.allow_debts then 'appointment' end], null)
    from public.online_payment_settings s;
$$;
revoke all on function private.online_kinds() from public, anon, authenticated;

-- Escolhe linhas pelas chaves (todas têm de existir e estar disponíveis).
create function private.pick_payables(p_client uuid, p_kinds text[], p_keys text[])
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_all jsonb := private.client_payables(p_client, p_kinds);
  v_out jsonb;
begin
  if coalesce(cardinality(p_keys), 0) = 0 or cardinality(p_keys) > 30 then
    perform private.billing_error('online_lines', 'Escolhe o que quer pagar.');
  end if;
  select coalesce(jsonb_agg(l), '[]'::jsonb) into v_out
    from jsonb_array_elements(v_all) l
   where l ->> 'key' = any (p_keys);
  if jsonb_array_length(v_out) <> (select count(distinct k) from unnest(p_keys) k) then
    perform private.billing_error('online_changed',
      'Alguma coisa já não está por pagar (ou já tem um pagamento em curso). Atualize a página.');
  end if;
  return v_out;
end;
$$;
revoke all on function private.pick_payables(uuid, text[], text[]) from public, anon, authenticated;

create function private.lines_total(p_lines jsonb)
returns integer
language sql
immutable
set search_path = ''
as $$
  select coalesce(sum((l ->> 'amount_cents')::int), 0)::int from jsonb_array_elements(p_lines) l;
$$;
revoke all on function private.lines_total(jsonb) from public, anon, authenticated;

-- Cria a tentativa de pagamento (MB WAY: alguns minutos; referência: dias das Definições).
create function private.online_payment_create(p_client uuid, p_request uuid, p_lines jsonb,
                                              p_method text, p_provider text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.online_payment_settings%rowtype;
  v_total integer := private.lines_total(p_lines);
  v_row public.online_payments%rowtype;
begin
  select * into s from public.online_payment_settings;
  if p_method is null or p_method not in ('mbway', 'mb_reference')
     or (p_method = 'mbway' and not s.method_mbway)
     or (p_method = 'mb_reference' and not s.method_reference) then
    perform private.billing_error('online_method', 'Escolha MB WAY ou referência Multibanco.');
  end if;
  if p_provider is null or length(p_provider) not between 1 and 40 then
    perform private.billing_error('online_provider', 'Pagamentos online indisponíveis.');
  end if;
  if v_total < 1 or v_total > 1000000 then
    perform private.billing_error('online_amount', 'Valor inválido.');
  end if;
  insert into public.online_payments (client_id, request_id, method, amount_cents, lines, provider, expires_at)
  values (p_client, p_request, p_method, v_total, p_lines, p_provider,
          case when p_method = 'mbway' then now() + interval '6 minutes'
               else now() + make_interval(days => s.reference_days) end)
  returning * into v_row;
  return jsonb_build_object('id', v_row.id, 'amount_cents', v_row.amount_cents,
                            'method', v_row.method, 'expires_at', v_row.expires_at);
end;
$$;
revoke all on function private.online_payment_create(uuid, uuid, jsonb, text, text) from public, anon, authenticated;

-- Para o cliente: o pagamento visto de fora (sem notas internas).
create function private.online_payment_json(op public.online_payments)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', op.id, 'method', op.method, 'amount_cents', op.amount_cents,
    'status', case when op.status = 'pending' and op.expires_at <= now() then 'expired' else op.status end,
    'mb_entity', op.mb_entity, 'mb_reference', op.mb_reference, 'phone_hint', op.phone_hint,
    'expires_at', op.expires_at, 'paid_at', op.paid_at, 'created_at', op.created_at,
    'lines', (select coalesce(jsonb_agg(jsonb_build_object('label', l ->> 'label',
                                                           'amount_cents', (l ->> 'amount_cents')::int)), '[]'::jsonb)
                from jsonb_array_elements(op.lines) l));
$$;
revoke all on function private.online_payment_json(public.online_payments) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Portal do cliente
-- -----------------------------------------------------------------------------
create function public.portal_online_payments_open()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.current_client_id() is not null and cardinality(private.online_kinds()) > 0;
$$;

create function public.portal_payables()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_client uuid := private.current_client_id();
  s public.online_payment_settings%rowtype;
begin
  if v_client is null then
    raise exception 'Sem ficha de cliente.' using errcode = 'insufficient_privilege';
  end if;
  select * into s from public.online_payment_settings;
  return jsonb_build_object(
    'open', cardinality(private.online_kinds()) > 0,
    'methods', jsonb_build_object('mbway', s.method_mbway, 'mb_reference', s.method_reference),
    'lines', case when cardinality(private.online_kinds()) > 0
                  then private.client_payables(v_client, private.online_kinds()) else '[]'::jsonb end,
    'payments', coalesce((
      select jsonb_agg(private.online_payment_json(op) order by op.created_at desc)
        from (select * from public.online_payments
               where client_id = v_client
                 and (status = 'paid' or (status = 'pending' and expires_at > now()))
               order by created_at desc limit 10) op), '[]'::jsonb));
end;
$$;

create function public.portal_payment_start(p_keys text[], p_method text, p_provider text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_client uuid := private.current_client_id();
begin
  if v_client is null then
    raise exception 'Sem ficha de cliente.' using errcode = 'insufficient_privilege';
  end if;
  if cardinality(private.online_kinds()) = 0 then
    perform private.billing_error('online_off', 'Os pagamentos online não estão disponíveis.');
  end if;
  -- Um pagamento de cada vez: o cliente não fica com vários pedidos em aberto ao mesmo tempo.
  perform 1 from public.clients where id = v_client for update;
  if (select count(*) from public.online_payments
       where client_id = v_client and status = 'pending' and expires_at > now()) >= 3 then
    perform private.billing_error('online_too_many', 'Já tem pagamentos em curso. Conclua-os primeiro.');
  end if;
  return private.online_payment_create(
    v_client, null, private.pick_payables(v_client, private.online_kinds(), p_keys), p_method, p_provider);
end;
$$;

create function public.portal_online_payment(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select private.online_payment_json(op)
    from public.online_payments op
   where op.id = p_id and op.client_id = private.current_client_id();
$$;

-- -----------------------------------------------------------------------------
-- Pedido de pagamento por email (receção) e o link público /pagar/<código>
-- -----------------------------------------------------------------------------
-- O que se pode pedir a um cliente (todos os tipos, para a receção escolher).
create function public.client_payables_staff(p_client uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('payments.manage');
  return jsonb_build_object(
    'enabled', (select allow_requests from public.online_payment_settings),
    'has_email', exists (select 1 from public.clients c
                          where c.id = p_client and nullif(btrim(coalesce(c.email, '')), '') is not null),
    'lines', private.client_payables(p_client, array['pilates', 'pack', 'appointment']),
    'requests', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', r.id, 'amount_cents', r.amount_cents, 'lines', r.lines,
               'status', case when r.status = 'open' and r.expires_at <= now() then 'expired' else r.status end,
               'expires_at', r.expires_at, 'email_status', r.email_status,
               'created_at', r.created_at, 'paid_at', r.paid_at, 'cancel_reason', r.cancel_reason)
             order by r.created_at desc)
        from (select * from public.payment_requests where client_id = p_client
               order by created_at desc limit 20) r), '[]'::jsonb));
end;
$$;

create function public.payment_request_create(p_client uuid, p_keys text[])
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lines jsonb;
  v_row public.payment_requests%rowtype;
begin
  perform private.require_permission('payments.manage');
  if not (select allow_requests from public.online_payment_settings) then
    perform private.billing_error('online_off', 'Os pedidos de pagamento estão desligados (Definições → Pagamentos online).');
  end if;
  if not exists (select 1 from public.clients where id = p_client) then
    raise exception 'cliente não encontrado' using errcode = 'no_data_found';
  end if;
  v_lines := private.pick_payables(p_client, array['pilates', 'pack', 'appointment'], p_keys);
  insert into public.payment_requests (client_id, lines, amount_cents, expires_at)
  values (p_client, v_lines, private.lines_total(v_lines),
          now() + make_interval(days => (select request_days from public.online_payment_settings)))
  returning * into v_row;
  return jsonb_build_object('id', v_row.id, 'code', v_row.code, 'amount_cents', v_row.amount_cents,
                            'expires_at', v_row.expires_at);
end;
$$;

-- Para o servidor enviar o email (só service_role): código, email e primeiro nome.
create function public.payment_request_for_email(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('code', r.code, 'amount_cents', r.amount_cents, 'expires_at', r.expires_at,
                            'email', nullif(btrim(coalesce(c.email, '')), ''),
                            'first_name', split_part(btrim(c.full_name), ' ', 1))
    from public.payment_requests r
    join public.clients c on c.id = r.client_id
   where r.id = p_id;
$$;

create function public.payment_request_mark_email(p_id uuid, p_status text, p_error text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.payment_requests
     set email_status = p_status, email_error = left(p_error, 300)
   where id = p_id;
$$;

create function public.payment_request_cancel(p_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('payments.manage');
  if length(btrim(coalesce(p_reason, ''))) not between 3 and 200 then
    perform private.billing_error('note_required', 'Escreve o motivo.');
  end if;
  update public.payment_requests
     set status = 'cancelled', cancelled_at = now(), cancelled_by = rls.current_staff_id(),
         cancel_reason = btrim(p_reason)
   where id = p_id and status = 'open';
  if not found then
    perform private.billing_error('not_found', 'Já não existe ou já foi pago/anulado.');
  end if;
end;
$$;

-- Link público: só o valor, a validade e as formas de pagamento (nada de nomes).
create function public.payment_request_view(p_code text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'amount_cents', r.amount_cents,
    'status', case when r.status = 'open' and r.expires_at <= now() then 'expired' else r.status end,
    'expires_at', r.expires_at,
    'methods', jsonb_build_object('mbway', s.method_mbway, 'mb_reference', s.method_reference),
    'enabled', s.allow_requests,
    'pending', (select private.online_payment_json(op) from public.online_payments op
                 where op.request_id = r.id and op.status = 'pending' and op.expires_at > now()
                 order by op.created_at desc limit 1))
    from public.payment_requests r
   cross join public.online_payment_settings s
   where r.code = p_code and length(p_code) = 36;
$$;

create function public.payment_request_start(p_code text, p_method text, p_provider text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.payment_requests%rowtype;
  v_now jsonb;
begin
  select * into r from public.payment_requests where code = p_code and length(p_code) = 36 for update;
  if r.id is null or r.status <> 'open' or r.expires_at <= now()
     or not (select allow_requests from public.online_payment_settings) then
    perform private.billing_error('online_request', 'Este pedido de pagamento já não está válido.');
  end if;
  if (select count(*) from public.online_payments
       where request_id = r.id and status = 'pending' and expires_at > now()) >= 3 then
    perform private.billing_error('online_too_many', 'Já há pagamentos em curso para este pedido.');
  end if;
  -- Confirma que tudo continua por pagar (a receção pode ter recebido entretanto).
  v_now := private.client_payables(r.client_id, array['pilates', 'pack', 'appointment']);
  if exists (select 1 from jsonb_array_elements(r.lines) l
              where not exists (select 1 from jsonb_array_elements(v_now) n
                                 where n ->> 'key' = l ->> 'key'
                                   and (n ->> 'amount_cents')::int >= (l ->> 'amount_cents')::int)) then
    perform private.billing_error('online_changed',
      'Este pedido mudou entretanto. Fale com a receção da Rclinic.');
  end if;
  return private.online_payment_create(r.client_id, r.id, r.lines, p_method, p_provider);
end;
$$;

create function public.payment_request_payment(p_code text, p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select private.online_payment_json(op)
    from public.online_payments op
    join public.payment_requests r on r.id = op.request_id
   where op.id = p_id and r.code = p_code and length(p_code) = 36;
$$;

-- -----------------------------------------------------------------------------
-- Servidor (chave secreta): resposta do fornecedor e confirmação do pagamento
-- -----------------------------------------------------------------------------
create function public.online_payment_attach(p_id uuid, p_provider_ref text, p_entity text,
                                             p_reference text, p_phone_hint text, p_expires_at timestamptz)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.online_payments
     set provider_ref = coalesce(p_provider_ref, provider_ref),
         mb_entity = coalesce(p_entity, mb_entity),
         mb_reference = coalesce(p_reference, mb_reference),
         phone_hint = coalesce(p_phone_hint, phone_hint),
         expires_at = coalesce(p_expires_at, expires_at)
   where id = p_id and status = 'pending';
$$;

create function public.online_payment_fail(p_id uuid, p_error text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.online_payments set status = 'failed', error = left(p_error, 300)
   where id = p_id and status = 'pending';
$$;

-- O fornecedor confirmou que o dinheiro entrou. Idempotente (pode chegar duas vezes).
create function public.online_payment_confirm(p_id uuid, p_provider_ref text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  op public.online_payments%rowtype;
  l jsonb;
  v_left integer;
  v_amount integer;
  v_extra integer;
  v_id uuid;
  v_ids uuid[] := '{}';
  v_review text[] := '{}';
  v_method public.payment_method;
  v_today date := private.lisbon_today();
  v_nif text;
  v_job uuid;
  v_month date;
  v_row record;
begin
  select * into op from public.online_payments where id = p_id for update;
  if op.id is null then
    raise exception 'pagamento online não encontrado' using errcode = 'no_data_found';
  end if;
  if op.status = 'paid' then
    return jsonb_build_object('id', op.id, 'already', true);
  end if;
  v_method := (case op.method when 'mbway' then 'mbway' else 'mb_reference' end)::public.payment_method;

  -- Os recebimentos do pagamento online pedem a fatura de uma só vez (abaixo).
  perform set_config('rclinic.sale_checkout', 'on', true);
  perform 1 from public.clients where id = op.client_id for update;

  for l in select * from jsonb_array_elements(op.lines) loop
    v_amount := (l ->> 'amount_cents')::int;
    v_extra := 0;
    if l ->> 'kind' = 'pilates' then
      v_month := (l ->> 'month')::date;
      select * into v_row from private.pilates_months(op.client_id, v_month, v_month);
      if v_row.plan_id is null or v_row.payment_id is not null then
        v_extra := v_amount;
      else
        insert into public.manual_payments (client_id, kind, plan_id, period_month, amount_cents, method,
                                            paid_on, online_payment_id)
        values (op.client_id, 'pilates_monthly', v_row.plan_id, v_month, v_amount, v_method, v_today, op.id)
        returning id into v_id;
        v_ids := v_ids || v_id;
      end if;
    elsif l ->> 'kind' = 'pack' then
      select cp.price_cents - private.pack_paid(cp.id) into v_left
        from public.client_packs cp
       where cp.id = (l ->> 'client_pack_id')::uuid and cp.client_id = op.client_id and cp.cancelled_at is null;
      v_left := greatest(coalesce(v_left, 0), 0);
      if least(v_left, v_amount) > 0 then
        insert into public.manual_payments (client_id, kind, client_pack_id, amount_cents, method, paid_on,
                                            online_payment_id)
        values (op.client_id, 'pack', (l ->> 'client_pack_id')::uuid, least(v_left, v_amount), v_method,
                v_today, op.id)
        returning id into v_id;
        v_ids := v_ids || v_id;
      end if;
      v_extra := v_amount - least(v_left, v_amount);
    elsif l ->> 'kind' = 'appointment' then
      v_left := coalesce(private.appointment_due((l ->> 'appointment_id')::uuid), 0);
      if least(v_left, v_amount) > 0 then
        insert into public.manual_payments (client_id, kind, appointment_id, amount_cents, method, paid_on,
                                            online_payment_id)
        values (op.client_id, 'appointment', (l ->> 'appointment_id')::uuid, least(v_left, v_amount),
                v_method, v_today, op.id)
        returning id into v_id;
        v_ids := v_ids || v_id;
      end if;
      v_extra := v_amount - least(v_left, v_amount);
    else
      v_extra := v_amount;
    end if;

    -- Já estava pago (ou mudou): o dinheiro fica registado como "Outro" e a receção revê.
    if v_extra > 0 then
      insert into public.manual_payments (client_id, kind, amount_cents, method, paid_on, note, online_payment_id)
      values (op.client_id, 'other', v_extra, v_method, v_today,
              left('Pago online a mais: ' || coalesce(l ->> 'label', 'linha'), 200), op.id)
      returning id into v_id;
      v_review := v_review || (coalesce(l ->> 'label', 'linha') || ': já estava pago ou mudou');
    end if;
  end loop;

  perform set_config('rclinic.sale_checkout', '', true);

  update public.online_payments
     set status = 'paid', paid_at = now(), provider_ref = coalesce(p_provider_ref, provider_ref),
         needs_review = cardinality(v_review) > 0,
         review_note = nullif(left(array_to_string(v_review, '; '), 300), ''),
         error = null
   where id = op.id;
  if op.request_id is not null then
    update public.payment_requests set status = 'paid', paid_at = now()
     where id = op.request_id and status = 'open';
  end if;

  -- Fatura-recibo no Moloni (se ligado): NIF da ficha; enviada por email se houver.
  -- Os recebimentos "a mais" ficam por faturar até a receção rever.
  if cardinality(v_ids) > 0 and exists (select 1 from public.invoicing_settings s where s.moloni_enabled) then
    v_nif := private.client_invoice_nif(op.client_id);
    if private.invoice_final_consumer_ok(v_nif, (select sum(amount_cents)::int from public.manual_payments
                                                  where id = any (v_ids))) then
      insert into public.invoice_jobs (client_id, nif, total_cents, source, delivery)
      select op.client_id, v_nif, sum(p.amount_cents)::int, 'auto',
             case when exists (select 1 from public.clients c where c.id = op.client_id
                                 and nullif(btrim(coalesce(c.email, '')), '') is not null) then 'email' end
        from public.manual_payments p where p.id = any (v_ids)
      returning id into v_job;
      insert into public.invoice_job_payments (job_id, payment_id) select v_job, unnest(v_ids);
    end if;
  end if;

  return jsonb_build_object('id', op.id, 'already', false, 'payments', to_jsonb(v_ids),
                            'needs_review', cardinality(v_review) > 0, 'job', v_job);
end;
$$;

-- -----------------------------------------------------------------------------
-- Equipa: lista dos pagamentos online (Caixa) e "já revi"
-- -----------------------------------------------------------------------------
create function public.online_payments_list(p_from date, p_to date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('payments.manage');
  if p_to < p_from or p_to - p_from > 400 then
    perform private.billing_error('range', 'Período inválido (máximo ~1 ano).');
  end if;
  return coalesce((
    select jsonb_agg(private.online_payment_json(op) || jsonb_build_object(
             'client_id', op.client_id, 'client_name', c.full_name, 'provider', op.provider,
             'from_request', op.request_id is not null, 'error', op.error,
             'needs_review', op.needs_review and op.reviewed_at is null, 'review_note', op.review_note)
           order by op.created_at desc)
      from public.online_payments op
      join public.clients c on c.id = op.client_id
     where (op.created_at at time zone 'Europe/Lisbon')::date between p_from and p_to
        or (op.needs_review and op.reviewed_at is null)), '[]'::jsonb);
end;
$$;

create function public.online_payment_reviewed(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('payments.manage');
  update public.online_payments set reviewed_at = now(), reviewed_by = rls.current_staff_id()
   where id = p_id and needs_review and reviewed_at is null;
  if not found then
    perform private.billing_error('not_found', 'Já não existe ou já foi revisto.');
  end if;
end;
$$;

-- Caixa e conta do cliente: o recebimento diz se veio de um pagamento online.
create or replace function private.payment_json(p public.manual_payments)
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
    'item_name', p.item_name, 'period_month', p.period_month,
    'online', p.online_payment_id is not null,
    'voided', p.voided_at is not null, 'void_reason', p.void_reason,
    'invoice', (select jsonb_build_object('id', i.id, 'number', i.number,
                                          'issued_on', i.issued_on, 'nif', i.nif, 'source', i.source)
                  from public.payment_invoices i
                 where i.payment_id = p.id and i.voided_at is null),
    'job', (select jsonb_build_object('id', j.id, 'status', j.status, 'error', j.error)
              from public.invoice_job_payments jp
              join public.invoice_jobs j on j.id = jp.job_id
             where jp.payment_id = p.id and j.status in ('queued', 'processing', 'failed', 'test')
             order by j.created_at desc limit 1),
    'state', case when p.voided_at is not null then 'voided' else private.invoice_state(p.id) end);
$$;
revoke all on function private.payment_json(public.manual_payments) from public, anon, authenticated;

-- Fichas juntas: os pagamentos online e os pedidos passam para a ficha que fica.
create or replace function private.client_merge_tables()
returns text[]
language sql
immutable
set search_path = ''
as $f$
  select array[
    'public.appointments', 'public.manual_payments', 'public.client_packs', 'public.invoice_jobs',
    'public.class_memberships', 'public.class_enrollments', 'public.credit_ledger', 'public.waitlist_entries',
    'public.pilates_plans', 'public.booking_waitlist', 'public.client_consents', 'public.message_outbox',
    'public.client_insurances', 'public.client_credentials', 'public.online_payments', 'public.payment_requests',
    'clinical.episodes', 'clinical.entries', 'clinical.alerts', 'clinical.access_grants',
    'clinical.restricted_authorizations', 'clinical.attachments', 'clinical.consents',
    'clinical.questionnaires', 'clinical.documents', 'clinical.exercise_plans'
  ];
$f$;
revoke all on function private.client_merge_tables() from public;

create or replace function public.client_merge_preview(p_keep uuid, p_merge uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $f$
declare
  v_counts jsonb := '{}'::jsonb;
  v_table text;
  v_n bigint;
  v_group text;
begin
  if not (rls.has_permission('clients.merge') and rls.has_permission('clients.manage')) then
    raise exception 'Sem permissão para juntar fichas.' using errcode = '42501';
  end if;
  foreach v_table in array private.client_merge_tables() loop
    execute format('select count(*) from %s where client_id = $1', v_table) into v_n using p_merge;
    v_group := case
      when v_table = 'public.appointments' then 'appointments'
      when v_table in ('public.manual_payments', 'public.invoice_jobs', 'public.online_payments',
                       'public.payment_requests') then 'payments'
      when v_table = 'public.client_packs' then 'packs'
      when v_table in ('public.class_memberships', 'public.class_enrollments', 'public.credit_ledger',
                       'public.waitlist_entries', 'public.pilates_plans') then 'pilates'
      when v_table = 'public.booking_waitlist' then 'waitlist'
      when v_table in ('public.client_consents', 'public.message_outbox') then 'messages'
      when v_table in ('public.client_insurances', 'public.client_credentials') then 'insurances'
      else 'clinical'
    end;
    v_counts := jsonb_set(v_counts, array[v_group], to_jsonb(coalesce((v_counts ->> v_group)::bigint, 0) + v_n));
  end loop;
  return jsonb_build_object('counts', v_counts, 'conflict', private.client_merge_conflict(p_keep, p_merge));
end;
$f$;
revoke all on function public.client_merge_preview(uuid, uuid) from public, anon;
grant execute on function public.client_merge_preview(uuid, uuid) to authenticated;


-- -----------------------------------------------------------------------------
-- Quem pode chamar o quê
-- -----------------------------------------------------------------------------
do $$
declare f text;
begin
  -- Clientes com sessão e equipa (cada função confirma quem é).
  foreach f in array array[
    'public.portal_online_payments_open()',
    'public.portal_payables()',
    'public.portal_payment_start(text[], text, text)',
    'public.portal_online_payment(uuid)',
    'public.client_payables_staff(uuid)',
    'public.payment_request_create(uuid, text[])',
    'public.payment_request_cancel(uuid, text)',
    'public.online_payments_list(date, date)',
    'public.online_payment_reviewed(uuid)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
  -- Link público do pedido de pagamento (só com o código).
  foreach f in array array[
    'public.payment_request_view(text)',
    'public.payment_request_start(text, text, text)',
    'public.payment_request_payment(text, uuid)'] loop
    execute format('revoke all on function %s from public', f);
    execute format('grant execute on function %s to anon, authenticated', f);
  end loop;
  -- Só o servidor (chave secreta).
  foreach f in array array[
    'public.payment_request_for_email(uuid)',
    'public.payment_request_mark_email(uuid, text, text)',
    'public.online_payment_attach(uuid, text, text, text, text, timestamptz)',
    'public.online_payment_fail(uuid, text)',
    'public.online_payment_confirm(uuid, text)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end;
$$;
