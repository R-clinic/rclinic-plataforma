-- Faturação automática no Moloni (fatura-recibo).
--
-- * Definições (`invoicing_settings`): ligar/desligar, emitir sozinho ao registar o pagamento,
--   série, isenção (Art. 9.º CIVA → código AT, por omissão M07), formas de pagamento e artigos.
-- * Fila (`invoice_jobs` + `invoice_job_payments`): uma fatura-recibo pode juntar vários
--   pagamentos do mesmo cliente. Um pagamento só pode estar numa emissão ativa de cada vez
--   (garantido pela BD). O servidor da app (chave secreta) reserva e marca as emissões.
-- * Sem chaves do Moloni a app fica em **modo de teste**: a emissão fica "teste" e o pagamento
--   continua "Por faturar" (nada é emitido).
-- * Consumidor final (sem NIF) a partir de 1000 € fica bloqueado por precaução (dúvida n.º 31).

insert into public.permissions (code, description) values
  ('billing.manage', 'Faturação: ligação ao Moloni, série, isenção e formas de pagamento');
insert into public.role_permissions (role_id, permission_code) values
  ('admin', 'billing.manage'),
  ('manager', 'billing.manage');

-- -----------------------------------------------------------------------------
-- Definições
-- -----------------------------------------------------------------------------
create table public.invoicing_settings (
  id                       boolean primary key default true check (id),
  moloni_enabled           boolean not null default false,
  auto_issue               boolean not null default false,
  company_id               integer check (company_id > 0),
  document_set_id          integer check (document_set_id > 0),
  maturity_date_id         integer check (maturity_date_id > 0),
  -- Código AT do motivo de isenção (M07 = isento ao abrigo do artigo 9.º do CIVA).
  exemption_reason         text not null default 'M07' check (exemption_reason ~ '^M[0-9]{2}$'),
  -- Forma de pagamento da app → id da forma de pagamento no Moloni.
  payment_method_ids       jsonb not null default '{}'::jsonb check (jsonb_typeof(payment_method_ids) = 'object'),
  -- Tipo de recebimento → referência do artigo no Moloni (a linha leva o nome do que se pagou).
  product_refs             jsonb not null default
    '{"appointment": "CONSULTA", "pack": "PACK", "pilates": "PILATES", "other": "OUTRO"}'::jsonb
    check (jsonb_typeof(product_refs) = 'object'),
  send_email               boolean not null default true,
  final_consumer_max_cents integer not null default 100000 check (final_consumer_max_cents between 100 and 10000000),
  updated_at               timestamptz not null default now()
);
comment on column public.invoicing_settings.final_consumer_max_cents is
  'A partir deste total, a fatura sem NIF (consumidor final) não é emitida (precaução, dúvida 31).';
insert into public.invoicing_settings default values;

alter table public.invoicing_settings enable row level security;
create policy invoicing_settings_select on public.invoicing_settings
  for select to authenticated
  using (rls.has_permission('billing.manage') or rls.has_permission('payments.manage'));
create policy invoicing_settings_update on public.invoicing_settings
  for update to authenticated
  using (rls.has_permission('billing.manage')) with check (rls.has_permission('billing.manage'));
grant select, update on public.invoicing_settings to authenticated;
create trigger invoicing_settings_updated_at before update on public.invoicing_settings
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- Faturas: de onde vieram
-- -----------------------------------------------------------------------------
alter table public.payment_invoices
  add column source text not null default 'manual' check (source in ('manual', 'moloni')),
  add column provider_document_id bigint;
comment on column public.payment_invoices.source is
  'manual = número escrito pela receção; moloni = emitida pela app no Moloni (corrigir = nota de crédito no Moloni).';

