-- =============================================================================
-- Juntar fichas duplicadas (falhas do Zappy, parte 3b)
--
-- Quando a mesma pessoa tem duas fichas, junta-se tudo numa só:
--   * tudo o que estava na ficha repetida passa para a que fica (marcações,
--     pagamentos, packs, faturas, Pilates, listas de espera, ficha clínica,
--     consentimentos e mensagens);
--   * os campos vazios da ficha que fica são preenchidos com os da repetida;
--   * a ficha repetida não se apaga: fica desativada, com «junta a» a apontar
--     para a que ficou;
--   * cada junção fica registada em `client_merges` (quem, quando, o que mudou
--     de ficha — só ids e nomes de colunas, nunca valores).
-- Só quem tem `clients.merge` (administrador e gerente por omissão).
-- Recusa quando as duas fichas têm conta na área de cliente ou Pilates em
-- simultâneo (mesma turma/aula/mensalidade/lista de espera): resolve-se primeiro.
-- =============================================================================

insert into public.permissions (code, description) values
  ('clients.merge', 'Clientes: juntar fichas duplicadas');
insert into public.role_permissions (role_id, permission_code) values
  ('admin', 'clients.merge'),
  ('manager', 'clients.merge');

alter table public.clients
  add column merged_into uuid references public.clients (id),
  add column merged_at timestamptz,
  add constraint clients_merged_not_self check (merged_into is null or merged_into <> id),
  add constraint clients_merged_inactive check (merged_into is null or not is_active);
comment on column public.clients.merged_into is 'Ficha repetida: foi junta a esta ficha (fica desativada).';
grant select (merged_into, merged_at) on public.clients to authenticated;

create table public.client_merges (
  id               uuid primary key default gen_random_uuid(),
  kept_client_id   uuid not null references public.clients (id),
  merged_client_id uuid not null unique references public.clients (id),
  merged_by        uuid references public.staff_members (id) default rls.current_staff_id(),
  merged_at        timestamptz not null default now(),
  moved            jsonb not null default '{}'::jsonb,  -- {tabela: [ids]}
  filled           text[] not null default '{}',        -- colunas preenchidas na ficha que ficou
  check (kept_client_id <> merged_client_id)
);
comment on table public.client_merges is 'Fichas juntas: quem, quando e que registos mudaram de ficha (ids, nunca valores).';
alter table public.client_merges enable row level security;
create policy client_merges_select on public.client_merges
  for select to authenticated using (rls.has_permission('clients.merge'));
grant select on public.client_merges to authenticated;
select audit.track('public.client_merges');

-- Durante uma junção (marca da transação), as regras que impedem mudar
-- pagamentos, créditos, consentimentos, documentos clínicos, marcações e aulas
-- deixam passar a mudança de ficha — e só essa (o resto da linha igual).
create function private.client_merge_move(o jsonb, n jsonb)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(current_setting('rclinic.client_merge', true), '') = 'on'
     and o ? 'client_id'
     and (o ->> 'client_id') is distinct from (n ->> 'client_id')
     and (o - 'client_id' - 'updated_at') = (n - 'client_id' - 'updated_at');
$$;
revoke all on function private.client_merge_move(jsonb, jsonb) from public;

CREATE OR REPLACE FUNCTION private.validate_appointment()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_service    public.services%rowtype;
  v_local_from timestamp;
  v_local_to   timestamp;
  v_needs_room boolean;
