-- =============================================================================
-- Fase 6B — Ficha clínica: anexos, consentimentos assinados no tablet,
-- questionário antes da consulta (portal) e documentos (relatório, inaptidão).
--
-- Mesmas regras da 6A: tabelas no esquema `clinical` (fechado à API), acesso só
-- por funções, cada abertura registada, nada se apaga.
-- =============================================================================

-- N.º de cédula profissional (aparece nos documentos clínicos).
alter table public.staff_members
  add column professional_id text check (length(btrim(professional_id)) between 1 and 40);

-- Modelos que o utente preenche no portal antes da consulta.
alter table public.clinical_templates
  add column for_portal boolean not null default false;

-- -----------------------------------------------------------------------------
-- Anexos (PDF/imagens até 5 MB)
-- -----------------------------------------------------------------------------
create table clinical.attachments (
  id            uuid primary key default gen_random_uuid(),
  client_id     uuid not null references public.clients (id),
  episode_id    uuid references clinical.episodes (id),
  discipline_id text not null references public.disciplines (id),
  title         text not null check (length(btrim(title)) between 2 and 120),
  filename      text not null check (length(filename) between 1 and 120),
  mime          text not null check (mime in ('application/pdf', 'image/jpeg', 'image/png')),
  size_bytes    integer not null check (size_bytes between 1 and 5242880),
  content       bytea not null,
  created_by    uuid not null references public.staff_members (id),
  created_at    timestamptz not null default now()
);
create index clinical_attachments_client_idx on clinical.attachments (client_id);

