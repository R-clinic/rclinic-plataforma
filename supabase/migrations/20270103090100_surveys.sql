-- =============================================================================
-- Inquérito de satisfação (melhoria n.º 5, 2026-12-21)
--
-- * Só por email, só a quem autorizou «Inquéritos de satisfação» (consentimento
--   `surveys`, não por omissão) e só com o interruptor ligado (desligado por omissão).
-- * Quando (decisão do Rodrigo, 2026-12-21): no dia a seguir à **1.ª consulta** do cliente
--   («Chegou»/«Concluída») e quando o cliente está **mais de 3 semanas sem vir e sem nada
--   marcado** (`survey_idle_days`, 21 por omissão; vazio = desligado). Cada consulta dá no
--   máximo um inquérito. Sai às 10:00 (Lisboa) ou logo a seguir.
-- * Nunca depois de consultas de especialidades reservadas (Psicologia).
-- * A mensagem não diz qual foi a consulta. O link (/inquerito/<código>) mostra as
--   perguntas ativas (`survey_questions`, Definições → Inquérito de satisfação, `messages.manage`):
--   a principal «de 0 a 10, recomendaria?» fica sempre; as outras são estrelas 1–5, sim/não
--   ou texto, editáveis e desligáveis (nunca se apagam). Cada resposta guarda uma cópia das
--   perguntas. Caduca ao fim de 30 dias; responde-se uma vez.
-- * Resultados só para quem vê relatórios (`reports.view`): números e comentários, sem
--   nomes de clientes. **Por profissional** só com `surveys.staff` (só o administrador,
--   decisão do Rodrigo 2026-12-21): médias de cada profissional e o profissional de cada
--   comentário, sempre (pedido do Rodrigo; com menos de 5 respostas a app avisa) (dúvida 33).
-- =============================================================================

alter table public.message_settings
  add column survey_enabled     boolean not null default false,
  add column survey_after_first boolean not null default true,
  add column survey_idle_days   smallint default 21 check (survey_idle_days between 7 and 180);
comment on column public.message_settings.survey_after_first is
  'Inquérito no dia a seguir à 1.ª consulta do cliente.';
comment on column public.message_settings.survey_idle_days is
  'Inquérito quando o cliente está N dias sem vir e sem nada marcado (null = desligado).';

insert into public.permissions (code, description) values
  ('surveys.staff', 'Relatórios: inquérito de satisfação por profissional');
insert into public.role_permissions (role_id, permission_code) values ('admin', 'surveys.staff');

-- Perguntas (editáveis). `is_core` = a pergunta de 0 a 10, sempre ativa.
create table public.survey_questions (
  id         uuid primary key default gen_random_uuid(),
  kind       text not null check (kind in ('nps', 'stars', 'yesno', 'text')),
  label      text not null check (length(btrim(label)) between 3 and 200),
  sort       smallint not null default 0,
  is_active  boolean not null default true,
  is_core    boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (not is_core or (kind = 'nps' and is_active))
);
comment on table public.survey_questions is
  'Perguntas do inquérito de satisfação (não se apagam: desligam-se).';
create unique index survey_questions_one_core on public.survey_questions (is_core) where is_core;
alter table public.survey_questions enable row level security;
create policy survey_questions_select on public.survey_questions
  for select to authenticated using (rls.is_staff());
create policy survey_questions_insert on public.survey_questions
  for insert to authenticated with check (rls.has_permission('messages.manage') and not is_core);
create policy survey_questions_update on public.survey_questions
  for update to authenticated using (rls.has_permission('messages.manage'))
  with check (rls.has_permission('messages.manage'));
grant select, insert (kind, label, sort, is_active), update (kind, label, sort, is_active)
  on public.survey_questions to authenticated;
select audit.track('public.survey_questions');

-- A pergunta principal não muda de tipo; nenhuma muda de tipo depois de ter respostas.
create function private.survey_questions_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.kind <> old.kind and (old.is_core or exists (
       select 1 from public.survey_responses s
        where s.answers @> jsonb_build_array(jsonb_build_object('q', old.id)))) then
    raise exception 'O tipo desta pergunta já não pode mudar.'
      using errcode = '23514', hint = 'survey_question_kind';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

