-- =============================================================================
-- Chamar de volta quem deixou de vir (melhoria n.º 7)
-- =============================================================================
-- Um email automático «Há algum tempo que não nos visita», com a opção mais cautelosa
-- (dúvidas 24, 25 e 30):
-- * só por email e só a quem autorizou «Promoções e novidades por email» (marketing_email),
--   com «deixar de receber» em cada email;
-- * escolhe-se só pela última vinda (consulta "Chegou"/"Concluída" ou aula com presença) e por
--   não ter nada marcado: **nunca** pela alta nem por nada da ficha clínica;
-- * nunca a quem teve consultas de especialidades reservadas (Psicologia);
-- * texto só com factos (sem serviço, profissional, promessas de resultados ou preços);
-- * no máximo um convite por cliente a cada 12 meses; desligado por omissão.
-- Só sai perto da data (até 30 dias depois de fazer N meses): ligar o envio não escreve de
-- uma vez a todos os clientes antigos (para esses há as Campanhas, à mão).

alter table public.message_settings
  add column winback_enabled boolean not null default false,
  add column winback_months  smallint not null default 6 check (winback_months between 2 and 24);
comment on column public.message_settings.winback_enabled is
  'Convite automático para voltar (só email, só com autorização de promoções por email).';
comment on column public.message_settings.winback_months is
  'Meses sem vir (e sem nada marcado) até ao convite para voltar.';

-- Quem recebe hoje: um registo por cliente.
create function private.winback_candidates(p_now timestamptz default now())
returns table (client_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  with s as (select winback_months as m from public.message_settings),
  lv as (
    select c.id, private.last_visit(c.id) as last_at
      from public.clients c
     where c.is_active and c.merged_into is null and c.email is not null
       and private.consent_granted(c.id, 'marketing_email')
  )
  select lv.id
    from lv, s
   where lv.last_at is not null
     and lv.last_at <= p_now - make_interval(months => s.m)
     and lv.last_at > p_now - make_interval(months => s.m) - interval '30 days'
     -- Nada marcado: consultas por vir, aulas inscritas ou lugar fixo no Pilates.
     and not exists (select 1 from public.appointments a
                      where a.client_id = lv.id and a.starts_at > p_now
                        and a.status in ('pending', 'confirmed'))
     and not exists (select 1 from public.class_enrollments e
                       join public.class_sessions ss on ss.id = e.session_id
                      where e.client_id = lv.id and ss.starts_at > p_now and e.status = 'booked')
     and not exists (select 1 from public.class_memberships cm
                      where cm.client_id = lv.id
                        and (cm.ends_on is null or cm.ends_on >= (p_now at time zone 'Europe/Lisbon')::date))
     -- Nunca a quem teve consultas de especialidades reservadas (Psicologia).
     and not exists (select 1 from public.appointments a
                       join public.services sv on sv.id = a.service_id
                       join public.disciplines d on d.id = sv.discipline_id
                      where a.client_id = lv.id and d.clinical_restricted
                        and a.status in ('arrived', 'completed', 'no_show'))
     -- No máximo um convite por ano.
     and not exists (select 1 from public.message_outbox o
                      where o.client_id = lv.id and o.kind = 'winback'
                        and o.created_at > p_now - interval '12 months');
$$;
revoke all on function private.winback_candidates(timestamptz) from public, anon, authenticated;

create function private.enqueue_winback(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (p_now at time zone 'Europe/Lisbon')::date;
  v_n     integer;
begin
  if not coalesce((select winback_enabled from public.message_settings), false) then
    return 0;
  end if;
  insert into public.message_outbox (client_id, channel, kind, unsub_code, scheduled_for, created_by)
  select w.client_id, 'email', 'winback', encode(extensions.gen_random_bytes(8), 'hex'),
         greatest(p_now, (v_today::timestamp + time '10:00') at time zone 'Europe/Lisbon'), null
    from private.winback_candidates(p_now) w;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;
revoke all on function private.enqueue_winback(timestamptz) from public, anon, authenticated;

-- Retirou a autorização, marcou entretanto ou o envio foi desligado: não se envia.
create function private.winback_outbox_skip(p_now timestamptz default now())
returns void
language sql
security definer
set search_path = ''
as $$
  update public.message_outbox o
     set status = 'skipped',
         error = 'O cliente deixou de autorizar promoções, já tem marcação ou o envio foi desligado.'
   where o.status = 'queued' and o.kind = 'winback'
     and (not private.consent_granted(o.client_id, 'marketing_email')
          or not (select ms.winback_enabled from public.message_settings ms)
          or exists (select 1 from public.appointments a
                      where a.client_id = o.client_id and a.starts_at > p_now
                        and a.status in ('pending', 'confirmed')));
$$;
revoke all on function private.winback_outbox_skip(timestamptz) from public, anon, authenticated;

create or replace function private.messages_tick()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text := (select value from private.app_config where key = 'messages_dispatch_url');
begin
  perform private.enqueue_reminders(now());
  perform private.enqueue_surveys(now());
  perform private.survey_outbox_skip(now());
  perform private.enqueue_winback(now());
  perform private.winback_outbox_skip(now());
  if v_url is not null and exists (
       select 1 from public.message_outbox where status = 'queued' and scheduled_for <= now()) then
    perform net.http_post(url := v_url, body := '{}'::jsonb,
                          headers := private.cron_headers(),
                          timeout_milliseconds := 10000);
  end if;
end;
$$;
revoke all on function private.messages_tick() from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Para as Definições: quantos sairiam hoje e quantos voltaram depois do convite (só números).
-- -----------------------------------------------------------------------------
create function public.winback_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not rls.has_permission('messages.manage') then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  return (
    with sent as (
      select o.client_id, o.created_at
        from public.message_outbox o
       where o.kind = 'winback' and o.status in ('sent', 'test')
         and o.created_at > now() - interval '12 months'
    )
    select jsonb_build_object(
      'today', (select count(*) from private.winback_candidates(now())),
      'sent', (select count(*) from sent),
      'returned', (select count(*) from sent s
                    where exists (select 1 from public.appointments a
                                   where a.client_id = s.client_id and a.created_at > s.created_at
                                     and a.status not in ('cancelled_on_time', 'cancelled_late'))
                       or exists (select 1 from public.class_enrollments e
                                   where e.client_id = s.client_id and e.created_at > s.created_at
                                     and e.status in ('booked', 'attended')))));
end;
$$;
revoke all on function public.winback_stats() from public, anon;
grant execute on function public.winback_stats() to authenticated;

-- -----------------------------------------------------------------------------
-- «Deixar de receber» também nos convites (finalidade marketing_email).
-- -----------------------------------------------------------------------------
create or replace function public.messages_unsubscribe_info(p_code text)
returns table (purpose public.consent_purpose, still_subscribed boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select p.purpose, private.consent_granted(o.client_id, p.purpose)
    from public.message_outbox o
   cross join lateral (select case when o.kind = 'survey' then 'surveys'
                                   when o.channel = 'sms' then 'marketing_sms'
                                   else 'marketing_email' end::public.consent_purpose as purpose) p
   where p_code ~ '^[0-9a-f]{16}$' and o.unsub_code = p_code
     and o.kind in ('campaign', 'survey', 'winback');
$$;

create or replace function public.messages_unsubscribe(p_code text)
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
         case when o.kind = 'survey' then 'surveys'
              when o.channel = 'sms' then 'marketing_sms'
              else 'marketing_email' end::public.consent_purpose
    into v_client, v_purpose
    from public.message_outbox o
   where o.unsub_code = p_code and o.kind in ('campaign', 'survey', 'winback');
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
