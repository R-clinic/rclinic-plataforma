-- =============================================================================
-- Fase 4 — Mensagens (parte 1): lembretes e avisos por SMS e email
--
-- * Consentimentos do cliente por finalidade (lembretes, promoções por SMS/email,
--   inquéritos, fotografias): só de acrescentar, o estado atual é a última linha.
-- * Definições das mensagens (lembrete na véspera, hora de envio editável, canais).
-- * Fila de envio (message_outbox): a BD decide O QUE enviar e QUANDO; o servidor da
--   app (rota /api/mensagens/enviar) escreve o texto e entrega ao fornecedor. Sem
--   fornecedor configurado, as mensagens ficam registadas em "modo de teste".
-- * Tarefa automática (pg_cron, de 5 em 5 min): põe na fila os lembretes do dia
--   seguinte depois da hora definida e chama a rota de envio (pg_net).
--
-- Nunca dados de saúde nas mensagens: nem serviço, nem especialidade, nem profissional.
-- =============================================================================

create extension if not exists pg_net with schema extensions;

insert into public.permissions (code, description) values
  ('messages.manage', 'Mensagens: definições dos lembretes e registo de envios');
insert into public.role_permissions (role_id, permission_code) values
  ('admin', 'messages.manage'),
  ('manager', 'messages.manage');

create type public.consent_purpose as enum (
  'reminders',        -- lembretes e avisos das marcações e aulas (serviço; por omissão sim)
  'marketing_sms',    -- promoções e novidades por SMS
  'marketing_email',  -- promoções e novidades por email
  'surveys',          -- inquéritos de satisfação
  'photos'            -- fotografias/vídeo (ex.: redes sociais)
);
create type public.consent_source as enum ('reception', 'paper', 'portal', 'import');
create type public.message_channel as enum ('sms', 'email');
create type public.message_kind as enum ('reminder', 'class_reminder', 'waitlist_offer', 'test');
create type public.message_status as enum ('queued', 'sending', 'sent', 'failed', 'skipped', 'test');

-- -----------------------------------------------------------------------------
-- Consentimentos (só de acrescentar)
-- -----------------------------------------------------------------------------
create table public.client_consents (
  id          bigint generated always as identity primary key,
  client_id   uuid not null references public.clients (id) on delete cascade,
  purpose     public.consent_purpose not null,
  granted     boolean not null,
  source      public.consent_source not null,
  note        text check (length(note) <= 200),
  recorded_by uuid references public.staff_members (id) default rls.current_staff_id(),
  created_at  timestamptz not null default now()
);
comment on table public.client_consents is
  'Consentimentos por finalidade. Só de acrescentar: o estado atual é a linha mais recente.';
create index client_consents_client_idx on public.client_consents (client_id, purpose, created_at desc);

alter table public.client_consents enable row level security;
create policy client_consents_select on public.client_consents
  for select to authenticated using (rls.has_permission('clients.view'));
create policy client_consents_insert on public.client_consents
  for insert to authenticated
  with check (rls.has_permission('clients.manage') and source <> 'portal'
              and recorded_by is not distinct from rls.current_staff_id());
grant select, insert on public.client_consents to authenticated;

create function private.consents_append_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'os consentimentos não se alteram nem se apagam: regista um novo'
    using errcode = 'check_violation', hint = 'consent_append_only';
end;
$$;
create trigger client_consents_append_only
  before update on public.client_consents
  for each row execute function private.consents_append_only();

-- Estado atual de uma finalidade (lembretes: sim por omissão; o resto: não).
create function private.consent_granted(p_client uuid, p_purpose public.consent_purpose)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select c.granted from public.client_consents c
      where c.client_id = p_client and c.purpose = p_purpose
      order by c.created_at desc, c.id desc limit 1),
    p_purpose = 'reminders');
$$;
revoke all on function private.consent_granted(uuid, public.consent_purpose) from public, anon, authenticated;