begin
  -- Junção de fichas: só muda a ficha (ver private.client_merge_move).
  if tg_op = 'UPDATE' and private.client_merge_move(to_jsonb(old), to_jsonb(new)) then
    return new;
  end if;
  -- Cancelamento: regista a hora.
  if not private.is_active_status(new.status) and new.cancelled_at is null then
    new.cancelled_at := now();
  end if;

  -- Só valida horário/sala/serviço quando estes mudam (mudar o estado não revalida).
  if tg_op = 'UPDATE'
     and new.starts_at = old.starts_at and new.ends_at = old.ends_at
     and new.staff_id = old.staff_id and new.service_id = old.service_id
     and new.resource_id is not distinct from old.resource_id
     and new.allow_outside_hours = old.allow_outside_hours
     and new.allow_overlap = old.allow_overlap then
    return new;
  end if;

  if not private.is_active_status(new.status) then
    return new;
  end if;

  -- Só a equipa pode forçar sobreposições; o portal e as ligações nunca.
  if new.allow_overlap and new.source <> 'staff' then
    raise exception 'Marcações online não podem sobrepor-se a outras.'
      using errcode = 'check_violation', hint = 'overlap_not_allowed';
  end if;

  select * into v_service from public.services where id = new.service_id;
  if not v_service.is_active then
    raise exception 'Serviço inativo.' using errcode = 'check_violation', hint = 'service_inactive';
  end if;

  if not exists (select 1 from public.staff_members where id = new.staff_id and is_active) then
    raise exception 'Profissional inativo.' using errcode = 'check_violation', hint = 'staff_inactive';
  end if;

  if not exists (select 1 from public.staff_services
                  where staff_id = new.staff_id and service_id = new.service_id) then
    raise exception 'Este profissional não faz este serviço.'
      using errcode = 'check_violation', hint = 'staff_service';
  end if;

  v_needs_room := exists (select 1 from public.service_resources where service_id = new.service_id);
  if v_needs_room and new.resource_id is null then
    raise exception 'Este serviço precisa de uma sala.'
      using errcode = 'check_violation', hint = 'room_required';
  end if;
  if new.resource_id is not null and v_needs_room
     and not exists (select 1 from public.service_resources
                      where service_id = new.service_id and resource_id = new.resource_id) then
    raise exception 'Esta sala não serve para este serviço.'
      using errcode = 'check_violation', hint = 'room_not_allowed';
  end if;
  if new.resource_id is not null
     and not exists (select 1 from public.resources where id = new.resource_id and is_active) then
    raise exception 'Sala inativa.' using errcode = 'check_violation', hint = 'room_inactive';
  end if;

  v_local_from := new.starts_at at time zone 'Europe/Lisbon';
  v_local_to   := new.ends_at at time zone 'Europe/Lisbon';

  if exists (select 1 from public.clinic_closures where day = v_local_from::date) then
    raise exception 'A clínica está fechada nesse dia.'
      using errcode = 'check_violation', hint = 'clinic_closed';
  end if;

  if new.allow_outside_hours then
    -- Só quem tem permissão pode marcar fora do horário (o sistema pode sempre).
    if auth.uid() is not null and not rls.has_permission('agenda.outside_hours') then
      raise exception 'Sem permissão para marcar fora do horário.'
        using errcode = 'insufficient_privilege', hint = 'outside_hours_forbidden';
    end if;
  elsif v_local_from::date <> v_local_to::date
     or not exists (
       select 1 from public.working_hours w
        where w.staff_id = new.staff_id
          and w.weekday = extract(isodow from v_local_from)
          and w.start_time <= v_local_from::time
          and w.end_time >= v_local_to::time
     ) then
    raise exception 'Fora do horário de trabalho do profissional.'
      using errcode = 'check_violation', hint = 'outside_hours';
  end if;

  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION private.appointments_check_pack()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  p public.client_packs%rowtype;
  v_day date;
begin
  -- Junção de fichas: só muda a ficha (ver private.client_merge_move).
  if tg_op = 'UPDATE' and private.client_merge_move(to_jsonb(old), to_jsonb(new)) then
    return new;
  end if;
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
$function$;

CREATE OR REPLACE FUNCTION private.appointments_apply_discount()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_discipline text;
begin
  -- Junção de fichas: só muda a ficha (ver private.client_merge_move).
  if tg_op = 'UPDATE' and private.client_merge_move(to_jsonb(old), to_jsonb(new)) then
    return new;
  end if;
  if new.discount_id is null then
    if tg_op = 'UPDATE' and old.discount_id is not null then
      new.discount_cents := 0;
    end if;
    return new;
  end if;
  if tg_op = 'UPDATE'
     and new.discount_id is not distinct from old.discount_id
     and new.price_cents is not distinct from old.price_cents then
    return new;
  end if;
  select s.discipline_id into v_discipline from public.services s where s.id = new.service_id;
  new.discount_cents := private.discount_amount(
    new.discount_id, new.price_cents,
    (new.starts_at at time zone 'Europe/Lisbon')::date, v_discipline);
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION private.appointments_notice()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_client uuid := private.current_client_id();
  v_kind   text;