-- -----------------------------------------------------------------------------
-- Fila de emissões
-- -----------------------------------------------------------------------------
create table public.invoice_jobs (
  id                   uuid primary key default gen_random_uuid(),
  client_id            uuid not null references public.clients (id),
  nif                  text check (nif ~ '^[0-9]{9}$'),
  total_cents          integer not null check (total_cents > 0),
  source               text not null check (source in ('auto', 'manual')),
  status               text not null default 'queued'
                         check (status in ('queued', 'processing', 'issued', 'test', 'failed', 'cancelled')),
  attempts             smallint not null default 0,
  next_attempt_at      timestamptz not null default now(),
  -- Transação que criou a emissão: pagamentos registados de uma vez (vários meses) juntam-se.
  xact                 bigint not null default txid_current(),
  error                text check (length(error) <= 300),
  number               text check (length(number) <= 60),
  issued_on            date,
  provider_document_id bigint,
  emailed_at           timestamptz,
  email_error          text check (length(email_error) <= 300),
  cancel_reason        text check (length(cancel_reason) <= 200),
  created_by           uuid references public.staff_members (id) default rls.current_staff_id(),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
comment on column public.invoice_jobs.nif is 'NIF da fatura (vazio = consumidor final).';
create index invoice_jobs_queue_idx on public.invoice_jobs (next_attempt_at) where status = 'queued';
create index invoice_jobs_created_idx on public.invoice_jobs (created_at desc);
create trigger invoice_jobs_updated_at before update on public.invoice_jobs
  for each row execute function private.set_updated_at();

create table public.invoice_job_payments (
  job_id     uuid not null references public.invoice_jobs (id),
  payment_id uuid not null references public.manual_payments (id),
  active     boolean not null default true,
  primary key (job_id, payment_id)
);
-- Um pagamento só pode estar numa emissão em curso/emitida de cada vez.
create unique index invoice_job_payments_one_active on public.invoice_job_payments (payment_id) where active;

alter table public.invoice_jobs enable row level security;
alter table public.invoice_job_payments enable row level security;
create policy invoice_jobs_select on public.invoice_jobs
  for select to authenticated
  using (rls.has_permission('payments.manage') or rls.has_permission('billing.manage')
         or rls.has_permission('reports.billing'));
create policy invoice_job_payments_select on public.invoice_job_payments
  for select to authenticated
  using (rls.has_permission('payments.manage') or rls.has_permission('billing.manage')
         or rls.has_permission('reports.billing'));
grant select on public.invoice_jobs, public.invoice_job_payments to authenticated;

select audit.track('public.invoicing_settings');
select audit.track('public.invoice_jobs');

-- NIF da ficha, se for válido (9 algarismos).
create function private.client_invoice_nif(p_client uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case when regexp_replace(coalesce(c.nif, ''), '\s', '', 'g') ~ '^[0-9]{9}$'
              then regexp_replace(c.nif, '\s', '', 'g') end
    from public.clients c where c.id = p_client;
$$;
revoke all on function private.client_invoice_nif(uuid) from public, anon, authenticated;

-- Pagamentos livres para faturar: do cliente, não anulados, sem fatura e sem emissão ativa.
create function private.invoice_check_payments(p_payments uuid[])
returns table (client_id uuid, total_cents integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_clients integer;
begin
  if coalesce(cardinality(p_payments), 0) = 0 or cardinality(p_payments) > 50 then
    perform private.billing_error('invoice_payments', 'Escolhe entre 1 e 50 pagamentos.');
  end if;
  perform 1 from public.manual_payments p where p.id = any (p_payments) for update;
  if (select count(*) from public.manual_payments p where p.id = any (p_payments) and p.voided_at is null)
     <> (select count(distinct x) from unnest(p_payments) x) then
    perform private.billing_error('not_found', 'Pagamento não encontrado ou anulado.');
  end if;
  select count(distinct p.client_id) into v_clients from public.manual_payments p where p.id = any (p_payments);
  if v_clients > 1 then
    perform private.billing_error('invoice_clients', 'Uma fatura só pode juntar pagamentos do mesmo cliente.');
  end if;
  if exists (select 1 from public.payment_invoices i where i.payment_id = any (p_payments) and i.voided_at is null) then
    perform private.billing_error('invoice_exists', 'Um dos pagamentos já tem fatura.');
  end if;
  if exists (select 1 from public.invoice_job_payments j where j.payment_id = any (p_payments) and j.active) then
    perform private.billing_error('invoice_pending', 'Um dos pagamentos já está a ser faturado no Moloni.');
  end if;
  return query
    select min(p.client_id::text)::uuid, sum(p.amount_cents)::int
      from public.manual_payments p where p.id = any (p_payments);
end;
$$;
revoke all on function private.invoice_check_payments(uuid[]) from public, anon, authenticated;

create function private.invoice_final_consumer_ok(p_nif text, p_total integer)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_nif is not null or p_total < (select s.final_consumer_max_cents from public.invoicing_settings s);
$$;
revoke all on function private.invoice_final_consumer_ok(text, integer) from public, anon, authenticated;

-- Pedir a fatura-recibo no Moloni para um ou mais pagamentos (botão "Emitir no Moloni").
-- p_nif vazio = consumidor final.
create function public.invoice_request(p_payments uuid[], p_nif text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nif text := nullif(regexp_replace(coalesce(p_nif, ''), '\s', '', 'g'), '');
  v_client uuid;
  v_total integer;
  v_job uuid;
begin
  perform private.require_permission('payments.manage');
  if not (select s.moloni_enabled from public.invoicing_settings s) then
    perform private.billing_error('invoicing_off', 'A faturação no Moloni está desligada (Definições → Faturação).');
  end if;
  if v_nif is not null and v_nif !~ '^[0-9]{9}$' then
    perform private.billing_error('invoice_nif', 'O NIF tem 9 algarismos.');
  end if;
  select c.client_id, c.total_cents into v_client, v_total from private.invoice_check_payments(p_payments) c;
  if not private.invoice_final_consumer_ok(v_nif, v_total) then
    perform private.billing_error('invoice_nif_required',
      'A partir deste valor a fatura tem de levar o NIF do cliente.');
  end if;
  insert into public.invoice_jobs (client_id, nif, total_cents, source)
  values (v_client, v_nif, v_total, 'manual')
  returning id into v_job;
  insert into public.invoice_job_payments (job_id, payment_id)
  select v_job, x from (select distinct unnest(p_payments) x) d;
  return v_job;
end;
$$;
revoke all on function public.invoice_request(uuid[], text) from public, anon;
grant execute on function public.invoice_request(uuid[], text) to authenticated;

-- Emissão automática ao registar um pagamento (se estiver ligada). Pagamentos do mesmo
-- cliente registados de uma vez (ex.: vários meses do Pilates) vão na mesma fatura.
-- Sem NIF na ficha e a partir do limite do consumidor final, fica "Por faturar".
create function private.invoice_auto_enqueue()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nif text;
  v_job public.invoice_jobs;
begin
  if not exists (select 1 from public.invoicing_settings s where s.moloni_enabled and s.auto_issue) then
    return null;
  end if;
  v_nif := private.client_invoice_nif(new.client_id);
  select * into v_job from public.invoice_jobs j
   where j.client_id = new.client_id and j.source = 'auto' and j.status = 'queued'
     and j.xact = txid_current() and j.nif is not distinct from v_nif
   order by j.created_at desc limit 1
   for update;
  if v_job.id is not null and private.invoice_final_consumer_ok(v_nif, v_job.total_cents + new.amount_cents) then
    update public.invoice_jobs set total_cents = total_cents + new.amount_cents where id = v_job.id;
    insert into public.invoice_job_payments (job_id, payment_id) values (v_job.id, new.id);
    return null;
  end if;
  if not private.invoice_final_consumer_ok(v_nif, new.amount_cents) then
    return null;
  end if;
  insert into public.invoice_jobs (client_id, nif, total_cents, source)
  values (new.client_id, v_nif, new.amount_cents, 'auto')
  returning * into v_job;
  insert into public.invoice_job_payments (job_id, payment_id) values (v_job.id, new.id);
  return null;
end;
$$;
revoke all on function private.invoice_auto_enqueue() from public, anon, authenticated;
create trigger manual_payments_invoice_auto
  after insert on public.manual_payments
  for each row execute function private.invoice_auto_enqueue();

-- Pagamento anulado → emissão ainda por fazer é cancelada.
create function private.invoice_payment_voided()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.voided_at is not null and old.voided_at is null then
    update public.invoice_jobs j set status = 'cancelled', cancel_reason = 'Pagamento anulado.'
     where j.status in ('queued', 'failed', 'test')
       and exists (select 1 from public.invoice_job_payments jp
                    where jp.job_id = j.id and jp.payment_id = new.id);
    update public.invoice_job_payments jp set active = false
      from public.invoice_jobs j
     where jp.job_id = j.id and j.status = 'cancelled' and jp.active
       and exists (select 1 from public.invoice_job_payments x where x.job_id = j.id and x.payment_id = new.id);
  end if;
  return null;
end;
$$;
revoke all on function private.invoice_payment_voided() from public, anon, authenticated;
create trigger manual_payments_invoice_voided
  after update of voided_at on public.manual_payments
  for each row execute function private.invoice_payment_voided();

-- -----------------------------------------------------------------------------
-- Servidor da app (chave secreta): reservar e marcar emissões
-- -----------------------------------------------------------------------------

-- Reserva até p_limit emissões prontas e devolve tudo o que é preciso para a fatura:
-- cliente (nome de faturação, morada, email), linhas (descrição, valor, forma, data) e
-- as definições. Emissões com pagamentos anulados ou já faturados são canceladas.
create function public.invoice_jobs_claim(p_limit integer default 10, p_job uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ids uuid[];
begin
  -- Reservas antigas (servidor caiu a meio): voltam à fila. Ao repetir, a app procura
  -- primeiro a fatura pela referência, para não emitir duas vezes.
  update public.invoice_jobs set status = 'queued'
   where status = 'processing' and updated_at < now() - interval '15 minutes';

  update public.invoice_jobs j set status = 'cancelled',
         cancel_reason = 'Pagamento anulado ou já faturado.'
   where j.status = 'queued'
     and exists (select 1 from public.invoice_job_payments jp
                   join public.manual_payments p on p.id = jp.payment_id
                  where jp.job_id = j.id
                    and (p.voided_at is not null or exists (
                          select 1 from public.payment_invoices i
                           where i.payment_id = p.id and i.voided_at is null)));
  update public.invoice_job_payments jp set active = false
    from public.invoice_jobs j where jp.job_id = j.id and j.status = 'cancelled' and jp.active;

  with picked as (
    select j.id from public.invoice_jobs j
     where j.status = 'queued' and j.next_attempt_at <= now()
       and (p_job is null or j.id = p_job)
     order by j.next_attempt_at
     limit greatest(1, least(coalesce(p_limit, 10), 50))
     for update skip locked
  ), upd as (
    update public.invoice_jobs j set status = 'processing', attempts = j.attempts + 1
      from picked where j.id = picked.id
    returning j.id
  )
  select array_agg(upd.id) into v_ids from upd;

  if v_ids is null then
    return jsonb_build_object('settings', null, 'jobs', '[]'::jsonb);
  end if;

  return jsonb_build_object(
    'settings', (select to_jsonb(s) - 'id' - 'updated_at' from public.invoicing_settings s),
    'jobs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', j.id, 'attempts', j.attempts, 'nif', j.nif, 'total_cents', j.total_cents,
        'client', jsonb_build_object(
          'name', coalesce(nullif(btrim(c.billing_name), ''), c.full_name),
          'address', nullif(btrim(coalesce(c.billing_address, '')), ''),
          'postal_code', nullif(btrim(coalesce(c.postal_code, '')), ''),
          'city', nullif(btrim(coalesce(c.city, '')), ''),
          'email', c.email),
        'lines', (
          select jsonb_agg(jsonb_build_object(
            'payment_id', p.id, 'kind', p.kind, 'amount_cents', p.amount_cents,
            'method', p.method, 'paid_on', p.paid_on, 'period_month', p.period_month,
            'description', case p.kind
              when 'appointment' then (select sv.name from public.appointments a
                                         join public.services sv on sv.id = a.service_id
                                        where a.id = p.appointment_id)
              when 'pack' then (select cp.name from public.client_packs cp where cp.id = p.client_pack_id)
              when 'other' then p.note
              else p.item_name end) order by p.paid_on, p.created_at)
            from public.invoice_job_payments jp
            join public.manual_payments p on p.id = jp.payment_id
           where jp.job_id = j.id and jp.active))
        order by j.next_attempt_at)
        from public.invoice_jobs j
        join public.clients c on c.id = j.client_id
       where j.id = any (v_ids)), '[]'::jsonb));
end;
$$;
revoke all on function public.invoice_jobs_claim(integer, uuid) from public, anon, authenticated;
grant execute on function public.invoice_jobs_claim(integer, uuid) to service_role;

-- Resultado da emissão.
--  issued → regista a fatura em cada pagamento (deixa de estar "Por faturar");
--  test   → modo de teste, nada foi emitido (o pagamento continua "Por faturar");
--  failed → volta a tentar (até 5 vezes, cada vez mais espaçado) se p_retry; senão fica
--           com erro e os pagamentos ficam livres (emitir de novo ou registar à mão).
create function public.invoice_jobs_mark(
  p_job uuid, p_status text, p_number text, p_issued_on date, p_document_id bigint,
  p_error text, p_retry boolean default true)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job public.invoice_jobs;
begin
  select * into v_job from public.invoice_jobs where id = p_job and status = 'processing' for update;
  if v_job.id is null then
    return;
  end if;
  if p_status = 'issued' then
    if length(btrim(coalesce(p_number, ''))) = 0 then
      raise exception 'número em falta' using errcode = 'check_violation';
    end if;
    insert into public.payment_invoices (payment_id, number, issued_on, nif, source, provider_document_id, created_by)
    select jp.payment_id, btrim(p_number), coalesce(p_issued_on, private.lisbon_today()), v_job.nif,
           'moloni', p_document_id, v_job.created_by
      from public.invoice_job_payments jp
     where jp.job_id = p_job and jp.active;
    update public.invoice_jobs
       set status = 'issued', number = btrim(p_number), issued_on = coalesce(p_issued_on, private.lisbon_today()),
           provider_document_id = p_document_id, error = null
     where id = p_job;
  elsif p_status = 'test' then
    update public.invoice_jobs set status = 'test', error = left(p_error, 300) where id = p_job;
    update public.invoice_job_payments set active = false where job_id = p_job;
  elsif p_status = 'failed' then
    if p_retry and v_job.attempts < 5 then
      update public.invoice_jobs
         set status = 'queued', error = left(p_error, 300),
             next_attempt_at = now() + make_interval(mins => 5 * v_job.attempts * v_job.attempts)
       where id = p_job;
    else
      update public.invoice_jobs set status = 'failed', error = left(p_error, 300) where id = p_job;
      update public.invoice_job_payments set active = false where job_id = p_job;
    end if;
  else
    raise exception 'estado inválido' using errcode = 'check_violation';
  end if;
end;
$$;
revoke all on function public.invoice_jobs_mark(uuid, text, text, date, bigint, text, boolean)
  from public, anon, authenticated;
grant execute on function public.invoice_jobs_mark(uuid, text, text, date, bigint, text, boolean) to service_role;

-- Envio da fatura por email ao cliente (link do PDF).
create function public.invoice_job_emailed(p_job uuid, p_error text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.invoice_jobs
     set emailed_at = case when p_error is null then now() else emailed_at end,
         email_error = left(p_error, 300)
   where id = p_job and status = 'issued';
$$;
revoke all on function public.invoice_job_emailed(uuid, text) from public, anon, authenticated;
grant execute on function public.invoice_job_emailed(uuid, text) to service_role;

-- -----------------------------------------------------------------------------
-- Receção: tentar outra vez / cancelar
-- -----------------------------------------------------------------------------
create function public.invoice_job_retry(p_job uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job public.invoice_jobs;
  v_payments uuid[];
begin
  perform private.require_permission('payments.manage');
  if not (select s.moloni_enabled from public.invoicing_settings s) then
    perform private.billing_error('invoicing_off', 'A faturação no Moloni está desligada (Definições → Faturação).');
  end if;
  select * into v_job from public.invoice_jobs where id = p_job for update;
  if v_job.id is null or v_job.status not in ('failed', 'test') then
    perform private.billing_error('not_found', 'Só se tenta outra vez uma emissão com erro ou de teste.');
  end if;
  select array_agg(payment_id) into v_payments from public.invoice_job_payments where job_id = p_job;
  perform private.invoice_check_payments(v_payments);
  update public.invoice_job_payments set active = true where job_id = p_job;
  update public.invoice_jobs
     set status = 'queued', attempts = 0, next_attempt_at = now(), error = null
   where id = p_job;
end;
$$;
revoke all on function public.invoice_job_retry(uuid) from public, anon;
grant execute on function public.invoice_job_retry(uuid) to authenticated;

create function public.invoice_job_cancel(p_job uuid, p_reason text)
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
  update public.invoice_jobs set status = 'cancelled', cancel_reason = left(btrim(p_reason), 200)
   where id = p_job and status in ('queued', 'failed', 'test');
  if not found then
    perform private.billing_error('not_found', 'Só se cancela uma emissão por fazer, com erro ou de teste.');
  end if;
  update public.invoice_job_payments set active = false where job_id = p_job;
end;
$$;
revoke all on function public.invoice_job_cancel(uuid, text) from public, anon;
grant execute on function public.invoice_job_cancel(uuid, text) to authenticated;

-- -----------------------------------------------------------------------------
-- Estado nos pagamentos (Caixa e conta do cliente): origem da fatura e emissão em curso
-- -----------------------------------------------------------------------------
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

-- -----------------------------------------------------------------------------
-- Tarefa automática: de 5 em 5 minutos, se houver emissões na fila, chama a rota da app.
-- (Normalmente a app emite logo ao registar; isto serve para repetir as que falharam.)
-- -----------------------------------------------------------------------------
insert into private.app_config (key, value) values
  ('invoices_process_url', 'https://agenda.rclinicvagos.pt/api/faturas/processar');

create function private.invoices_tick()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text := (select value from private.app_config where key = 'invoices_process_url');
begin
  if v_url is not null and exists (
       select 1 from public.invoice_jobs
        where (status = 'queued' and next_attempt_at <= now())
           or (status = 'processing' and updated_at < now() - interval '15 minutes')) then
    perform net.http_post(url := v_url, body := '{}'::jsonb,
                          headers := '{"Content-Type": "application/json"}'::jsonb,
                          timeout_milliseconds := 10000);
  end if;
end;
$$;
revoke all on function private.invoices_tick() from public, anon, authenticated;

select cron.schedule('faturas', '*/5 * * * *', 'select private.invoices_tick()');