-- Estado atual de todas as finalidades de um cliente (equipa com clients.view).
create function public.client_consent_state(p_client uuid)
returns table (purpose public.consent_purpose, granted boolean, source public.consent_source,
               updated_at timestamptz, recorded_by_name text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not rls.has_permission('clients.view') then
    raise exception 'sem permissão' using errcode = 'insufficient_privilege';
  end if;
  return query
    select p.purpose, coalesce(c.granted, p.purpose = 'reminders'), c.source, c.created_at,
           s.display_name
      from unnest(enum_range(null::public.consent_purpose)) as p (purpose)
      left join lateral (
        select x.granted, x.source, x.created_at, x.recorded_by
          from public.client_consents x
         where x.client_id = p_client and x.purpose = p.purpose
         order by x.created_at desc, x.id desc limit 1) c on true
      left join public.staff_members s on s.id = c.recorded_by
     order by p.purpose;
end;
$$;
revoke all on function public.client_consent_state(uuid) from public, anon;
grant execute on function public.client_consent_state(uuid) to authenticated;

-- Portal: o próprio cliente vê e muda as suas preferências (exceto fotografias,
-- que se tratam na clínica).
create function public.portal_message_prefs()
returns table (purpose public.consent_purpose, granted boolean, updated_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_client uuid := private.current_client_id();
begin
  if v_client is null then
    raise exception 'sem ficha de cliente' using errcode = 'insufficient_privilege', hint = 'no_client';
  end if;
  return query
    select p.purpose, private.consent_granted(v_client, p.purpose),
           (select max(x.created_at) from public.client_consents x
             where x.client_id = v_client and x.purpose = p.purpose)
      from unnest(array['reminders', 'marketing_sms', 'marketing_email', 'surveys']
                  ::public.consent_purpose[]) as p (purpose);
end;
$$;
revoke all on function public.portal_message_prefs() from public, anon;
grant execute on function public.portal_message_prefs() to authenticated;

create function public.portal_set_message_pref(p_purpose public.consent_purpose, p_granted boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_client uuid := private.current_client_id();
begin
  if v_client is null then
    raise exception 'sem ficha de cliente' using errcode = 'insufficient_privilege', hint = 'no_client';
  end if;
  if p_purpose = 'photos' or p_granted is null then
    raise exception 'finalidade inválida' using errcode = 'check_violation', hint = 'bad_purpose';
  end if;
  if private.consent_granted(v_client, p_purpose) = p_granted then
    return; -- nada muda
  end if;
  insert into public.client_consents (client_id, purpose, granted, source, recorded_by)
  values (v_client, p_purpose, p_granted, 'portal', null);
end;
$$;
revoke all on function public.portal_set_message_pref(public.consent_purpose, boolean) from public, anon;
grant execute on function public.portal_set_message_pref(public.consent_purpose, boolean) to authenticated;

-- Totais por finalidade (relatório): quantos clientes ativos aceitam cada uma.
create function public.consent_summary()
returns table (purpose public.consent_purpose, granted integer, refused integer, active_clients integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (rls.has_permission('messages.manage') or rls.has_permission('reports.view')) then
    raise exception 'sem permissão' using errcode = 'insufficient_privilege';
  end if;
  return query
    select p.purpose,
           count(*) filter (where private.consent_granted(c.id, p.purpose))::int,
           count(*) filter (where not private.consent_granted(c.id, p.purpose))::int,
           count(*)::int
      from unnest(enum_range(null::public.consent_purpose)) as p (purpose)
      cross join public.clients c
     where c.is_active
     group by p.purpose
     order by p.purpose;
end;
$$;
revoke all on function public.consent_summary() from public, anon;
grant execute on function public.consent_summary() to authenticated;

-- -----------------------------------------------------------------------------
-- Definições
-- -----------------------------------------------------------------------------
create table public.message_settings (
  id                   boolean primary key default true check (id),
  reminders_enabled    boolean not null default true,
  reminder_days_before smallint not null default 1 check (reminder_days_before between 1 and 7),
  reminder_send_time   time not null default '10:00' check (reminder_send_time between '07:00' and '21:00'),
  reminder_sms         boolean not null default true,
  reminder_email       boolean not null default true,
  reminder_pilates     boolean not null default false,
  waitlist_sms         boolean not null default true,
  waitlist_email       boolean not null default true,
  sms_sender           text not null default 'Rclinic' check (sms_sender ~ '^[A-Za-z0-9]{3,11}$'),
  updated_at           timestamptz not null default now()
);
comment on table public.message_settings is
  'Lembretes (Rodrigo, 2026-12-02): SMS + email na véspera, até às 12h; hora editável.';
insert into public.message_settings default values;

create trigger message_settings_updated_at
  before update on public.message_settings
  for each row execute function private.set_updated_at();

alter table public.message_settings enable row level security;
create policy message_settings_select on public.message_settings
  for select to authenticated using (rls.is_staff());
create policy message_settings_update on public.message_settings
  for update to authenticated
  using (rls.has_permission('messages.manage')) with check (rls.has_permission('messages.manage'));
grant select, update on public.message_settings to authenticated;

-- Configuração interna (não exposta): endereço da rota de envio da app.
create table private.app_config (
  key   text primary key,
  value text not null
);
alter table private.app_config enable row level security;
insert into private.app_config (key, value) values
  ('messages_dispatch_url', 'https://agenda.rclinicvagos.pt/api/mensagens/enviar');

-- -----------------------------------------------------------------------------
-- Fila de envio
-- -----------------------------------------------------------------------------
create table public.message_outbox (
  id                uuid primary key default gen_random_uuid(),
  client_id         uuid references public.clients (id) on delete cascade,
  channel           public.message_channel not null,
  kind              public.message_kind not null,
  appointment_id    uuid references public.appointments (id) on delete cascade,
  enrollment_id     uuid references public.class_enrollments (id) on delete cascade,
  waitlist_entry_id uuid references public.waitlist_entries (id) on delete cascade,
  ref_at            timestamptz,  -- oferta da lista de espera (pode haver várias por entrada)
  scheduled_for     timestamptz not null default now(),
  status            public.message_status not null default 'queued',
  attempts          smallint not null default 0,
  to_address        text check (length(to_address) <= 200),
  subject           text check (length(subject) <= 200),
  body              text check (length(body) <= 4000),
  provider          text check (length(provider) <= 40),
  provider_ref      text check (length(provider_ref) <= 200),
  error             text check (length(error) <= 300),
  created_by        uuid references public.staff_members (id) default rls.current_staff_id(),
  sent_at           timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  check (kind = 'test' or client_id is not null),
  check (kind <> 'test' or to_address is not null)
);
comment on table public.message_outbox is
  'Mensagens a enviar e enviadas (SMS/email). Texto sem dados de saúde. Escrita só por funções.';
create unique index message_outbox_one_appt
  on public.message_outbox (kind, channel, appointment_id) where appointment_id is not null;
create unique index message_outbox_one_enrollment
  on public.message_outbox (kind, channel, enrollment_id) where enrollment_id is not null;
create unique index message_outbox_one_offer
  on public.message_outbox (channel, waitlist_entry_id, ref_at) where waitlist_entry_id is not null;
create index message_outbox_due on public.message_outbox (scheduled_for) where status = 'queued';
create index message_outbox_created on public.message_outbox (created_at desc);
create index message_outbox_client on public.message_outbox (client_id, created_at desc);

create trigger message_outbox_updated_at
  before update on public.message_outbox
  for each row execute function private.set_updated_at();

alter table public.message_outbox enable row level security;
create policy message_outbox_select on public.message_outbox
  for select to authenticated using (rls.has_permission('messages.manage'));
grant select on public.message_outbox to authenticated;

-- Telemóvel que recebe SMS: em Portugal só os 9x; outros países aceitam-se.
create function private.sms_capable(p_phone text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_phone is not null
     and (p_phone like '+3519%' or p_phone not like '+351%');
$$;
revoke all on function private.sms_capable(text) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Lembretes: depois da hora definida, põe na fila as marcações (e, se ligado, as
-- aulas de Pilates) do dia "N dias depois". Corre várias vezes por dia: o que já
-- estiver na fila não se repete; marcações feitas mais tarde também recebem.
-- -----------------------------------------------------------------------------
create function private.enqueue_reminders(p_now timestamptz default now())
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
   cross join lateral (values ('sms'::public.message_channel), ('email'::public.message_channel)) ch (channel)
   where a.starts_at >= v_from and a.starts_at < v_to
     and a.status in ('pending', 'confirmed')
     and c.is_active
     and private.consent_granted(c.id, 'reminders')
     and ((ch.channel = 'sms' and s.reminder_sms and private.sms_capable(c.phone_e164))
       or (ch.channel = 'email' and s.reminder_email and c.email is not null))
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
     cross join lateral (values ('sms'::public.message_channel), ('email'::public.message_channel)) ch (channel)
     where ss.starts_at >= v_from and ss.starts_at < v_to
       and ss.status = 'scheduled'
       and e.status = 'booked'
       and c.is_active
       and private.consent_granted(c.id, 'reminders')
       and ((ch.channel = 'sms' and s.reminder_sms and private.sms_capable(c.phone_e164))
         or (ch.channel = 'email' and s.reminder_email and c.email is not null))
    on conflict do nothing;
    get diagnostics v_k = row_count;
    v_n := v_n + v_k;
  end if;
  return v_n;
end;
$$;
revoke all on function private.enqueue_reminders(timestamptz) from public, anon, authenticated;

-- Vaga na lista de espera do Pilates → aviso logo (SMS + email, conforme definições).
create function private.waitlist_offer_message()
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
   cross join lateral (values ('sms'::public.message_channel), ('email'::public.message_channel)) ch (channel)
   where c.id = new.client_id and c.is_active
     and ((ch.channel = 'sms' and s.waitlist_sms and private.sms_capable(c.phone_e164))
       or (ch.channel = 'email' and s.waitlist_email and c.email is not null))
  on conflict do nothing;
  return new;
end;
$$;
revoke all on function private.waitlist_offer_message() from public, anon, authenticated;
create trigger waitlist_entries_offer_message
  after update of status on public.waitlist_entries
  for each row execute function private.waitlist_offer_message();

-- -----------------------------------------------------------------------------
-- Envio (só o servidor da app, com a chave secreta)
-- -----------------------------------------------------------------------------

-- Reserva até p_limit mensagens prontas e devolve o que é preciso para escrever o
-- texto (primeiro nome, hora, prazo da oferta). Marcações canceladas ou já passadas
-- ficam "skipped". SMS só entre as 08:00 e as 21:00 (hora de Lisboa).
create function public.messages_claim(p_limit integer default 50, p_now timestamptz default now())
returns table (
  id uuid, channel public.message_channel, kind public.message_kind,
  to_phone text, to_email text, first_name text, starts_at timestamptz,
  offer_expires_at timestamptz, days_before smallint, sms_sender text,
  test_to text, test_body text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hour integer := extract(hour from p_now at time zone 'Europe/Lisbon');
  v_sms_ok boolean := v_hour >= 8 and v_hour < 21;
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
     set status = 'skipped', error = 'A inscrição foi cancelada ou a aula já passou.'
    from public.class_enrollments e join public.class_sessions ss on ss.id = e.session_id
   where o.status = 'queued' and o.enrollment_id = e.id
     and (e.status <> 'booked' or ss.status <> 'scheduled' or ss.starts_at <= p_now);
  update public.message_outbox o
     set status = 'skipped', error = 'A oferta da vaga já terminou.'
    from public.waitlist_entries w
   where o.status = 'queued' and o.waitlist_entry_id = w.id
     and (w.status <> 'offered' or w.offer_expires_at <= p_now);

  return query
  with picked as (
    select o.id from public.message_outbox o
     where o.status = 'queued' and o.scheduled_for <= p_now
       and (o.channel = 'email' or v_sms_ok or o.kind = 'test')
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
         split_part(btrim(c.full_name), ' ', 1),
         coalesce(a.starts_at, ss.starts_at, ws.starts_at),
         w.offer_expires_at,
         (select ms.reminder_days_before from public.message_settings ms),
         (select ms.sms_sender from public.message_settings ms),
         u.to_address, u.body
    from upd u
    left join public.clients c on c.id = u.client_id
    left join public.appointments a on a.id = u.appointment_id
    left join public.class_enrollments e on e.id = u.enrollment_id
    left join public.class_sessions ss on ss.id = e.session_id
    left join public.waitlist_entries w on w.id = u.waitlist_entry_id
    left join public.class_sessions ws on ws.id = w.session_id;
end;
$$;
revoke all on function public.messages_claim(integer, timestamptz) from public, anon, authenticated;
grant execute on function public.messages_claim(integer, timestamptz) to service_role;

-- Resultado do envio. Falhas voltam a tentar (até 3 vezes, de 15 em 15 min).
create function public.messages_mark(
  p_id uuid, p_status public.message_status, p_to text, p_subject text, p_body text,
  p_provider text, p_provider_ref text, p_error text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_status not in ('sent', 'failed', 'test', 'skipped') then
    raise exception 'estado inválido' using errcode = 'check_violation';
  end if;
  update public.message_outbox o
     set status = case when p_status = 'failed' and o.attempts < 3 then 'queued' else p_status end,
         scheduled_for = case when p_status = 'failed' then now() + interval '15 minutes'
                              else o.scheduled_for end,
         to_address = coalesce(left(p_to, 200), o.to_address),
         subject = left(p_subject, 200),
         body = left(p_body, 4000),
         provider = left(p_provider, 40),
         provider_ref = left(p_provider_ref, 200),
         error = left(p_error, 300),
         sent_at = case when p_status in ('sent', 'test') then now() else o.sent_at end
   where o.id = p_id and o.status = 'sending';
end;
$$;
revoke all on function public.messages_mark(uuid, public.message_status, text, text, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.messages_mark(uuid, public.message_status, text, text, text, text, text, text)
  to service_role;

-- Mensagem de teste (Definições → Mensagens): para confirmar que o fornecedor funciona.
create function public.messages_send_test(p_channel public.message_channel, p_to text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not rls.has_permission('messages.manage') then
    raise exception 'sem permissão' using errcode = 'insufficient_privilege';
  end if;
  if (p_channel = 'sms' and (p_to is null or p_to !~ '^\+[1-9][0-9]{7,14}$'))
     or (p_channel = 'email' and (p_to is null or p_to !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$')) then
    raise exception 'contacto inválido' using errcode = 'check_violation', hint = 'bad_contact';
  end if;
  insert into public.message_outbox (channel, kind, to_address)
  values (p_channel, 'test', p_to)
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.messages_send_test(public.message_channel, text) from public, anon;
grant execute on function public.messages_send_test(public.message_channel, text) to authenticated;

-- "Preparar agora" (Definições → Mensagens): corre já o que a tarefa automática faz.
create function public.messages_enqueue_now()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not rls.has_permission('messages.manage') then
    raise exception 'sem permissão' using errcode = 'insufficient_privilege';
  end if;
  return private.enqueue_reminders(now());
end;
$$;
revoke all on function public.messages_enqueue_now() from public, anon;
grant execute on function public.messages_enqueue_now() to authenticated;

-- Registo de envios (Definições → Mensagens) com o nome do cliente.
create function public.message_log(p_limit integer default 100, p_client uuid default null)
returns table (id uuid, created_at timestamptz, sent_at timestamptz, channel public.message_channel,
               kind public.message_kind, status public.message_status, client_id uuid,
               client_name text, to_address text, subject text, body text, error text,
               provider text, scheduled_for timestamptz)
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
           case when rls.has_permission('clients.contacts') or o.kind = 'test' then o.to_address end,
           o.subject, o.body, o.error, o.provider, o.scheduled_for
      from public.message_outbox o
      left join public.clients c on c.id = o.client_id
     where p_client is null or o.client_id = p_client
     order by o.created_at desc
     limit greatest(1, least(p_limit, 500));
end;
$$;
revoke all on function public.message_log(integer, uuid) from public, anon;
grant execute on function public.message_log(integer, uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- Tarefa automática: de 5 em 5 minutos, prepara os lembretes e chama a rota de envio.
-- A rota só envia o que a BD já pôs na fila, por isso não precisa de segredo.
-- -----------------------------------------------------------------------------
create function private.messages_tick()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text := (select value from private.app_config where key = 'messages_dispatch_url');
begin
  perform private.enqueue_reminders(now());
  if v_url is not null and exists (
       select 1 from public.message_outbox where status = 'queued' and scheduled_for <= now()) then
    perform net.http_post(url := v_url, body := '{}'::jsonb,
                          headers := '{"Content-Type": "application/json"}'::jsonb,
                          timeout_milliseconds := 10000);
  end if;
end;
$$;
revoke all on function private.messages_tick() from public, anon, authenticated;

select cron.schedule('mensagens', '*/5 * * * *', 'select private.messages_tick()');

select audit.track('public.message_settings');
select audit.track('public.client_consents');