begin
  -- Junção de fichas: só muda a ficha (ver private.client_merge_move).
  if tg_op = 'UPDATE' and private.client_merge_move(to_jsonb(old), to_jsonb(new)) then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.status = 'pending' and new.status = 'confirmed'
     and new.source = 'portal' and old.starts_at = new.starts_at then
    perform private.enqueue_booking_notice(array[new.id], 'booking_created');
    return null;
  end if;
  if v_client is null or v_client <> new.client_id then
    return null;
  end if;
  if tg_op = 'INSERT' then
    v_kind := 'created';
  elsif new.status in ('cancelled_on_time', 'cancelled_late')
        and old.status in ('pending', 'confirmed') then
    v_kind := 'cancelled';
  elsif new.starts_at <> old.starts_at and new.status in ('pending', 'confirmed') then
    v_kind := 'changed';
  else
    return null;
  end if;
  perform private.enqueue_booking_notice(
    array[new.id], ('booking_' || v_kind)::public.message_kind,
    case when v_kind = 'changed' then old.starts_at end);
  perform private.enqueue_staff_push(
    new.staff_id, v_kind, new.starts_at,
    case when v_kind = 'changed' then old.starts_at end, new.status = 'pending');
  if v_kind = 'changed' and old.staff_id <> new.staff_id then
    perform private.enqueue_staff_push(old.staff_id, 'cancelled', old.starts_at, null, false);
  end if;
  return null;
end;
$function$;

CREATE OR REPLACE FUNCTION private.booking_waitlist_rules()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_disc text;
  v_client uuid;
begin
  -- Junção de fichas: só muda a ficha (ver private.client_merge_move).
  if tg_op = 'UPDATE' and private.client_merge_move(to_jsonb(old), to_jsonb(new)) then
    return new;
  end if;
  if new.service_id is not null then
    select discipline_id into v_disc from public.services where id = new.service_id;
    if new.discipline_id is null then
      new.discipline_id := v_disc;
    elsif new.discipline_id is distinct from v_disc then
      raise exception 'O serviço não é desta especialidade.'
        using errcode = 'check_violation', hint = 'waitlist_discipline';
    end if;
  end if;

  if new.status = 'open' then
    new.closed_at := null;
    new.closed_by := null;
    new.close_reason := null;
    new.appointment_id := null;
  elsif tg_op = 'INSERT' then
    new.closed_at := now();
    new.closed_by := rls.current_staff_id();
  elsif old.status is distinct from new.status then
    new.closed_at := now();
    new.closed_by := rls.current_staff_id();
  end if;

  if new.status = 'booked' then
    select client_id into v_client from public.appointments where id = new.appointment_id;
    if v_client is distinct from new.client_id then
      raise exception 'A marcação é de outro cliente.'
        using errcode = 'check_violation', hint = 'waitlist_client';
    end if;
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION private.after_enrollment_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  -- Junção de fichas: só muda a ficha (ver private.client_merge_move).
  if tg_op = 'UPDATE' and private.client_merge_move(to_jsonb(old), to_jsonb(new)) then
    return new;
  end if;
  if private.enrollment_active(old.status) and not private.enrollment_active(new.status) then
    perform private.waitlist_refresh_session(new.session_id);
  end if;
  return null;
end;
$function$;

CREATE OR REPLACE FUNCTION private.check_enrollment()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_s      public.class_sessions%rowtype;
  v_booked integer;