insert into public.survey_questions (kind, label, sort, is_core) values
  ('nps',   'De 0 a 10, qual a probabilidade de recomendar a Rclinic a um amigo ou familiar?', 0, true),
  ('stars', 'Foi bem tratado(a) pelo profissional, com atenção e empatia?', 10, false),
  ('stars', 'O profissional explicou bem o tratamento e o que fazer em casa?', 20, false),
  -- «Sente-se melhor?» seria um dado de saúde ligado ao cliente: pergunta-se pela expectativa (dúvida 33).
  ('stars', 'O tratamento correspondeu às suas expectativas?', 30, false),
  ('stars', 'Foi atendido(a) à hora marcada?', 40, false),
  ('stars', 'Receção e marcação (simpatia e facilidade em marcar)', 50, false),
  ('stars', 'Instalações e limpeza', 60, false),
  ('yesno', 'Voltaria a marcar connosco?', 70, false),
  ('text',  'Quer deixar algum comentário ou sugestão?', 80, false);

create table public.survey_responses (
  id             uuid primary key default gen_random_uuid(),
  client_id      uuid not null references public.clients (id) on delete cascade,
  appointment_id uuid not null unique references public.appointments (id) on delete cascade,
  discipline_id  text references public.disciplines (id),
  staff_id       uuid references public.staff_members (id),
  score          smallint check (score between 0 and 10),
  -- Cópia das perguntas respondidas: [{q, kind, label, value}] (value null = sem resposta).
  answers        jsonb check (answers is null or jsonb_typeof(answers) = 'array'),
  answered_at    timestamptz,
  created_at     timestamptz not null default now(),
  check ((score is null) = (answered_at is null))
);
comment on table public.survey_responses is
  'Inquéritos de satisfação enviados e respostas (cópia das perguntas). Escrita só por funções.';
create index survey_responses_client on public.survey_responses (client_id, created_at desc);
create index survey_responses_answered on public.survey_responses (answered_at) where answered_at is not null;

alter table public.survey_responses enable row level security;
-- Cada linha diz o profissional: lê-se só com `surveys.staff` (os relatórios usam survey_results).
create policy survey_responses_select on public.survey_responses
  for select to authenticated using (rls.has_permission('surveys.staff'));
grant select on public.survey_responses to authenticated;
select audit.track('public.survey_responses');

create trigger survey_questions_guard before update on public.survey_questions
  for each row execute function private.survey_questions_guard();

-- O profissional da resposta é sempre o da consulta.
create function private.survey_responses_staff()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  select a.staff_id into new.staff_id from public.appointments a where a.id = new.appointment_id;
  return new;
end;
$$;
create trigger survey_responses_staff before insert on public.survey_responses
  for each row execute function private.survey_responses_staff();

alter table public.message_outbox
  add column survey_id uuid references public.survey_responses (id) on delete cascade;
create unique index message_outbox_one_survey
  on public.message_outbox (survey_id) where survey_id is not null;

