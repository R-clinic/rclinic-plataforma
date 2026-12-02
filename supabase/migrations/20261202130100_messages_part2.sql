-- =============================================================================
-- Fase 4 (parte 2) — decisões do Rodrigo (2026-12-02):
--  * Avisos quando a marcação é feita, mudada ou cancelada: **só por email** (e na app,
--    se o cliente ligou as notificações). Marcações do portal avisam sempre; as da
--    equipa só se "Avisar o cliente" estiver ligado (a app chama messages_notify_booking).
--    Séries: um só aviso com a lista das datas.
--  * Notificações na app (web push) para clientes (lembretes, avisos, vagas) e para a
--    equipa (marcação/cancelamento online na própria agenda). **Sem dados de saúde**:
--    nem serviço, nem especialidade, nem nome do cliente nas notificações da equipa.
--  * Campanhas (promoções/novidades): só a quem autorizou (marketing_sms/marketing_email),
--    filtros simples (todos, veio nos últimos X meses, não vem há X meses, alunos de
--    Pilates) e sempre com "deixar de receber" (link com código aleatório).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Definições
-- -----------------------------------------------------------------------------
alter table public.message_settings
  add column notice_email boolean not null default true,
  add column push_clients boolean not null default true,
  add column push_staff   boolean not null default true;

-- -----------------------------------------------------------------------------
-- 2. Notificações na app: um registo por aparelho (navegador) de cada utilizador.
-- -----------------------------------------------------------------------------
create table public.push_subscriptions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  endpoint     text not null unique check (endpoint ~ '^https://' and length(endpoint) <= 1000),
  p256dh       text not null check (length(p256dh) between 20 and 200),
  auth         text not null check (length(auth) between 8 and 100),
  device       text check (length(device) <= 120),
  created_at   timestamptz not null default now(),
  last_used_at timestamptz
);
comment on table public.push_subscriptions is
  'Aparelhos com notificações ligadas. Cada pessoa vê e apaga só os seus; o envio usa a chave secreta.';
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
create policy push_subscriptions_select on public.push_subscriptions
  for select to authenticated using (user_id = auth.uid());
create policy push_subscriptions_delete on public.push_subscriptions
  for delete to authenticated using (user_id = auth.uid());
grant select, delete on public.push_subscriptions to authenticated;
grant select, update, delete on public.push_subscriptions to service_role;