begin
  -- Junção de fichas: só muda a ficha (ver private.client_merge_move).
  if tg_op = 'UPDATE' and private.client_merge_move(to_jsonb(old), to_jsonb(new)) then
    return new;
  end if;
  if not private.enrollment_active(new.status) then
    new.cancelled_at := coalesce(new.cancelled_at, now());
    return new;
  end if;
  if tg_op = 'UPDATE' and private.enrollment_active(old.status) then
    return new;
  end if;
  if not exists (select 1 from public.clients where id = new.client_id and is_active) then
    perform private.pilates_error('client_inactive', 'Ficha de cliente inativa.');
  end if;
  select * into v_s from public.class_sessions where id = new.session_id for update;
  if v_s.status <> 'scheduled' then
    perform private.pilates_error('session_cancelled', 'Esta aula foi cancelada.');
  end if;
  select count(*) into v_booked from public.class_enrollments
   where session_id = new.session_id and id <> new.id and private.enrollment_active(status);
  if v_booked >= v_s.capacity then
    perform private.pilates_error('class_full',
      format('Aula cheia (%s).', to_char(v_s.starts_at at time zone 'Europe/Lisbon', 'DD/MM HH24:MI')));
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION private.check_membership()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_t     public.class_templates%rowtype;
  v_count integer;
begin
  -- Junção de fichas: só muda a ficha (ver private.client_merge_move).
  if tg_op = 'UPDATE' and private.client_merge_move(to_jsonb(old), to_jsonb(new)) then
    return new;
  end if;
  select * into v_t from public.class_templates where id = new.template_id for update;
  if tg_op = 'INSERT' and not v_t.is_active then
    perform private.pilates_error('template_inactive', 'Esta turma já não está ativa.');
  end if;
  if tg_op = 'INSERT' and not exists (select 1 from public.clients where id = new.client_id and is_active) then
    perform private.pilates_error('client_inactive', 'Ficha de cliente inativa.');
  end if;
  select count(*) into v_count from public.class_memberships m
   where m.template_id = new.template_id and m.id <> new.id
     and daterange(m.starts_on, m.ends_on, '[]') && daterange(new.starts_on, new.ends_on, '[]');
  if v_count >= v_t.capacity then
    perform private.pilates_error('class_full', 'A turma já tem todos os lugares fixos ocupados.');
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION private.class_memberships_plan()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_prod public.pilates_products%rowtype;
  v_n    integer;
  v_end  date;
begin
  -- Junção de fichas: só muda a ficha (ver private.client_merge_move).
  if tg_op = 'UPDATE' and private.client_merge_move(to_jsonb(old), to_jsonb(new)) then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if not exists (select 1 from public.pilates_plans p
                    where p.client_id = new.client_id and p.cancelled_at is null
                      and (p.ends_on is null or p.ends_on >= new.starts_on)) then
      v_n := private.pilates_spots(new.client_id, new.starts_on);
      select * into v_prod from public.pilates_products
       where kind = 'monthly' and is_active and classes_per_week = v_n;
      if found then
        insert into public.pilates_plans
          (client_id, classes_per_week, monthly_price_cents, starts_on, product_id)
        values (new.client_id, v_n, v_prod.price_cents, new.starts_on, v_prod.id);
      end if;
    end if;
  elsif new.ends_on is not null and new.ends_on is distinct from old.ends_on then
    if not exists (select 1 from public.class_memberships m
                    where m.client_id = new.client_id
                      and (m.ends_on is null or m.ends_on > new.ends_on)) then
      v_end := private.month_end(new.ends_on);
      update public.pilates_plans p
         set ends_on = v_end
       where p.client_id = new.client_id and p.cancelled_at is null
         and p.starts_on <= v_end
         and (p.ends_on is null or p.ends_on > v_end);
      -- Mudança marcada para depois (ex.: 2× a partir do mês seguinte) que já não acontece.
      update public.pilates_plans p
         set cancelled_at = now()
       where p.client_id = new.client_id and p.cancelled_at is null
         and p.starts_on > v_end
         and not exists (select 1 from public.manual_payments mp
                          where mp.plan_id = p.id and mp.voided_at is null);
    end if;
  end if;
  return null;
end;
$function$;