-- -----------------------------------------------------------------------------
-- Preparar os inquéritos (chamado pela tarefa das mensagens, de 5 em 5 min).
-- -----------------------------------------------------------------------------
create function private.enqueue_surveys(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_set   public.message_settings%rowtype;
  v_today date := (p_now at time zone 'Europe/Lisbon')::date;
  v_n     integer := 0;
  r       record;
  v_id    uuid;
begin
  select * into v_set from public.message_settings;
  if not coalesce(v_set.survey_enabled, false) then
    return 0;
  end if;
  for r in
    with last_visit as (
      -- A última consulta feita de cada cliente (só consultas, não aulas).
      select distinct on (a.client_id) a.id, a.client_id, a.starts_at, sv.discipline_id,
             d.clinical_restricted,
             (select count(*) from public.appointments a2
               where a2.client_id = a.client_id and a2.status in ('arrived', 'completed')) as visits
        from public.appointments a
        join public.services sv on sv.id = a.service_id
        join public.disciplines d on d.id = sv.discipline_id
       where a.status in ('arrived', 'completed')
         and a.starts_at < (v_today::timestamp at time zone 'Europe/Lisbon')
         and a.starts_at > p_now - interval '120 days'
       order by a.client_id, a.starts_at desc
    )
    select lv.id, lv.client_id, lv.discipline_id
      from last_visit lv
      join public.clients c on c.id = lv.client_id
     where not lv.clinical_restricted
       and c.is_active and c.merged_into is null
       and c.email is not null
       and private.consent_granted(c.id, 'surveys')
       and not exists (select 1 from public.survey_responses s where s.appointment_id = lv.id)
       and (
         -- 1.ª consulta, ontem ou nos últimos dias (a tarefa pode ter falhado um dia).
         (v_set.survey_after_first and lv.visits = 1
          and (lv.starts_at at time zone 'Europe/Lisbon')::date >= v_today - 7)
         or
         -- Há mais de N dias sem vir e sem nada marcado (nem consultas nem aulas).
         (v_set.survey_idle_days is not null
          and lv.starts_at <= p_now - make_interval(days => v_set.survey_idle_days)
          -- Só perto da data (até 2 semanas depois): ligar o envio não escreve a clientes antigos.
          and lv.starts_at > p_now - make_interval(days => v_set.survey_idle_days + 14)
          and not exists (
            select 1 from public.appointments a3
             where a3.client_id = lv.client_id and a3.starts_at > lv.starts_at
               and a3.status not in ('cancelled_on_time', 'cancelled_late'))
          and not exists (
            select 1 from public.class_enrollments e
              join public.class_sessions ss on ss.id = e.session_id
             where e.client_id = lv.client_id and ss.starts_at > lv.starts_at
               and e.status in ('booked', 'attended')))
       )
  loop
    insert into public.survey_responses (client_id, appointment_id, discipline_id)
    values (r.client_id, r.id, r.discipline_id)
    returning id into v_id;
    insert into public.message_outbox (client_id, channel, kind, survey_id, reply_code, unsub_code,
                                       scheduled_for, created_by)
    values (r.client_id, 'email', 'survey', v_id,
            encode(extensions.gen_random_bytes(8), 'hex'),
            encode(extensions.gen_random_bytes(8), 'hex'),
            greatest(p_now, (v_today::timestamp + time '10:00') at time zone 'Europe/Lisbon'),
            null);
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;
revoke all on function private.enqueue_surveys(timestamptz) from public, anon, authenticated;

-- Retirou a autorização entretanto ou desligou-se: não se envia.
create function private.survey_outbox_skip(p_now timestamptz default now())
returns void
language sql
security definer
set search_path = ''
as $$
  update public.message_outbox o
     set status = 'skipped', error = 'O cliente deixou de autorizar inquéritos ou o envio foi desligado.'
   where o.status = 'queued' and o.kind = 'survey'
     and (not private.consent_granted(o.client_id, 'surveys')
          or not (select ms.survey_enabled from public.message_settings ms));
$$;
revoke all on function private.survey_outbox_skip(timestamptz) from public, anon, authenticated;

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
-- Página do link (sem sessão). state: open | answered | expired | invalid
-- -----------------------------------------------------------------------------
create function public.survey_info(p_code text)
returns table (state text, score smallint, questions jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select case
           when s.answered_at is not null then 'answered'
           when o.sent_at is null or o.sent_at < now() - interval '30 days' then 'expired'
           else 'open'
         end,
         s.score,
         case when s.answered_at is null then
           (select coalesce(jsonb_agg(jsonb_build_object(
                     'id', q.id, 'kind', q.kind, 'label', q.label, 'core', q.is_core)
                   order by q.is_core desc, q.sort, q.created_at), '[]')
              from public.survey_questions q where q.is_active)
         end
    from public.message_outbox o
    join public.survey_responses s on s.id = o.survey_id
   where p_code ~ '^[0-9a-f]{16}$' and o.reply_code = p_code and o.kind = 'survey';
$$;
comment on function public.survey_info(text) is
  'Link do inquérito: estado (open/answered/expired) e perguntas ativas. Nada sobre a consulta nem o cliente.';
revoke all on function public.survey_info(text) from public;
grant execute on function public.survey_info(text) to anon, authenticated;

-- p_answers = {"<id da pergunta>": valor}. A principal (0–10) é obrigatória; as outras não.
-- Valores fora do tipo são recusados; perguntas desconhecidas ou desligadas são ignoradas.
create function public.survey_answer(p_code text, p_answers jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_state text;
  v_id    uuid;
  v_score smallint;
  v_list  jsonb := '[]';
  q       record;
  v       jsonb;
begin
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' then
    return 'invalid';
  end if;
  select i.state into v_state from public.survey_info(p_code) i;
  if v_state is null then
    return 'invalid';
  elsif v_state <> 'open' then
    return v_state;
  end if;
  for q in select * from public.survey_questions where is_active
            order by is_core desc, sort, created_at loop
    v := p_answers -> q.id::text;
    if v is not null and v <> 'null'::jsonb then
      if q.kind in ('nps', 'stars') then
        if jsonb_typeof(v) <> 'number' or (v #>> '{}')::numeric <> trunc((v #>> '{}')::numeric)
           or (v #>> '{}')::int not between (case q.kind when 'nps' then 0 else 1 end)
                                         and (case q.kind when 'nps' then 10 else 5 end) then
          return 'invalid';
        end if;
      elsif q.kind = 'yesno' then
        if jsonb_typeof(v) <> 'boolean' then return 'invalid'; end if;
      else
        if jsonb_typeof(v) <> 'string' then return 'invalid'; end if;
        v := to_jsonb(nullif(left(btrim(v #>> '{}'), 1000), ''));
      end if;
    else
      v := 'null'::jsonb;
    end if;
    if q.is_core then
      if v = 'null'::jsonb then return 'invalid'; end if;
      v_score := (v #>> '{}')::smallint;
    end if;
    v_list := v_list || jsonb_build_array(jsonb_build_object(
      'q', q.id, 'kind', q.kind, 'label', q.label, 'value', v));
  end loop;
  if v_score is null then
    return 'invalid';
  end if;
  select o.survey_id into v_id from public.message_outbox o
   where o.reply_code = p_code and o.kind = 'survey';
  update public.survey_responses
     set score = v_score, answers = v_list, answered_at = now()
   where id = v_id and answered_at is null;
  return 'answered';
end;
$$;
comment on function public.survey_answer(text, jsonb) is
  'Responder ao inquérito pelo link (uma vez); guarda uma cópia das perguntas.';
revoke all on function public.survey_answer(text, jsonb) from public;
grant execute on function public.survey_answer(text, jsonb) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Resultados (relatórios): números e comentários, sem nomes de clientes.
-- `by_staff` e o profissional de cada comentário só com `surveys.staff` (administrador).
-- `min_staff` (5): abaixo disto a app avisa que são poucas respostas.
-- -----------------------------------------------------------------------------
create function private.survey_question_stats(p_ids uuid[])
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'q', x.q, 'kind', x.kind, 'label', coalesce(sq.label, x.label), 'n', x.n, 'avg', x.avg)
         order by coalesce(sq.sort, 999), x.label), '[]')
    from (select (e ->> 'q')::uuid as q, e ->> 'kind' as kind, max(e ->> 'label') as label,
                 count(*) as n,
                 -- sim/não: % de «sim»; 0–10 e estrelas: média.
                 case when e ->> 'kind' = 'yesno'
                      then round(100.0 * avg(case e ->> 'value' when 'true' then 1 when 'false' then 0 end))
                      else round(avg(case when e ->> 'kind' <> 'yesno' then (e ->> 'value')::numeric end), 1)
                 end as avg
            from public.survey_responses s
           cross join lateral jsonb_array_elements(s.answers) e
           where s.id = any (p_ids) and e ->> 'kind' <> 'text' and e -> 'value' <> 'null'::jsonb
           group by 1, 2) x
    left join public.survey_questions sq on sq.id = x.q;
$$;

create function public.survey_results(p_from date, p_to date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_from timestamptz := p_from::timestamp at time zone 'Europe/Lisbon';
  v_to   timestamptz := (p_to + 1)::timestamp at time zone 'Europe/Lisbon';
  v_min  constant int := 5;
  v_ids  uuid[];
  v_staff jsonb;
begin
  if not rls.has_permission('reports.view') then
    raise exception 'Sem permissão para ver os relatórios.' using errcode = '42501';
  end if;
  select coalesce(array_agg(s.id), '{}') into v_ids from public.survey_responses s
   where s.answered_at >= v_from and s.answered_at < v_to;

  if rls.has_permission('surveys.staff') then
    select coalesce(jsonb_agg(jsonb_build_object(
             'staff', m.display_name, 'n', x.n,
             'avg', x.avg,
             'questions', private.survey_question_stats(x.ids))
           order by m.agenda_sort, m.display_name), '[]')
      into v_staff
      from (select s.staff_id, count(*) as n, round(avg(s.score), 1) as avg, array_agg(s.id) as ids
              from public.survey_responses s
             where s.id = any (v_ids) and s.staff_id is not null
             group by s.staff_id) x
      join public.staff_members m on m.id = x.staff_id;
  end if;

  return jsonb_build_object(
    'sent', (select count(*) from public.survey_responses s
              join public.message_outbox o on o.survey_id = s.id
             where o.status in ('sent', 'test') and o.sent_at >= v_from and o.sent_at < v_to),
    'scores', (select coalesce(jsonb_agg(jsonb_build_object('score', x.score, 'n', x.n) order by x.score), '[]')
                 from (select s.score, count(*) as n from public.survey_responses s
                        where s.id = any (v_ids) group by s.score) x),
    'questions', private.survey_question_stats(v_ids),
    'by_discipline', (select coalesce(jsonb_agg(jsonb_build_object(
                                 'discipline', coalesce(d.name, '—'), 'n', x.n, 'avg', x.avg) order by d.name), '[]')
                        from (select s.discipline_id, count(*) as n, round(avg(s.score), 1) as avg
                                from public.survey_responses s
                               where s.id = any (v_ids)
                               group by s.discipline_id) x
                        left join public.disciplines d on d.id = x.discipline_id),
    'min_staff', v_min,
    'by_staff', v_staff,
    'comments', (select coalesce(jsonb_agg(jsonb_build_object(
                            'at', y.answered_at, 'score', y.score, 'question', y.label, 'comment', y.comment,
                            'staff', case when v_staff is not null then y.staff end)
                          order by y.answered_at desc), '[]')
                   from (select s.answered_at, s.score, e ->> 'label' as label, e ->> 'value' as comment,
                                m.display_name as staff
                           from public.survey_responses s
                           left join public.staff_members m on m.id = s.staff_id
                          cross join lateral jsonb_array_elements(s.answers) e
                          where s.id = any (v_ids) and e ->> 'kind' = 'text'
                            and e -> 'value' <> 'null'::jsonb
                          order by s.answered_at desc limit 200) y));
end;
$$;
comment on function public.survey_results(date, date) is
  'Inquéritos de um período: enviados, notas, perguntas, por especialidade, por profissional e profissional de cada comentário (só surveys.staff) e comentários (sem nomes de clientes).';
revoke all on function public.survey_results(date, date) from public, anon;
grant execute on function public.survey_results(date, date) to authenticated;

-- -----------------------------------------------------------------------------
-- «Deixar de receber» também nos inquéritos (finalidade `surveys`).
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
   where p_code ~ '^[0-9a-f]{16}$' and o.unsub_code = p_code and o.kind in ('campaign', 'survey');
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
   where o.unsub_code = p_code and o.kind in ('campaign', 'survey');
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

-- -----------------------------------------------------------------------------
-- Fichas juntas: os inquéritos passam para a ficha que fica.
-- -----------------------------------------------------------------------------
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
    'public.survey_responses',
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
      when v_table in ('public.client_consents', 'public.message_outbox', 'public.survey_responses') then 'messages'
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