create function private.has_push(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_user is not null
     and exists (select 1 from public.push_subscriptions p where p.user_id = p_user);
$$;
revoke all on function private.has_push(uuid) from public, anon, authenticated;

-- Ligar as notificações neste aparelho. Um aparelho pertence a quem o ligou por último
-- (ex.: computador partilhado). Máximo de 10 aparelhos por pessoa.
create function public.push_subscribe(p_endpoint text, p_p256dh text, p_auth text, p_device text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'sem sessão' using errcode = 'insufficient_privilege';
  end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, device)
  values (v_user, p_endpoint, p_p256dh, p_auth, left(nullif(btrim(p_device), ''), 120))
  on conflict (endpoint) do update
     set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
         device = excluded.device, created_at = now();
  delete from public.push_subscriptions p
   where p.user_id = v_user
     and p.id not in (select q.id from public.push_subscriptions q
                       where q.user_id = v_user order by q.created_at desc limit 10);
end;
$$;
revoke all on function public.push_subscribe(text, text, text, text) from public, anon;
grant execute on function public.push_subscribe(text, text, text, text) to authenticated;

create function public.push_unsubscribe(p_endpoint text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id = auth.uid();
$$;
revoke all on function public.push_unsubscribe(text) from public, anon;
grant execute on function public.push_unsubscribe(text) to authenticated;

-- -----------------------------------------------------------------------------
-- 3. Campanhas
-- -----------------------------------------------------------------------------
create type public.campaign_audience as enum ('all', 'recent', 'lapsed', 'pilates');
create type public.campaign_status as enum ('draft', 'sent');

create table public.campaigns (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(btrim(name)) between 1 and 120),
  channel    public.message_channel not null check (channel in ('sms', 'email')),
  subject    text check (length(subject) <= 150),
  body       text not null check (length(btrim(body)) between 1 and 2000),
  audience   public.campaign_audience not null default 'all',
  months     smallint not null default 6 check (months between 1 and 36),
  status     public.campaign_status not null default 'draft',
  recipients integer,
  created_by uuid references public.staff_members (id) default rls.current_staff_id(),
  sent_by    uuid references public.staff_members (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  sent_at    timestamptz,
  check (channel <> 'email' or length(btrim(coalesce(subject, ''))) > 0),
  check (channel <> 'sms' or length(body) <= 480)
);
comment on table public.campaigns is
  'Promoções e novidades por SMS/email. Só para quem autorizou; cada mensagem tem "deixar de receber".';
create index campaigns_created_idx on public.campaigns (created_at desc);

create trigger campaigns_updated_at
  before update on public.campaigns
  for each row execute function private.set_updated_at();

alter table public.campaigns enable row level security;
create policy campaigns_select on public.campaigns
  for select to authenticated using (rls.has_permission('messages.manage'));
create policy campaigns_insert on public.campaigns
  for insert to authenticated
  with check (rls.has_permission('messages.manage') and status = 'draft'
              and created_by is not distinct from rls.current_staff_id());
-- Só rascunhos se mudam ou apagam; enviar é com campaign_send.
create policy campaigns_update on public.campaigns
  for update to authenticated
  using (rls.has_permission('messages.manage') and status = 'draft')
  with check (rls.has_permission('messages.manage') and status = 'draft');
create policy campaigns_delete on public.campaigns
  for delete to authenticated
  using (rls.has_permission('messages.manage') and status = 'draft');
grant select, insert, update, delete on public.campaigns to authenticated;
select audit.track('public.campaigns');

-- -----------------------------------------------------------------------------
-- 4. Fila: mensagens para a equipa, detalhes (datas), campanhas e "deixar de receber"
-- -----------------------------------------------------------------------------
alter table public.message_outbox
  add column staff_id    uuid references public.staff_members (id) on delete cascade,
  add column details     jsonb check (details is null or pg_column_size(details) <= 4000),
  add column campaign_id uuid references public.campaigns (id) on delete cascade,
  add column unsub_code  text unique check (unsub_code ~ '^[0-9a-f]{16}$');
alter table public.message_outbox drop constraint message_outbox_check;
alter table public.message_outbox add constraint message_outbox_recipient
  check (kind = 'test' or client_id is not null or staff_id is not null);
create unique index message_outbox_one_campaign
  on public.message_outbox (campaign_id, client_id, channel) where campaign_id is not null;

-- -----------------------------------------------------------------------------
-- 5. Avisos de marcação (feita / mudada / cancelada)
-- -----------------------------------------------------------------------------
-- Põe na fila um aviso por cliente (séries = um só aviso com a lista). Só marcações
-- futuras; respeita as especialidades/profissionais sem lembretes e o consentimento.
create function private.enqueue_booking_notice(
  p_ids uuid[], p_kind public.message_kind, p_old_start timestamptz default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  s   public.message_settings;
  r   record;
  v_n integer := 0;
  v_k integer;
begin
  if p_kind not in ('booking_created', 'booking_changed', 'booking_cancelled') then
    raise exception 'tipo inválido' using errcode = 'check_violation';
  end if;
  select * into s from public.message_settings;
  for r in
    select a.client_id,
           array_agg(a.id order by a.starts_at) as ids,
           array_agg(a.starts_at order by a.starts_at) as times,
           bool_or(a.status = 'pending') as pending
      from public.appointments a
      join public.services sv on sv.id = a.service_id
     where a.id = any (p_ids)
       and a.starts_at > now()
       and case when p_kind = 'booking_cancelled'
                then a.status in ('cancelled_on_time', 'cancelled_late')
                else a.status in ('pending', 'confirmed') end
       and not private.reminder_excluded(a.staff_id, sv.discipline_id)
     group by a.client_id
  loop
    insert into public.message_outbox (client_id, channel, kind, details, created_by)
    select c.id, ch.channel, p_kind,
           jsonb_build_object('ids', to_jsonb(r.ids), 'times', to_jsonb(r.times[1:12]),
                              'count', cardinality(r.times), 'old', p_old_start,
                              'pending', r.pending),
           rls.current_staff_id()
      from public.clients c
     cross join lateral (values ('email'::public.message_channel), ('push'::public.message_channel)) ch (channel)
     where c.id = r.client_id and c.is_active
       and private.consent_granted(c.id, 'reminders')
       and ((ch.channel = 'email' and s.notice_email and c.email is not null)
         or (ch.channel = 'push' and s.push_clients and private.has_push(c.user_id)));
    get diagnostics v_k = row_count;
    v_n := v_n + v_k;
  end loop;
  return v_n;
end;
$$;
revoke all on function private.enqueue_booking_notice(uuid[], public.message_kind, timestamptz)
  from public, anon, authenticated;

-- Notificação na app para o profissional: sem nome do cliente nem serviço.
create function private.enqueue_staff_push(
  p_staff uuid, p_what text, p_start timestamptz, p_old timestamptz, p_pending boolean)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.message_outbox (staff_id, channel, kind, details, created_by)
  select m.id, 'push', 'staff_booking',
         jsonb_build_object('what', p_what, 'times', jsonb_build_array(p_start),
                            'old', p_old, 'pending', p_pending),
         null
    from public.staff_members m
   cross join public.message_settings s
   where m.id = p_staff and m.is_active and s.push_staff and private.has_push(m.user_id);
$$;
revoke all on function private.enqueue_staff_push(uuid, text, timestamptz, timestamptz, boolean)
  from public, anon, authenticated;

-- Equipa: "Avisar o cliente" ligado no formulário → a app chama esta função depois de gravar.
create function public.messages_notify_booking(
  p_ids uuid[], p_kind text, p_old_start timestamptz default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not rls.is_staff() then
    raise exception 'sem permissão' using errcode = 'insufficient_privilege';
  end if;
  if p_kind not in ('created', 'changed', 'cancelled')
     or coalesce(cardinality(p_ids), 0) not between 1 and 60 then
    raise exception 'pedido inválido' using errcode = 'check_violation';
  end if;
  -- Só marcações que esta pessoa pode gerir.
  if exists (
    select 1 from unnest(p_ids) x (id)
      left join public.appointments a on a.id = x.id
     where a.id is null
        or not (rls.has_permission('agenda.manage')
                or (rls.has_permission('agenda.manage_own') and a.staff_id = rls.current_staff_id()))
  ) then
    raise exception 'sem permissão' using errcode = 'insufficient_privilege';
  end if;
  return private.enqueue_booking_notice(
    p_ids, ('booking_' || p_kind)::public.message_kind,
    case when p_kind = 'changed' then p_old_start end);
end;
$$;
revoke all on function public.messages_notify_booking(uuid[], text, timestamptz) from public, anon;
grant execute on function public.messages_notify_booking(uuid[], text, timestamptz) to authenticated;

-- Portal: o cliente marcou, mudou ou cancelou → avisa sempre o cliente e o profissional.
-- Pedido online confirmado pela receção → aviso de marcação confirmada.
create function private.appointments_notice()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_client uuid := private.current_client_id();
  v_kind   text;
begin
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
$$;
revoke all on function private.appointments_notice() from public, anon, authenticated;
create trigger appointments_notice
  after insert or update of starts_at, status on public.appointments
  for each row execute function private.appointments_notice();

-- -----------------------------------------------------------------------------
-- 6. Lembretes e vagas também na app (se o cliente ligou as notificações)
-- -----------------------------------------------------------------------------
create or replace function private.enqueue_reminders(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  s        public.message_settings;
  v_local  timestamp := p_now at time zone 'Europe/Lisbon';
  v_day    date;
  v_from   timestamptz;
  v_to     timestamptz;
  v_n      integer := 0;
  v_k      integer;
begin
  select * into s from public.message_settings;
  if not s.reminders_enabled or v_local::time < s.reminder_send_time then
    return 0;
  end if;
  v_day  := v_local::date + s.reminder_days_before;
  v_from := v_day::timestamp at time zone 'Europe/Lisbon';
  v_to   := (v_day + 1)::timestamp at time zone 'Europe/Lisbon';

  -- Consultas
  insert into public.message_outbox (client_id, channel, kind, appointment_id, scheduled_for, created_by)
  select a.client_id, ch.channel, 'reminder', a.id, p_now, null
    from public.appointments a
    join public.clients c on c.id = a.client_id
    join public.services sv on sv.id = a.service_id
   cross join lateral (values ('sms'::public.message_channel), ('email'::public.message_channel),
                              ('push'::public.message_channel)) ch (channel)
   where a.starts_at >= v_from and a.starts_at < v_to
     and a.status in ('pending', 'confirmed')
     and not private.reminder_excluded(a.staff_id, sv.discipline_id)
     and c.is_active
     and private.consent_granted(c.id, 'reminders')
     and ((ch.channel = 'sms' and s.reminder_sms and private.sms_capable(c.phone_e164))
       or (ch.channel = 'email' and s.reminder_email and c.email is not null)
       or (ch.channel = 'push' and s.push_clients and private.has_push(c.user_id)))
  on conflict do nothing;
  get diagnostics v_k = row_count;
  v_n := v_n + v_k;

  -- Aulas de Pilates (só se ligado: quem tem lugar fixo recebe todas as semanas)
  if s.reminder_pilates then
    insert into public.message_outbox (client_id, channel, kind, enrollment_id, scheduled_for, created_by)
    select e.client_id, ch.channel, 'class_reminder', e.id, p_now, null
      from public.class_enrollments e
      join public.class_sessions ss on ss.id = e.session_id
      join public.clients c on c.id = e.client_id
      join public.services sv on sv.id = ss.service_id
     cross join lateral (values ('sms'::public.message_channel), ('email'::public.message_channel),
                                ('push'::public.message_channel)) ch (channel)
     where ss.starts_at >= v_from and ss.starts_at < v_to
       and ss.status = 'scheduled'
       and e.status = 'booked'
       and not private.reminder_excluded(ss.staff_id, sv.discipline_id)
       and c.is_active
       and private.consent_granted(c.id, 'reminders')
       and ((ch.channel = 'sms' and s.reminder_sms and private.sms_capable(c.phone_e164))
         or (ch.channel = 'email' and s.reminder_email and c.email is not null)
         or (ch.channel = 'push' and s.push_clients and private.has_push(c.user_id)))
    on conflict do nothing;
    get diagnostics v_k = row_count;
    v_n := v_n + v_k;
  end if;
  return v_n;
end;
$$;

create or replace function private.waitlist_offer_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.message_settings;
begin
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
$$;

-- -----------------------------------------------------------------------------
-- 7. Campanhas: destinatários, contagem e envio
-- -----------------------------------------------------------------------------
-- Última vez que veio (consulta "Chegou"/"Concluída" ou aula com presença).
create function private.last_visit(p_client uuid)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(
    (select max(a.starts_at) from public.appointments a
      where a.client_id = p_client and a.status in ('arrived', 'completed')),
    (select max(ss.starts_at) from public.class_enrollments e
       join public.class_sessions ss on ss.id = e.session_id
      where e.client_id = p_client and e.status = 'attended'));
$$;
revoke all on function private.last_visit(uuid) from public, anon, authenticated;

create function private.campaign_recipients(
  p_channel public.message_channel, p_audience public.campaign_audience, p_months smallint)
returns table (client_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id
    from public.clients c
   where c.is_active
     and private.consent_granted(c.id,
           case when p_channel = 'sms' then 'marketing_sms' else 'marketing_email' end::public.consent_purpose)
     and case when p_channel = 'sms' then private.sms_capable(c.phone_e164)
              else c.email is not null end
     and case p_audience
           when 'all' then true
           when 'recent' then
             private.last_visit(c.id) >= now() - make_interval(months => p_months)
           when 'lapsed' then
             private.last_visit(c.id) < now() - make_interval(months => p_months)
             and not exists (select 1 from public.appointments a
                              where a.client_id = c.id and a.starts_at > now()
                                and a.status in ('pending', 'confirmed'))
           when 'pilates' then
             exists (select 1 from public.class_memberships m
                      where m.client_id = c.id
                        and m.starts_on <= (now() at time zone 'Europe/Lisbon')::date
                        and (m.ends_on is null or m.ends_on >= (now() at time zone 'Europe/Lisbon')::date))
         end;
$$;
revoke all on function private.campaign_recipients(public.message_channel, public.campaign_audience, smallint)
  from public, anon, authenticated;

-- Quantos clientes recebem (antes de enviar).
create function public.campaign_preview(
  p_channel public.message_channel, p_audience public.campaign_audience, p_months smallint)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not rls.has_permission('messages.manage') then
    raise exception 'sem permissão' using errcode = 'insufficient_privilege';
  end if;
  if p_channel not in ('sms', 'email') then
    raise exception 'canal inválido' using errcode = 'check_violation';
  end if;
  return (select count(*) from private.campaign_recipients(p_channel, p_audience, p_months));
end;
$$;
revoke all on function public.campaign_preview(public.message_channel, public.campaign_audience, smallint)
  from public, anon;
grant execute on function public.campaign_preview(public.message_channel, public.campaign_audience, smallint)
  to authenticated;

-- Enviar: põe na fila uma mensagem por cliente, cada uma com o seu código "deixar de receber".
create function public.campaign_send(p_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.campaigns;
  v_n integer;
begin
  if not rls.has_permission('messages.manage') then
    raise exception 'sem permissão' using errcode = 'insufficient_privilege';
  end if;
  select * into v from public.campaigns where id = p_id for update;
  if v.id is null then
    raise exception 'campanha não encontrada' using errcode = 'no_data_found';
  end if;
  if v.status <> 'draft' then
    raise exception 'esta campanha já foi enviada' using errcode = 'check_violation', hint = 'campaign_sent';
  end if;
  insert into public.message_outbox (client_id, channel, kind, campaign_id, unsub_code, created_by)
  select r.client_id, v.channel, 'campaign', v.id,
         encode(extensions.gen_random_bytes(8), 'hex'), rls.current_staff_id()
    from private.campaign_recipients(v.channel, v.audience, v.months) r
  on conflict do nothing;
  get diagnostics v_n = row_count;
  update public.campaigns
     set status = 'sent', recipients = v_n, sent_at = now(), sent_by = rls.current_staff_id()
   where id = p_id;
  return v_n;
end;
$$;
revoke all on function public.campaign_send(uuid) from public, anon;
grant execute on function public.campaign_send(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 8. "Deixar de receber" (link no email/SMS; sem sessão). Mostra só o tipo de mensagem.
-- -----------------------------------------------------------------------------
create function public.messages_unsubscribe_info(p_code text)
returns table (purpose public.consent_purpose, still_subscribed boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select p.purpose, private.consent_granted(o.client_id, p.purpose)
    from public.message_outbox o
   cross join lateral (select case when o.channel = 'sms' then 'marketing_sms'
                                   else 'marketing_email' end::public.consent_purpose as purpose) p
   where p_code ~ '^[0-9a-f]{16}$' and o.unsub_code = p_code and o.kind = 'campaign';
$$;
revoke all on function public.messages_unsubscribe_info(text) from public;
grant execute on function public.messages_unsubscribe_info(text) to anon, authenticated;

create function public.messages_unsubscribe(p_code text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_client  uuid;
  v_purpose public.consent_purpose;
begin
  if p_code is null or p_code !~ '^[0-9a-f]{16}$' then
    return false;
  end if;
  select o.client_id,
         case when o.channel = 'sms' then 'marketing_sms' else 'marketing_email' end::public.consent_purpose
    into v_client, v_purpose
    from public.message_outbox o
   where o.unsub_code = p_code and o.kind = 'campaign';
  if v_client is null then
    return false;
  end if;
  if private.consent_granted(v_client, v_purpose) then
    insert into public.client_consents (client_id, purpose, granted, source, note, recorded_by)
    values (v_client, v_purpose, false, 'link', 'Pediu para deixar de receber (link na mensagem).', null);
  end if;
  return true;
end;
$$;
revoke all on function public.messages_unsubscribe(text) from public;
grant execute on function public.messages_unsubscribe(text) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- 9. Envio: devolve também os detalhes (datas), o utilizador da notificação e a campanha.
-- -----------------------------------------------------------------------------
drop function public.messages_claim(integer, timestamptz);
create function public.messages_claim(p_limit integer default 50, p_now timestamptz default now())
returns table (
  id uuid, channel public.message_channel, kind public.message_kind,
  to_phone text, to_email text, first_name text, starts_at timestamptz,
  offer_expires_at timestamptz, days_before smallint, sms_sender text,
  test_to text, test_body text,
  details jsonb, to_user uuid, campaign_subject text, campaign_body text, unsub_code text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hour integer := extract(hour from p_now at time zone 'Europe/Lisbon');
  v_day_ok boolean := v_hour >= 8 and v_hour < 21;
begin
  -- Reservas antigas (servidor caiu a meio): voltam à fila.
  update public.message_outbox o set status = 'queued'
   where o.status = 'sending' and o.updated_at < p_now - interval '15 minutes';

  -- O que já não faz sentido enviar.
  update public.message_outbox o
     set status = 'skipped', error = 'A marcação foi cancelada ou já passou.'
    from public.appointments a
   where o.status = 'queued' and o.appointment_id = a.id
     and (a.status not in ('pending', 'confirmed') or a.starts_at <= p_now);
  update public.message_outbox o
     set status = 'skipped', error = 'A marcação foi cancelada ou já passou.'
   where o.status = 'queued' and o.kind in ('booking_created', 'booking_changed')
     and not exists (
       select 1 from public.appointments a
        where a.id in (select (jsonb_array_elements_text(o.details -> 'ids'))::uuid)
          and a.status in ('pending', 'confirmed') and a.starts_at > p_now);
  -- Especialidade ou profissional sem lembretes (mudado depois de preparar).
  update public.message_outbox o
     set status = 'skipped', error = 'Sem lembretes para esta especialidade ou profissional.'
    from public.appointments a join public.services sv on sv.id = a.service_id
   where o.status = 'queued' and o.kind = 'reminder' and o.appointment_id = a.id
     and private.reminder_excluded(a.staff_id, sv.discipline_id);
  update public.message_outbox o
     set status = 'skipped', error = 'Sem lembretes para esta especialidade ou profissional.'
    from public.class_enrollments e
    join public.class_sessions ss on ss.id = e.session_id
    join public.services sv on sv.id = ss.service_id
   where o.status = 'queued' and o.kind = 'class_reminder' and o.enrollment_id = e.id
     and private.reminder_excluded(ss.staff_id, sv.discipline_id);
  update public.message_outbox o
     set status = 'skipped', error = 'A inscrição foi cancelada ou a aula já passou.'
    from public.class_enrollments e join public.class_sessions ss on ss.id = e.session_id
   where o.status = 'queued' and o.enrollment_id = e.id
     and (e.status <> 'booked' or ss.status <> 'scheduled' or ss.starts_at <= p_now);
  update public.message_outbox o
     set status = 'skipped', error = 'A oferta da vaga já terminou.'
    from public.waitlist_entries w
   where o.status = 'queued' and o.waitlist_entry_id = w.id
     and (w.status <> 'offered' or w.offer_expires_at <= p_now);
  -- Campanha: o cliente retirou a autorização entretanto.
  update public.message_outbox o
     set status = 'skipped', error = 'O cliente deixou de autorizar estas mensagens.'
   where o.status = 'queued' and o.kind = 'campaign'
     and not private.consent_granted(o.client_id,
           case when o.channel = 'sms' then 'marketing_sms' else 'marketing_email' end::public.consent_purpose);

  return query
  with picked as (
    select o.id from public.message_outbox o
     where o.status = 'queued' and o.scheduled_for <= p_now
       -- SMS e notificações só de dia (08:00–21:00); emails a qualquer hora.
       and (o.channel = 'email' or v_day_ok or o.kind = 'test')
     order by o.scheduled_for
     limit greatest(1, least(p_limit, 200))
     for update skip locked
  ), upd as (
    update public.message_outbox o set status = 'sending', attempts = o.attempts + 1
      from picked where o.id = picked.id
    returning o.*
  )
  select u.id, u.channel, u.kind,
         case when u.kind = 'test' then u.to_address else c.phone_e164 end,
         case when u.kind = 'test' then u.to_address else c.email end,
         split_part(btrim(coalesce(c.full_name, sm.display_name)), ' ', 1),
         coalesce(a.starts_at, ss.starts_at, ws.starts_at),
         w.offer_expires_at,
         (select ms.reminder_days_before from public.message_settings ms),
         (select ms.sms_sender from public.message_settings ms),
         u.to_address, u.body,
         u.details,
         coalesce(sm.user_id, c.user_id),
         cp.subject, cp.body, u.unsub_code
    from upd u
    left join public.clients c on c.id = u.client_id
    left join public.staff_members sm on sm.id = u.staff_id
    left join public.appointments a on a.id = u.appointment_id
    left join public.class_enrollments e on e.id = u.enrollment_id
    left join public.class_sessions ss on ss.id = e.session_id
    left join public.waitlist_entries w on w.id = u.waitlist_entry_id
    left join public.class_sessions ws on ws.id = w.session_id
    left join public.campaigns cp on cp.id = u.campaign_id;
end;
$$;
revoke all on function public.messages_claim(integer, timestamptz) from public, anon, authenticated;
grant execute on function public.messages_claim(integer, timestamptz) to service_role;

-- Teste de notificação na app (Definições → Mensagens / Preferências): para o próprio.
create function public.push_send_test()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_staff uuid := rls.current_staff_id();
  v_client uuid := private.current_client_id();
begin
  if not private.has_push(auth.uid()) then
    return 0;
  end if;
  -- No máximo um teste por minuto.
  if exists (select 1 from public.message_outbox o
              where o.kind = 'test' and o.channel = 'push' and o.created_at > now() - interval '1 minute'
                and (o.staff_id = v_staff or (v_staff is null and o.client_id = v_client))) then
    return 0;
  end if;
  insert into public.message_outbox (client_id, staff_id, channel, kind, to_address)
  values (case when v_staff is null then v_client end, v_staff, 'push', 'test', 'app');
  return 1;
end;
$$;
revoke all on function public.push_send_test() from public, anon;
grant execute on function public.push_send_test() to authenticated;

-- Registo de envios: também mensagens para a equipa e campanhas.
drop function public.message_log(integer, uuid);
create function public.message_log(p_limit integer default 100, p_client uuid default null)
returns table (id uuid, created_at timestamptz, sent_at timestamptz, channel public.message_channel,
               kind public.message_kind, status public.message_status, client_id uuid,
               client_name text, to_address text, subject text, body text, error text,
               provider text, scheduled_for timestamptz, staff_name text, campaign_name text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (rls.has_permission('messages.manage')
          or (p_client is not null and rls.has_permission('clients.view'))) then
    raise exception 'sem permissão' using errcode = 'insufficient_privilege';
  end if;
  return query
    select o.id, o.created_at, o.sent_at, o.channel, o.kind, o.status, o.client_id, c.full_name,
           -- Telefone/email só para quem os pode ver.
           case when rls.has_permission('clients.contacts') or o.kind = 'test' or o.channel = 'push'
                then o.to_address end,
           o.subject, o.body, o.error, o.provider, o.scheduled_for, sm.display_name, cp.name
      from public.message_outbox o
      left join public.clients c on c.id = o.client_id
      left join public.staff_members sm on sm.id = o.staff_id
      left join public.campaigns cp on cp.id = o.campaign_id
     where p_client is null or o.client_id = p_client
     order by o.created_at desc
     limit greatest(1, least(p_limit, 500));
end;
$$;
revoke all on function public.message_log(integer, uuid) from public, anon;
grant execute on function public.message_log(integer, uuid) to authenticated;