CREATE OR REPLACE FUNCTION private.consents_append_only()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  -- Junção de fichas: só muda a ficha (ver private.client_merge_move).
  if tg_op = 'UPDATE' and private.client_merge_move(to_jsonb(old), to_jsonb(new)) then
    return new;
  end if;
  raise exception 'os consentimentos não se alteram nem se apagam: regista um novo'
    using errcode = 'check_violation', hint = 'consent_append_only';
end;
$function$;

CREATE OR REPLACE FUNCTION private.append_only()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  -- Junção de fichas: só muda a ficha (ver private.client_merge_move).
  if tg_op = 'UPDATE' and private.client_merge_move(to_jsonb(old), to_jsonb(new)) then
    return new;
  end if;
  raise exception 'Registo só de acrescentar: não se altera nem se apaga.'
    using errcode = 'check_violation', hint = 'append_only';
end;
$function$;

CREATE OR REPLACE FUNCTION private.invoice_payment_voided()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  -- Junção de fichas: só muda a ficha (ver private.client_merge_move).
  if tg_op = 'UPDATE' and private.client_merge_move(to_jsonb(old), to_jsonb(new)) then
    return new;
  end if;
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
$function$;

CREATE OR REPLACE FUNCTION private.payment_only_void()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  -- Junção de fichas: só muda a ficha (ver private.client_merge_move).
  if tg_op = 'UPDATE' and private.client_merge_move(to_jsonb(old), to_jsonb(new)) then
    return new;
  end if;
  if tg_op = 'DELETE' then
    raise exception 'Pagamentos não se apagam: anula-se com motivo.' using errcode = 'check_violation', hint = 'append_only';
  end if;
  if old.voided_at is not null
     or (to_jsonb(new) - array['voided_at', 'voided_by', 'void_reason'])
        is distinct from (to_jsonb(old) - array['voided_at', 'voided_by', 'void_reason']) then
    raise exception 'Pagamentos não se alteram: anula-se com motivo e regista-se de novo.'
      using errcode = 'check_violation', hint = 'append_only';
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION private.pilates_plan_product_check()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v public.pilates_products%rowtype;
begin
  -- Junção de fichas: só muda a ficha (ver private.client_merge_move).
  if tg_op = 'UPDATE' and private.client_merge_move(to_jsonb(old), to_jsonb(new)) then
    return new;
  end if;
  new.price_reason := nullif(btrim(coalesce(new.price_reason, '')), '');
  if new.product_id is null then
    return new;
  end if;
  select * into v from public.pilates_products where id = new.product_id;
  if v.kind is distinct from 'monthly' then
    perform private.pilates_error('product_kind', 'Escolhe uma mensalidade do preçário.');
  end if;
  if v.classes_per_week <> new.classes_per_week then
    perform private.pilates_error('product_kind', 'A mensalidade escolhida é de outras vezes por semana.');
  end if;
  if new.monthly_price_cents <> v.price_cents and length(coalesce(new.price_reason, '')) < 3 then
    perform private.pilates_error('price_reason', 'Preço diferente da tabela: escreve o motivo do preço especial.');
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION private.waitlist_offer_message()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  s public.message_settings;
begin
  -- Junção de fichas: só muda a ficha (ver private.client_merge_move).
  if tg_op = 'UPDATE' and private.client_merge_move(to_jsonb(old), to_jsonb(new)) then
    return new;
  end if;
  if new.status <> 'offered' or old.status is not distinct from new.status then
    return new;
  end if;
  select * into s from public.message_settings;
  if not private.consent_granted(new.client_id, 'reminders') then
    return new;
  end if;
  insert into public.message_outbox (client_id, channel, kind, waitlist_entry_id, ref_at, created_by)
  select new.client_id, ch.channel, 'waitlist_offer', new.id, coalesce(new.offered_at, now()), null
    from public.clients c
   cross join lateral (values ('sms'::public.message_channel), ('email'::public.message_channel),
                              ('push'::public.message_channel)) ch (channel)
   where c.id = new.client_id and c.is_active
     and ((ch.channel = 'sms' and s.waitlist_sms and private.sms_capable(c.phone_e164))
       or (ch.channel = 'email' and s.waitlist_email and c.email is not null)
       or (ch.channel = 'push' and s.push_clients and private.has_push(c.user_id)))
  on conflict do nothing;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION private.clinical_documents_frozen()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  -- Junção de fichas: só muda a ficha (ver private.client_merge_move).
  if tg_op = 'UPDATE' and private.client_merge_move(to_jsonb(old), to_jsonb(new)) then
    return new;
  end if;
  raise exception 'um documento emitido não se altera' using errcode = 'insufficient_privilege';