-- -----------------------------------------------------------------------------
-- Consentimentos: modelos (texto com versão) e assinaturas
-- -----------------------------------------------------------------------------
create table public.consent_templates (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (length(btrim(name)) between 2 and 120),
  body          text not null check (length(btrim(body)) between 10 and 20000),
  discipline_id text references public.disciplines (id),
  version       integer not null default 1,
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
comment on table public.consent_templates is
  'Textos de consentimento (com versão). Mudar o texto cria nova versão; as assinaturas guardam o texto assinado.';

create function private.consent_template_version()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.body is distinct from old.body or new.name is distinct from old.name then
    new.version := old.version + 1;
  else
    new.version := old.version;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function private.consent_template_version() from public, anon, authenticated;
create trigger consent_templates_version
  before update on public.consent_templates
  for each row execute function private.consent_template_version();

alter table public.consent_templates enable row level security;
create policy consent_templates_select on public.consent_templates
  for select to authenticated using (rls.is_staff());
create policy consent_templates_insert on public.consent_templates
  for insert to authenticated with check (rls.has_permission('catalog.manage'));
create policy consent_templates_update on public.consent_templates
  for update to authenticated
  using (rls.has_permission('catalog.manage'))
  with check (rls.has_permission('catalog.manage'));
select audit.track('public.consent_templates');

create table clinical.consents (
  id              uuid primary key default gen_random_uuid(),
  client_id       uuid not null references public.clients (id),
  template_id     uuid references public.consent_templates (id),
  title           text not null,
  body            text not null,
  version         integer not null,
  signer_name     text not null check (length(btrim(signer_name)) between 2 and 120),
  signer_relation text not null check (signer_relation in ('self', 'guardian', 'representative')),
  signature_png   bytea not null check (octet_length(signature_png) between 100 and 400000),
  signed_at       timestamptz not null default now(),
  witnessed_by    uuid not null references public.staff_members (id),
  revoked_at      timestamptz,
  revoked_by      uuid references public.staff_members (id),
  revoke_reason   text check (length(revoke_reason) <= 300)
);
create index clinical_consents_client_idx on clinical.consents (client_id);

-- -----------------------------------------------------------------------------
-- Questionário antes da consulta (o utente preenche no portal)
-- -----------------------------------------------------------------------------
create table clinical.questionnaires (
  id             uuid primary key default gen_random_uuid(),
  client_id      uuid not null references public.clients (id),
  appointment_id uuid not null unique references public.appointments (id),
  discipline_id  text not null references public.disciplines (id),
  template_name  text not null,
  fields         jsonb not null check (jsonb_typeof(fields) = 'array'),
  answers        jsonb not null default '{}' check (jsonb_typeof(answers) = 'object'
                                                    and length(answers::text) <= 30000),
  submitted_at   timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  reviewed_at    timestamptz,
  reviewed_by    uuid references public.staff_members (id),
  entry_id       uuid references clinical.entries (id)
);
create index clinical_questionnaires_client_idx on clinical.questionnaires (client_id);

-- -----------------------------------------------------------------------------
-- Documentos (relatório, declaração de inaptidão): texto final guardado, não muda
-- -----------------------------------------------------------------------------
create table clinical.documents (
  id            uuid primary key default gen_random_uuid(),
  client_id     uuid not null references public.clients (id),
  episode_id    uuid references clinical.episodes (id),
  discipline_id text not null references public.disciplines (id),
  kind          text not null check (kind in ('report', 'unfitness')),
  title         text not null check (length(btrim(title)) between 2 and 120),
  body          text not null check (length(btrim(body)) between 10 and 20000),
  period_from   date,
  period_to     date,
  created_by    uuid not null references public.staff_members (id),
  created_at    timestamptz not null default now(),
  check (kind <> 'unfitness' or (period_from is not null and period_to is not null
                                 and period_to >= period_from))
);
create index clinical_documents_client_idx on clinical.documents (client_id);

do $$
declare t text;
begin
  foreach t in array array['attachments', 'consents', 'questionnaires', 'documents'] loop
    execute format('alter table clinical.%I enable row level security', t);
    execute format('create trigger %I before delete on clinical.%I
                    for each row execute function private.clinical_no_delete()',
                   t || '_no_delete', t);
    perform audit.track('clinical.' || t);
  end loop;
end $$;

-- Os documentos não se alteram depois de emitidos.
create function private.clinical_documents_frozen()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'um documento emitido não se altera' using errcode = 'insufficient_privilege';
end;
$$;
revoke all on function private.clinical_documents_frozen() from public, anon, authenticated;
create trigger documents_frozen before update on clinical.documents
  for each row execute function private.clinical_documents_frozen();

-- Pode abrir a ficha deste utente (acompanha, motivo, ou autorizado numa reservada)?
create function private.clinical_can_open(p_staff uuid, p_client uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.clinical_follows(p_staff, p_client) or private.clinical_has_grant(p_staff, p_client)
         or exists (select 1 from clinical.restricted_authorizations r
                     where r.client_id = p_client and r.staff_id = p_staff and r.revoked_at is null);
$$;
revoke all on function private.clinical_can_open(uuid, uuid) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Ficha: o que a 6B acrescenta (anexos, questionários, documentos). Registado.
-- -----------------------------------------------------------------------------
create function public.clinical_extras(p_client uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.clinical_me();
begin
  if not private.clinical_can_open(v_me, p_client) then
    raise exception 'não acompanhas este utente' using errcode = 'insufficient_privilege',
      hint = 'reason_required';
  end if;
  perform audit.record_view('clinical', 'extras', p_client::text);
  return jsonb_build_object(
    'attachments', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', a.id, 'episode_id', a.episode_id, 'discipline_id', a.discipline_id,
               'title', a.title, 'filename', a.filename, 'mime', a.mime, 'size_bytes', a.size_bytes,
               'author', m.display_name, 'created_at', a.created_at) order by a.created_at desc)
        from clinical.attachments a join public.staff_members m on m.id = a.created_by
       where a.client_id = p_client
         and private.clinical_can_see(v_me, p_client, a.discipline_id)), '[]'::jsonb),
    'documents', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', d.id, 'episode_id', d.episode_id, 'discipline_id', d.discipline_id,
               'kind', d.kind, 'title', d.title, 'period_from', d.period_from,
               'period_to', d.period_to, 'author', m.display_name, 'created_at', d.created_at)
             order by d.created_at desc)
        from clinical.documents d join public.staff_members m on m.id = d.created_by
       where d.client_id = p_client
         and private.clinical_can_see(v_me, p_client, d.discipline_id)), '[]'::jsonb),
    'questionnaires', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', q.id, 'discipline_id', q.discipline_id, 'template_name', q.template_name,
               'fields', q.fields, 'answers', q.answers, 'submitted_at', q.submitted_at,
               'appointment_id', q.appointment_id, 'appointment_at', ap.starts_at,
               'reviewed_at', q.reviewed_at, 'reviewer', rm.display_name)
             order by q.submitted_at desc)
        from clinical.questionnaires q
        join public.appointments ap on ap.id = q.appointment_id
        left join public.staff_members rm on rm.id = q.reviewed_by
       where q.client_id = p_client
         and private.clinical_can_see(v_me, p_client, q.discipline_id)), '[]'::jsonb),
    'consents', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', c.id, 'title', c.title, 'version', c.version, 'signer_name', c.signer_name,
               'signer_relation', c.signer_relation, 'signed_at', c.signed_at,
               'revoked_at', c.revoked_at) order by c.signed_at desc)
        from clinical.consents c where c.client_id = p_client), '[]'::jsonb)
  );
