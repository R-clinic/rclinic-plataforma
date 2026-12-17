-- Fatura com os códigos da credencial (pedido do Rodrigo): os seguros só reembolsam se a
-- fatura levar os códigos dos atos da credencial. Cada código é uma linha (quantidade =
-- n.º de sessões) e o preço da sessão divide-se em partes iguais pelos códigos (decisão do
-- Rodrigo); se não der certo ao cêntimo, o primeiro código leva os cêntimos que sobram.
-- Quando se fatura (no fim das sessões, no início ou só as que se fizeram) decide-se na Caixa.

-- Códigos dos atos (Definições → Seguros e subsistemas).
create table public.insurance_act_codes (
  code       text primary key check (code ~ '^[0-9A-Za-z.-]{1,12}$'),
  label      text not null check (length(btrim(label)) between 1 and 120),
  is_active  boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger insurance_act_codes_updated_at
  before update on public.insurance_act_codes
  for each row execute function private.set_updated_at();
alter table public.insurance_act_codes enable row level security;
create policy insurance_act_codes_select on public.insurance_act_codes
  for select to authenticated using (rls.is_staff());
create policy insurance_act_codes_insert on public.insurance_act_codes
  for insert to authenticated with check (rls.has_permission('catalog.manage'));
create policy insurance_act_codes_update on public.insurance_act_codes
  for update to authenticated
  using (rls.has_permission('catalog.manage')) with check (rls.has_permission('catalog.manage'));
select audit.track('public.insurance_act_codes');

-- Códigos que a clínica já usa (fatura de exemplo e pedido de sessões do Rodrigo).
insert into public.insurance_act_codes (code, label) values
  ('2273', 'Ultra-sons'),
  ('2292', 'Terapia por calor Húmido'),
  ('2338', 'Cinesiterapia Vertebral'),
  ('2340', 'Fortalecimento Muscular de + 1 Membro ou Geral'),
  ('2343', 'Massagem Manual de mais de uma região'),
  ('2345', 'Mobilização Articular Passiva'),
  ('2348', 'Técnicas Especiais de Cinesiterapia'),
  ('2380', 'Treino em Atividade de Vida Diária');

-- Credenciais do cliente (de um seguro/subsistema): n.º, data, sessões e códigos.
create table public.client_credentials (
  id                  uuid primary key default gen_random_uuid(),
  client_id           uuid not null references public.clients (id),
  client_insurance_id uuid not null references public.client_insurances (id),
  number              text check (number is null or length(btrim(number)) between 1 and 40),
  issued_on           date,
  sessions            smallint check (sessions is null or sessions between 1 and 200),
  codes               text[] not null check (cardinality(codes) between 1 and 12),
  is_active           boolean not null default true,
  created_by          uuid references public.staff_members (id) default rls.current_staff_id(),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index client_credentials_client_idx on public.client_credentials (client_id);
create trigger client_credentials_updated_at
  before update on public.client_credentials
  for each row execute function private.set_updated_at();

-- A credencial é do mesmo cliente que o seguro, e os códigos existem na lista.
create function private.client_credentials_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.client_insurances i
                  where i.id = new.client_insurance_id and i.client_id = new.client_id) then
    raise exception 'A credencial tem de ser de um seguro deste cliente.'
      using errcode = '23514', hint = 'credential_insurance';
  end if;
  if exists (select 1 from unnest(new.codes) c
              where not exists (select 1 from public.insurance_act_codes a where a.code = c))
     or cardinality(new.codes) <> (select count(distinct c) from unnest(new.codes) c) then
    raise exception 'Códigos da credencial inválidos ou repetidos.'
      using errcode = '23514', hint = 'credential_codes';
  end if;
  return new;
end;
$$;
create trigger client_credentials_check
  before insert or update on public.client_credentials
  for each row execute function private.client_credentials_check();

alter table public.client_credentials enable row level security;
create policy client_credentials_select on public.client_credentials
  for select to authenticated using (rls.has_permission('clients.view'));
create policy client_credentials_insert on public.client_credentials
  for insert to authenticated with check (rls.has_permission('clients.manage'));
create policy client_credentials_update on public.client_credentials
  for update to authenticated
  using (rls.has_permission('clients.manage')) with check (rls.has_permission('clients.manage'));
-- Sem delete: terminar = is_active false.
select audit.track('public.client_credentials');

-- Ao juntar fichas, o seguro e a credencial mudam juntos; a verificação deixa passar.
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
    'public.client_insurances', 'public.client_credentials',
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
      when v_table in ('public.manual_payments', 'public.invoice_jobs') then 'payments'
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

-- Linhas da fatura com códigos: [{code, label, qty, unit_cents}] (null = fatura normal).
alter table public.invoice_jobs
  add column credential_id uuid references public.client_credentials (id),
  add column code_lines jsonb check (code_lines is null or jsonb_typeof(code_lines) = 'array');

-- Divide o total por sessões e cada sessão em partes iguais pelos códigos.
create function private.invoice_code_lines(p_total integer, p_sessions integer, p_codes text[])
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $f$
declare
  v_per integer;
  v_n integer := cardinality(p_codes);
  v_base integer;
begin
  if p_sessions is null or p_sessions < 1 or p_sessions > 200 then
    perform private.billing_error('invoice_codes_sessions', 'O n.º de sessões vai de 1 a 200.');
  end if;
  if p_total % p_sessions <> 0 then
    perform private.billing_error('invoice_codes_split',
      'O total não se divide certo pelo n.º de sessões: confirma as sessões ou os pagamentos escolhidos.');
  end if;
  v_per := p_total / p_sessions;
  v_base := v_per / v_n;
  if v_base < 1 then
    perform private.billing_error('invoice_codes_split', 'O valor da sessão é pequeno demais para os códigos.');
  end if;
  return (
    select jsonb_agg(jsonb_build_object(
             'code', c.code, 'label', a.label, 'qty', p_sessions,
             'unit_cents', case when c.ord = 1 then v_per - v_base * (v_n - 1) else v_base end)
           order by c.ord)
      from unnest(p_codes) with ordinality as c(code, ord)
      join public.insurance_act_codes a on a.code = c.code);
end;
$f$;
revoke all on function private.invoice_code_lines(integer, integer, text[]) from public, anon, authenticated;

-- Pedir a fatura-recibo com os códigos de uma credencial (Caixa).
create function public.invoice_request_codes(p_payments uuid[], p_nif text, p_credential uuid, p_sessions integer)
returns uuid
language plpgsql
security definer
set search_path = ''
as $f$
declare
  v_nif text := nullif(regexp_replace(coalesce(p_nif, ''), '\s', '', 'g'), '');
  v_client uuid;
  v_total integer;
  v_cred public.client_credentials;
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
  select * into v_cred from public.client_credentials where id = p_credential;
  if v_cred.id is null or v_cred.client_id <> v_client or not v_cred.is_active then
    perform private.billing_error('invoice_credential', 'Escolhe uma credencial ativa deste cliente.');
  end if;
  if not private.invoice_final_consumer_ok(v_nif, v_total) then
    perform private.billing_error('invoice_nif_required',
      'A partir deste valor a fatura tem de levar o NIF do cliente.');
  end if;
  insert into public.invoice_jobs (client_id, nif, total_cents, source, credential_id, code_lines)
  values (v_client, v_nif, v_total, 'manual', v_cred.id,
          private.invoice_code_lines(v_total, p_sessions, v_cred.codes))
  returning id into v_job;
  insert into public.invoice_job_payments (job_id, payment_id)
  select v_job, x from (select distinct unnest(p_payments) x) d;
  return v_job;
end;
$f$;
revoke all on function public.invoice_request_codes(uuid[], text, uuid, integer) from public, anon;
grant execute on function public.invoice_request_codes(uuid[], text, uuid, integer) to authenticated;

-- O servidor recebe também as linhas com códigos.
create or replace function public.invoice_jobs_claim(p_limit integer default 10, p_job uuid default null)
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
        'delivery', j.delivery, 'code_lines', j.code_lines,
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