end;
$function$;

-- Avisos de duplicados: ignorar as fichas que já foram juntas a outra.
CREATE OR REPLACE FUNCTION public.client_duplicates(p_phone text DEFAULT NULL::text, p_email text DEFAULT NULL::text, p_nif text DEFAULT NULL::text, p_exclude uuid DEFAULT NULL::uuid)
 RETURNS TABLE(id uuid, full_name text, phone_e164 text, email text, nif text, matched text[])
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select c.id, c.full_name,
         case when private.can_see_contacts() then c.phone_e164 end,
         case when private.can_see_contacts() then c.email end,
         c.nif,
         array_remove(array[
           case when p_phone is not null
                 and (c.phone_e164 = p_phone or c.phone_alt_e164 = p_phone) then 'phone' end,
           case when p_email is not null and lower(c.email) = lower(p_email) then 'email' end,
           case when p_nif is not null and c.nif = p_nif then 'nif' end
         ], null)
    from public.clients c
   where rls.has_permission('clients.view')
     and c.merged_into is null  -- fichas já juntas não contam como duplicadas
     and (p_exclude is null or c.id <> p_exclude)
     and ((p_phone is not null and (c.phone_e164 = p_phone or c.phone_alt_e164 = p_phone))
          or (p_email is not null and lower(c.email) = lower(p_email))
          or (p_nif is not null and c.nif = p_nif))
   order by c.full_name
   limit 5;
$function$;

-- Porque é que estas duas fichas não se podem juntar já (null = podem).
create function private.client_merge_conflict(p_keep uuid, p_merge uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_keep = p_merge then 'merge_same'
    when exists (select 1 from public.clients c where c.id in (p_keep, p_merge) and c.merged_into is not null)
      then 'merge_already'
    when (select count(*) from public.clients c where c.id in (p_keep, p_merge)) < 2 then 'merge_missing'
    when (select count(*) from public.clients c where c.id in (p_keep, p_merge) and c.user_id is not null) = 2
      then 'merge_two_accounts'
    when exists (
      select 1 from public.class_memberships a join public.class_memberships b
        on b.template_id = a.template_id
       and daterange(a.starts_on, a.ends_on, '[]') && daterange(b.starts_on, b.ends_on, '[]')
       where a.client_id = p_keep and b.client_id = p_merge)
      or exists (
      select 1 from public.pilates_plans a join public.pilates_plans b
        on daterange(a.starts_on, a.ends_on, '[]') && daterange(b.starts_on, b.ends_on, '[]')
       where a.client_id = p_keep and b.client_id = p_merge
         and a.cancelled_at is null and b.cancelled_at is null)
      or exists (
      select 1 from public.class_enrollments a join public.class_enrollments b on b.session_id = a.session_id
       where a.client_id = p_keep and b.client_id = p_merge
         and a.status in ('booked', 'attended', 'no_show') and b.status in ('booked', 'attended', 'no_show'))
      or ((select count(*) from public.class_enrollments e
            where e.client_id in (p_keep, p_merge) and e.kind = 'trial'
              and e.status not in ('cancelled_on_time', 'cancelled_late', 'session_cancelled', 'withdrawn')) > 1)
      or exists (
      select 1 from public.waitlist_entries a join public.waitlist_entries b
        on (b.session_id = a.session_id or b.template_id = a.template_id)
       where a.client_id = p_keep and b.client_id = p_merge
         and a.status in ('waiting', 'offered') and b.status in ('waiting', 'offered'))
      then 'merge_pilates'
  end;
$$;
revoke all on function private.client_merge_conflict(uuid, uuid) from public;

-- Tabelas com registos de um cliente (o que muda de ficha ao juntar).
create function private.client_merge_tables()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'public.appointments', 'public.manual_payments', 'public.client_packs', 'public.invoice_jobs',
    'public.class_memberships', 'public.class_enrollments', 'public.credit_ledger', 'public.waitlist_entries',
    'public.pilates_plans', 'public.booking_waitlist', 'public.client_consents', 'public.message_outbox',
    'clinical.episodes', 'clinical.entries', 'clinical.alerts', 'clinical.access_grants',
    'clinical.restricted_authorizations', 'clinical.attachments', 'clinical.consents',
    'clinical.questionnaires', 'clinical.documents', 'clinical.exercise_plans'
  ];