end;
$$;

-- Anexos ------------------------------------------------------------------------
create function public.clinical_attachment_add(
  p_client uuid, p_episode uuid, p_discipline text, p_title text, p_filename text,
  p_mime text, p_content_b64 text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.clinical_me();
  v_bytes bytea;
  v_id uuid;
begin
  perform private.clinical_check_write(v_me, p_client, p_discipline);
  if p_episode is not null and not exists (
       select 1 from clinical.episodes
        where id = p_episode and client_id = p_client and discipline_id = p_discipline) then
    perform private.clinical_error('episode_mismatch', 'O acompanhamento não é deste utente/especialidade.');
  end if;
  v_bytes := decode(p_content_b64, 'base64');
  insert into clinical.attachments (client_id, episode_id, discipline_id, title, filename, mime,
                                    size_bytes, content, created_by)
  values (p_client, p_episode, p_discipline, btrim(p_title), p_filename, p_mime,
          octet_length(v_bytes), v_bytes, v_me)
  returning id into v_id;
  return v_id;
end;
$$;

create function public.clinical_attachment_get(p_id uuid)
returns table (filename text, mime text, content_base64 text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.clinical_me();
  a clinical.attachments%rowtype;
begin
  select * into a from clinical.attachments where id = p_id;
  if a.id is null or not private.clinical_can_see(v_me, a.client_id, a.discipline_id) then
    raise exception 'sem acesso a este anexo' using errcode = 'insufficient_privilege';
  end if;
  perform audit.record_view('clinical', 'attachments', p_id::text);
  return query select a.filename, a.mime, encode(a.content, 'base64');
end;
$$;

-- Consentimentos -------------------------------------------------------------------
-- Recolhe quem gere fichas de clientes (receção) ou quem acompanha o utente.
create function private.consent_can_collect(p_client uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select rls.has_permission('clients.manage')
      or (rls.has_permission('clinical.access')
          and private.clinical_follows(rls.current_staff_id(), p_client));
$$;
revoke all on function private.consent_can_collect(uuid) from public, anon, authenticated;

create function public.consent_sign(p_client uuid, p_template uuid, p_signer_name text,
                                    p_relation text, p_signature_b64 text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := rls.current_staff_id();
  t public.consent_templates%rowtype;
  v_id uuid;
begin
  if v_me is null or not private.consent_can_collect(p_client) then
    raise exception 'sem permissão para recolher consentimentos' using errcode = 'insufficient_privilege';
  end if;
  select * into t from public.consent_templates where id = p_template and is_active;
  if t.id is null then
    perform private.clinical_error('template_inactive', 'Este texto de consentimento não está ativo.');
  end if;
  insert into clinical.consents (client_id, template_id, title, body, version, signer_name,
                                 signer_relation, signature_png, witnessed_by)
  values (p_client, t.id, t.name, t.body, t.version, btrim(p_signer_name), p_relation,
          decode(p_signature_b64, 'base64'), v_me)
  returning id into v_id;
  return v_id;
end;
$$;

create function public.consent_revoke(p_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c clinical.consents%rowtype;
begin
  select * into c from clinical.consents where id = p_id;
  if c.id is null or not private.consent_can_collect(c.client_id) then
    raise exception 'sem permissão' using errcode = 'insufficient_privilege';
  end if;
  if c.revoked_at is not null then return; end if;
  if length(btrim(coalesce(p_reason, ''))) < 3 then
    perform private.clinical_error('reason_required', 'Indica o motivo da revogação.');
  end if;
  update clinical.consents set revoked_at = now(), revoked_by = rls.current_staff_id(),
                               revoke_reason = btrim(p_reason)
   where id = p_id;
end;
$$;

-- Lista (sem a assinatura) para a ficha do cliente: quem vê fichas de clientes.
create function public.consents_list(p_client uuid)
returns table (id uuid, title text, version integer, signer_name text, signer_relation text,
               signed_at timestamptz, witness text, revoked_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.title, c.version, c.signer_name, c.signer_relation, c.signed_at,
         m.display_name, c.revoked_at
    from clinical.consents c join public.staff_members m on m.id = c.witnessed_by
   where c.client_id = p_client and rls.has_permission('clients.view')
   order by c.signed_at desc;
$$;

-- O documento assinado (texto, assinatura). Registado.
create function public.consent_get(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r jsonb;
begin
  if not rls.has_permission('clients.view') then
    raise exception 'sem permissão' using errcode = 'insufficient_privilege';
  end if;
  select jsonb_build_object(
           'id', c.id, 'client_id', c.client_id, 'client_name', cl.full_name, 'title', c.title,
           'body', c.body, 'version', c.version, 'signer_name', c.signer_name,
           'signer_relation', c.signer_relation, 'signed_at', c.signed_at,
           'signature_base64', encode(c.signature_png, 'base64'), 'witness', m.display_name,
           'revoked_at', c.revoked_at, 'revoke_reason', c.revoke_reason)
    into r
    from clinical.consents c
    join public.clients cl on cl.id = c.client_id
    join public.staff_members m on m.id = c.witnessed_by
   where c.id = p_id;
  if r is null then raise exception 'não encontrado' using errcode = 'no_data_found'; end if;
  perform audit.record_view('clinical', 'consents', p_id::text);
  return r;
end;
$$;

-- Questionário: portal (o próprio cliente) ------------------------------------------
-- Modelo do questionário para uma marcação (especialidade do serviço).
create function private.questionnaire_template(p_appointment uuid)
returns public.clinical_templates
language sql
stable
security definer
set search_path = ''
as $$
  select t.*
    from public.appointments a
    join public.services s on s.id = a.service_id
    join public.clinical_templates t
      on t.discipline_id = s.discipline_id and t.for_portal and t.is_active
   where a.id = p_appointment
   order by t.sort, t.name
   limit 1;
$$;
revoke all on function private.questionnaire_template(uuid) from public, anon, authenticated;

create function public.portal_questionnaires()
returns table (appointment_id uuid, starts_at timestamptz, service_name text, template_name text,
               submitted_at timestamptz, reviewed boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.starts_at, s.name, t.name, q.submitted_at, q.reviewed_at is not null
    from public.appointments a
    join public.services s on s.id = a.service_id
    cross join lateral private.questionnaire_template(a.id) t
    left join clinical.questionnaires q on q.appointment_id = a.id
   where a.client_id = private.current_client_id()
     and a.starts_at > now()
     and a.status in ('pending', 'confirmed')
     and t.id is not null
   order by a.starts_at;
$$;

create function public.portal_questionnaire(p_appointment uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_client uuid := private.current_client_id();
  t public.clinical_templates;
  q clinical.questionnaires%rowtype;
begin
  if v_client is null or not exists (select 1 from public.appointments
                                      where id = p_appointment and client_id = v_client) then
    raise exception 'marcação não encontrada' using errcode = 'insufficient_privilege';
  end if;
  select * into q from clinical.questionnaires where appointment_id = p_appointment;
  if q.id is not null then
    return jsonb_build_object('template_name', q.template_name, 'fields', q.fields,
                              'answers', q.answers, 'submitted_at', q.submitted_at,
                              'locked', q.reviewed_at is not null);
  end if;
  t := private.questionnaire_template(p_appointment);
  if t.id is null then
    raise exception 'sem questionário' using errcode = 'no_data_found';
  end if;
  return jsonb_build_object('template_name', t.name, 'fields', t.fields, 'answers', '{}'::jsonb,
                            'submitted_at', null, 'locked', false);
end;
$$;

create function public.portal_questionnaire_submit(p_appointment uuid, p_answers jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_client uuid := private.current_client_id();
  a public.appointments%rowtype;
  t public.clinical_templates;
  q clinical.questionnaires%rowtype;
  v_answers jsonb;
begin
  select * into a from public.appointments where id = p_appointment and client_id = v_client;
  if v_client is null or a.id is null then
    raise exception 'marcação não encontrada' using errcode = 'insufficient_privilege';
  end if;
  select * into q from clinical.questionnaires where appointment_id = p_appointment;
  if q.reviewed_at is not null then
    perform private.clinical_error('questionnaire_locked',
      'O profissional já leu o questionário; fala com a clínica para mudar alguma coisa.');
  end if;
  if q.id is null then
    t := private.questionnaire_template(p_appointment);
    if t.id is null then
      raise exception 'sem questionário' using errcode = 'no_data_found';
    end if;
  end if;
  -- Só respostas a perguntas do modelo.
  select coalesce(jsonb_object_agg(k, v), '{}'::jsonb) into v_answers
    from jsonb_each(coalesce(p_answers, '{}')) as e(k, v)
   where exists (select 1 from jsonb_array_elements(coalesce(q.fields, t.fields)) f
                  where f ->> 'id' = k);
  if q.id is null then
    insert into clinical.questionnaires (client_id, appointment_id, discipline_id, template_name,
                                         fields, answers)
    select v_client, p_appointment, t.discipline_id, t.name, t.fields, v_answers;
  else
    update clinical.questionnaires set answers = v_answers, updated_at = now() where id = q.id;
  end if;
end;
$$;

-- Questionário: o profissional passa-o para a ficha (anamnese) ----------------------
create function public.clinical_questionnaire_review(p_id uuid, p_episode uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.clinical_me();
  q clinical.questionnaires%rowtype;
  v_entry uuid;
begin
  select * into q from clinical.questionnaires where id = p_id;
  if q.id is null then raise exception 'questionário não encontrado' using errcode = 'no_data_found'; end if;
  perform private.clinical_check_write(v_me, q.client_id, q.discipline_id);
  if q.reviewed_at is not null then
    perform private.clinical_error('already_reviewed', 'Este questionário já foi passado para a ficha.');
  end if;
  if p_episode is not null and not exists (
       select 1 from clinical.episodes
        where id = p_episode and client_id = q.client_id and discipline_id = q.discipline_id) then
    perform private.clinical_error('episode_mismatch', 'O acompanhamento não é deste utente/especialidade.');
  end if;
  insert into clinical.entries (client_id, episode_id, discipline_id, kind, appointment_id,
                                template_name, data, body, created_by)
  values (q.client_id, p_episode, q.discipline_id, 'anamnesis', q.appointment_id, q.template_name,
          jsonb_build_object('fields', q.fields, 'answers', q.answers),
          'Respondido pelo utente no portal a '
            || to_char(q.updated_at at time zone 'Europe/Lisbon', 'DD/MM/YYYY HH24:MI')
            || '; revisto pelo profissional.',
          v_me)
  returning id into v_entry;
  update clinical.questionnaires
     set reviewed_at = now(), reviewed_by = v_me, entry_id = v_entry
   where id = p_id;
  return v_entry;
end;
$$;

-- Documentos ----------------------------------------------------------------------
create function public.clinical_document_create(
  p_client uuid, p_episode uuid, p_discipline text, p_kind text, p_title text, p_body text,
  p_from date, p_to date)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.clinical_me();
  v_id uuid;
begin
  perform private.clinical_check_write(v_me, p_client, p_discipline);
  if p_episode is not null and not exists (
       select 1 from clinical.episodes
        where id = p_episode and client_id = p_client and discipline_id = p_discipline) then
    perform private.clinical_error('episode_mismatch', 'O acompanhamento não é deste utente/especialidade.');
  end if;
  insert into clinical.documents (client_id, episode_id, discipline_id, kind, title, body,
                                  period_from, period_to, created_by)
  values (p_client, p_episode, p_discipline, p_kind, btrim(p_title), btrim(p_body),
          p_from, p_to, v_me)
  returning id into v_id;
  return v_id;
end;
$$;

create function public.clinical_document_get(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.clinical_me();
  d clinical.documents%rowtype;
  r jsonb;
begin
  select * into d from clinical.documents where id = p_id;
  if d.id is null or not private.clinical_can_see(v_me, d.client_id, d.discipline_id) then
    raise exception 'sem acesso a este documento' using errcode = 'insufficient_privilege';
  end if;
  perform audit.record_view('clinical', 'documents', p_id::text);
  select jsonb_build_object(
           'id', d.id, 'kind', d.kind, 'title', d.title, 'body', d.body,
           'period_from', d.period_from, 'period_to', d.period_to, 'created_at', d.created_at,
           'client_name', c.full_name, 'client_birth_date', c.birth_date,
           'discipline', di.name, 'author', m.full_name, 'author_professional_id', m.professional_id)
    into r
    from public.clients c, public.disciplines di, public.staff_members m
   where c.id = d.client_id and di.id = d.discipline_id and m.id = d.created_by;
  return r;
end;
$$;

-- Permissões das funções ------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array[
    'public.clinical_extras(uuid)',
    'public.clinical_attachment_add(uuid, uuid, text, text, text, text, text)',
    'public.clinical_attachment_get(uuid)',
    'public.consent_sign(uuid, uuid, text, text, text)',
    'public.consent_revoke(uuid, text)',
    'public.consents_list(uuid)',
    'public.consent_get(uuid)',
    'public.portal_questionnaires()',
    'public.portal_questionnaire(uuid)',
    'public.portal_questionnaire_submit(uuid, jsonb)',
    'public.clinical_questionnaire_review(uuid, uuid)',
    'public.clinical_document_create(uuid, uuid, text, text, text, text, date, date)',
    'public.clinical_document_get(uuid)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- Textos e modelos de partida (o Rodrigo substitui pelos validados)
-- -----------------------------------------------------------------------------
insert into public.consent_templates (name, body) values
('Consentimento informado — tratamento (EXEMPLO a validar)',
 'TEXTO DE EXEMPLO — tem de ser substituído pelo texto validado pelo jurista antes de ser usado com utentes reais (dúvida legal n.º 10).

Declaro que fui informado(a) sobre a avaliação e o tratamento propostos, os seus objetivos, benefícios, riscos e alternativas, e que pude fazer perguntas e obtive respostas.

Autorizo a realização da avaliação e do tratamento, sabendo que posso retirar este consentimento a qualquer momento.

Autorizo o registo dos meus dados de saúde na ficha clínica da Rclinic, acessível apenas aos profissionais que me acompanham.');

insert into public.clinical_templates (discipline_id, kind, name, fields, sort, for_portal) values
('physio', 'anamnesis', 'Questionário antes da consulta — Fisioterapia', '[
  {"id":"motivo","label":"O que o traz à consulta?","type":"textarea"},
  {"id":"desde","label":"Desde quando sente estas queixas?","type":"text"},
  {"id":"dor_noite","label":"Tem dor durante a noite?","type":"yesno"},
  {"id":"cirurgias","label":"Já foi operado(a)? A quê e quando?","type":"textarea"},
  {"id":"medicacao","label":"Que medicação toma atualmente?","type":"textarea"},
  {"id":"doencas","label":"Tem alguma destas situações?","type":"multi","options":["Diabetes","Hipertensão","Problemas cardíacos","Osteoporose","Gravidez","Pacemaker","Nenhuma"]},
  {"id":"alergias","label":"Tem alergias? Quais?","type":"text"},
  {"id":"exames","label":"Tem exames recentes? Traga-os para a consulta.","type":"yesno"},
  {"id":"atividade","label":"Qual a sua profissão e que atividade física faz?","type":"textarea"},
  {"id":"objetivo","label":"O que gostaria de conseguir com o tratamento?","type":"textarea"}
]', 3, true);