$$;
revoke all on function private.client_merge_tables() from public;

-- O que vai mudar de ficha (só números; nada clínico além do total de registos).
create function public.client_merge_preview(p_keep uuid, p_merge uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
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
      else 'clinical'
    end;
    v_counts := jsonb_set(v_counts, array[v_group], to_jsonb(coalesce((v_counts ->> v_group)::bigint, 0) + v_n));
  end loop;
  return jsonb_build_object('counts', v_counts, 'conflict', private.client_merge_conflict(p_keep, p_merge));
end;
$$;
revoke all on function public.client_merge_preview(uuid, uuid) from public, anon;
grant execute on function public.client_merge_preview(uuid, uuid) to authenticated;

-- Juntar a ficha p_merge à ficha p_keep. Devolve o id do registo em client_merges.
create function public.client_merge(p_keep uuid, p_merge uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_conflict text;
  v_keep public.clients;
  v_dup public.clients;
  v_moved jsonb := '{}'::jsonb;
  v_ids jsonb;
  v_table text;
  v_filled text[] := '{}';
  v_alt text;
  v_id uuid;
begin
  if not (rls.has_permission('clients.merge') and rls.has_permission('clients.manage')
          and rls.has_permission('clients.contacts')) then
    raise exception 'Sem permissão para juntar fichas.' using errcode = '42501';
  end if;
  -- Bloquear as duas fichas (por ordem, para não haver impasses).
  perform 1 from public.clients where id in (p_keep, p_merge) order by id for update;
  v_conflict := private.client_merge_conflict(p_keep, p_merge);
  if v_conflict is not null then
    raise exception 'Estas fichas não se podem juntar.' using errcode = '23514', hint = v_conflict;
  end if;
  select * into v_keep from public.clients where id = p_keep;
  select * into v_dup from public.clients where id = p_merge;

  perform set_config('rclinic.client_merge', 'on', true);

  foreach v_table in array private.client_merge_tables() loop
    if v_table = 'public.message_outbox' then
      -- A mesma campanha não se envia duas vezes à mesma pessoa: essas ficam na ficha antiga.
      with u as (
        update public.message_outbox m set client_id = p_keep
         where m.client_id = p_merge
           and not (m.campaign_id is not null and exists (
             select 1 from public.message_outbox k
              where k.client_id = p_keep and k.campaign_id = m.campaign_id and k.channel = m.channel))
        returning m.id)
      select coalesce(jsonb_agg(id), '[]'::jsonb) into v_ids from u;
    else
      execute format(
        'with u as (update %s set client_id = $1 where client_id = $2 returning id)
         select coalesce(jsonb_agg(id), ''[]''::jsonb) from u', v_table)
        into v_ids using p_keep, p_merge;
    end if;
    if jsonb_array_length(v_ids) > 0 then
      v_moved := v_moved || jsonb_build_object(v_table, v_ids);
    end if;
  end loop;

  -- Campos vazios da ficha que fica ← ficha repetida.
  if v_keep.nif is null and v_dup.nif is not null then v_filled := array_append(v_filled, 'nif'); end if;
  if v_keep.birth_date is null and v_dup.birth_date is not null then v_filled := array_append(v_filled, 'birth_date'); end if;
  if v_keep.phone_e164 is null and v_dup.phone_e164 is not null then v_filled := array_append(v_filled, 'phone_e164'); end if;
  if v_keep.email is null and v_dup.email is not null then v_filled := array_append(v_filled, 'email'); end if;
  if v_keep.legacy_ref is null and v_dup.legacy_ref is not null then v_filled := array_append(v_filled, 'legacy_ref'); end if;
  if v_keep.preferred_staff_id is null and v_dup.preferred_staff_id is not null then v_filled := array_append(v_filled, 'preferred_staff_id'); end if;
  if v_keep.agenda_note is null and v_dup.agenda_note is not null then v_filled := array_append(v_filled, 'agenda_note'); end if;
  if v_keep.billing_name is null and v_dup.billing_name is not null then v_filled := array_append(v_filled, 'billing_name'); end if;
  if v_keep.billing_address is null and v_dup.billing_address is not null then v_filled := array_append(v_filled, 'billing_address'); end if;
  if v_keep.postal_code is null and v_dup.postal_code is not null then v_filled := array_append(v_filled, 'postal_code'); end if;
  if v_keep.city is null and v_dup.city is not null then v_filled := array_append(v_filled, 'city'); end if;
  if v_keep.source is null and v_dup.source is not null then v_filled := array_append(v_filled, 'source'); end if;
  if v_keep.discount_id is null and v_dup.discount_id is not null then v_filled := array_append(v_filled, 'discount_id'); end if;
  if v_keep.sex is null and v_dup.sex is not null then v_filled := array_append(v_filled, 'sex'); end if;
  if v_keep.profession is null and v_dup.profession is not null then v_filled := array_append(v_filled, 'profession'); end if;
  if v_keep.user_id is null and v_dup.user_id is not null then v_filled := array_append(v_filled, 'user_id'); end if;
  -- O outro telemóvel não se perde: vai para o alternativo, se estiver livre.
  v_alt := case
    when v_keep.phone_alt_e164 is not null then v_keep.phone_alt_e164
    when v_dup.phone_e164 is not null and v_keep.phone_e164 is not null
         and v_dup.phone_e164 <> v_keep.phone_e164 then v_dup.phone_e164
    when v_dup.phone_alt_e164 is not null
         and v_dup.phone_alt_e164 is distinct from coalesce(v_keep.phone_e164, v_dup.phone_e164)
      then v_dup.phone_alt_e164
  end;
  if v_keep.phone_alt_e164 is null and v_alt is not null then v_filled := array_append(v_filled, 'phone_alt_e164'); end if;

  -- A conta da área de cliente passa para a ficha que fica (user_id é único).
  update public.clients
     set is_active = false, merged_into = p_keep, merged_at = now(), user_id = null
   where id = p_merge;

  update public.clients set
    nif                = coalesce(nif, v_dup.nif),
    birth_date         = coalesce(birth_date, v_dup.birth_date),
    phone_e164         = coalesce(phone_e164, v_dup.phone_e164),
    phone_alt_e164     = coalesce(phone_alt_e164, v_alt),
    email              = coalesce(email, v_dup.email),
    legacy_ref         = coalesce(legacy_ref, v_dup.legacy_ref),
    preferred_staff_id = coalesce(preferred_staff_id, v_dup.preferred_staff_id),
    agenda_note        = coalesce(agenda_note, v_dup.agenda_note),
    billing_name       = coalesce(billing_name, v_dup.billing_name),
    billing_address    = coalesce(billing_address, v_dup.billing_address),
    postal_code        = coalesce(postal_code, v_dup.postal_code),
    city               = coalesce(city, v_dup.city),
    source             = coalesce(source, v_dup.source),
    discount_id        = coalesce(discount_id, v_dup.discount_id),
    sex                = coalesce(sex, v_dup.sex),
    profession         = coalesce(profession, v_dup.profession),
    user_id            = coalesce(user_id, v_dup.user_id),
    is_active          = is_active or v_dup.is_active
   where id = p_keep;

  perform set_config('rclinic.client_merge', '', true);

  insert into public.client_merges (kept_client_id, merged_client_id, moved, filled)
  values (p_keep, p_merge, v_moved, v_filled)
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.client_merge(uuid, uuid) from public, anon;
grant execute on function public.client_merge(uuid, uuid) to authenticated;
