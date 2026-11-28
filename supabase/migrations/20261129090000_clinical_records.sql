-- =============================================================================
-- Fase 6A — Ficha clínica (base)
--
-- Dados de saúde (categoria especial do RGPD). Regras (decididas com o Rodrigo):
--  * As tabelas vivem no esquema `clinical`, que NÃO está exposto pela API e não
--    tem GRANTs: tudo passa por funções `public.clinical_*` que verificam o acesso
--    e registam cada abertura em audit.log.
--  * Vê e escreve quem ACOMPANHA o utente: quem tem/teve marcação (ou aula de
--    Pilates) com ele, ou está indicado num acompanhamento aberto. Precisa de
--    `clinical.access` (a receção nunca tem).
--  * Quem não acompanha (incluindo o administrador) só LÊ depois de indicar um
--    motivo, que fica registado; o acesso dura 12 h (dúvida legal n.º 17).
--  * Especialidades reservadas (Psicologia): só os profissionais dessa
--    especialidade que acompanham, ou colegas autorizados por eles (registado).
--    O acesso com motivo NÃO abre as reservadas.
--  * Registos editáveis pelo autor durante 24 h; depois ficam fechados e as
--    correções são acrescentos com data e autor (o original nunca desaparece).
--  * Nada se apaga (prazo de conservação: dúvida n.º 5).
-- =============================================================================

create schema clinical;
revoke all on schema clinical from public, anon, authenticated;

-- Especialidades com ficha reservada (só quem é dessa especialidade).
alter table public.disciplines
  add column clinical_restricted boolean not null default false;
update public.disciplines set clinical_restricted = true where id = 'psychology';

-- -----------------------------------------------------------------------------
-- Modelos (anamnese, avaliação): não são dados de saúde → public, com RLS
-- -----------------------------------------------------------------------------
create type public.clinical_entry_kind as enum
  ('anamnesis', 'assessment', 'session', 'reassessment', 'note', 'discharge');

create table public.clinical_templates (
  id            uuid primary key default gen_random_uuid(),
  discipline_id text not null references public.disciplines (id),
  kind          public.clinical_entry_kind not null check (kind in ('anamnesis', 'assessment', 'reassessment')),
  name          text not null check (length(btrim(name)) between 2 and 80),
  -- [{id, label, type: text|textarea|yesno|choice|multi, options?: [..]}]
  fields        jsonb not null default '[]' check (jsonb_typeof(fields) = 'array'),
  is_active     boolean not null default true,
  sort          smallint not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
comment on table public.clinical_templates is
  'Modelos de perguntas da ficha clínica por especialidade (editáveis em Definições).';
create trigger clinical_templates_updated_at
  before update on public.clinical_templates
  for each row execute function private.set_updated_at();
alter table public.clinical_templates enable row level security;
create policy clinical_templates_select on public.clinical_templates
  for select to authenticated using (rls.has_permission('clinical.access'));
create policy clinical_templates_insert on public.clinical_templates
  for insert to authenticated with check (rls.has_permission('catalog.manage'));
create policy clinical_templates_update on public.clinical_templates
  for update to authenticated
  using (rls.has_permission('catalog.manage'))
  with check (rls.has_permission('catalog.manage'));
select audit.track('public.clinical_templates');

-- -----------------------------------------------------------------------------
-- Tabelas clínicas
-- -----------------------------------------------------------------------------
-- Acompanhamentos (episódios): um motivo de consulta numa especialidade, até à alta.
create table clinical.episodes (
  id            uuid primary key default gen_random_uuid(),
  client_id     uuid not null references public.clients (id),
  discipline_id text not null references public.disciplines (id),
  title         text not null check (length(btrim(title)) between 2 and 120),
  opened_on     date not null default (now() at time zone 'Europe/Lisbon')::date,
  closed_on     date,
  close_note    text check (length(close_note) <= 2000),
  created_by    uuid not null references public.staff_members (id),
  created_at    timestamptz not null default now(),
  check (closed_on is null or closed_on >= opened_on)
);
create index clinical_episodes_client_idx on clinical.episodes (client_id);

-- Equipa do acompanhamento (quem acompanha, além de quem tem marcações).
create table clinical.episode_staff (
  episode_id uuid not null references clinical.episodes (id),
  staff_id   uuid not null references public.staff_members (id),
  added_by   uuid references public.staff_members (id),
  added_at   timestamptz not null default now(),
  primary key (episode_id, staff_id)
);
create index clinical_episode_staff_staff_idx on clinical.episode_staff (staff_id);

-- Registos: anamnese, avaliação, sessão, reavaliação, nota, alta.
create table clinical.entries (
  id             uuid primary key default gen_random_uuid(),
  client_id      uuid not null references public.clients (id),
  episode_id     uuid references clinical.episodes (id),
  discipline_id  text not null references public.disciplines (id),
  kind           public.clinical_entry_kind not null,
  appointment_id uuid references public.appointments (id),
  template_name  text,
  -- Perguntas do modelo no momento do registo + respostas: {fields: [...], answers: {id: valor}}
  data           jsonb not null default '{}' check (jsonb_typeof(data) = 'object'),
  body           text check (length(body) <= 20000),
  pain_vas       smallint check (pain_vas between 0 and 10),
  -- Pontos no mapa do corpo: [{view: front|back, x: 0–100, y: 0–100, label}]
  body_map       jsonb not null default '[]' check (jsonb_typeof(body_map) = 'array'),
  created_by     uuid not null references public.staff_members (id),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index clinical_entries_client_idx on clinical.entries (client_id, created_at desc);
create index clinical_entries_episode_idx on clinical.entries (episode_id);

-- Correções depois das 24 h: acrescentos (o original nunca muda).
create table clinical.addenda (
  id         uuid primary key default gen_random_uuid(),
  entry_id   uuid not null references clinical.entries (id),
  body       text not null check (length(btrim(body)) between 1 and 5000),
  created_by uuid not null references public.staff_members (id),
  created_at timestamptz not null default now()
);
create index clinical_addenda_entry_idx on clinical.addenda (entry_id);

-- Alertas (alergias, contraindicações…): visíveis a quem acompanha, em todas as especialidades.
create table clinical.alerts (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null references public.clients (id),
  kind        text not null check (kind in ('allergy', 'contraindication', 'other')),
  text        text not null check (length(btrim(text)) between 2 and 300),
  created_by  uuid not null references public.staff_members (id),
  created_at  timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references public.staff_members (id)
);
create index clinical_alerts_client_idx on clinical.alerts (client_id);

-- Acesso com motivo (quem não acompanha): só leitura, 12 h.
create table clinical.access_grants (
  id         uuid primary key default gen_random_uuid(),
  client_id  uuid not null references public.clients (id),
  staff_id   uuid not null references public.staff_members (id),
  reason     text not null check (length(btrim(reason)) between 5 and 300),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '12 hours'
);
create index clinical_access_grants_idx on clinical.access_grants (staff_id, client_id, expires_at);

-- Autorizações para especialidades reservadas (dadas por um profissional dessa especialidade).
create table clinical.restricted_authorizations (
  id            uuid primary key default gen_random_uuid(),
  client_id     uuid not null references public.clients (id),
  discipline_id text not null references public.disciplines (id),
  staff_id      uuid not null references public.staff_members (id),
  granted_by    uuid not null references public.staff_members (id),
  created_at    timestamptz not null default now(),
  revoked_at    timestamptz,
  revoked_by    uuid references public.staff_members (id)
);
create index clinical_restricted_auth_idx
  on clinical.restricted_authorizations (client_id, discipline_id, staff_id);

-- RLS ligado e sem políticas: nada se lê diretamente (só pelas funções abaixo).
alter table clinical.episodes enable row level security;
alter table clinical.episode_staff enable row level security;
alter table clinical.entries enable row level security;
alter table clinical.addenda enable row level security;
alter table clinical.alerts enable row level security;
alter table clinical.access_grants enable row level security;
alter table clinical.restricted_authorizations enable row level security;

-- Nada se apaga.
create function private.clinical_no_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'os registos clínicos não se apagam'
    using errcode = 'insufficient_privilege', hint = 'clinical_no_delete';
end;
$$;
revoke all on function private.clinical_no_delete() from public, anon, authenticated;
do $$
declare t text;
begin
  foreach t in array array['episodes', 'episode_staff', 'entries', 'addenda', 'alerts',
                           'access_grants', 'restricted_authorizations'] loop
    execute format('create trigger %I before delete on clinical.%I
                    for each row execute function private.clinical_no_delete()',
                   t || '_no_delete', t);
    perform audit.track('clinical.' || t);
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- Regras de acesso
-- -----------------------------------------------------------------------------
-- O profissional acompanha o utente?
create function private.clinical_follows(p_staff uuid, p_client uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_staff is not null and (
    exists (select 1 from public.appointments a
             where a.staff_id = p_staff and a.client_id = p_client
               and a.status not in ('cancelled_on_time', 'cancelled_late'))
    or exists (select 1 from public.class_enrollments ce
                 join public.class_sessions cs on cs.id = ce.session_id
                where cs.staff_id = p_staff and ce.client_id = p_client
                  and ce.status in ('booked', 'attended', 'no_show'))
    or exists (select 1 from clinical.episode_staff es
                 join clinical.episodes e on e.id = es.episode_id
                where es.staff_id = p_staff and e.client_id = p_client and e.closed_on is null)
  );
$$;

create function private.clinical_has_grant(p_staff uuid, p_client uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from clinical.access_grants g
                  where g.staff_id = p_staff and g.client_id = p_client and g.expires_at > now());
$$;

create function private.staff_has_discipline(p_staff uuid, p_discipline text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.staff_disciplines
                  where staff_id = p_staff and discipline_id = p_discipline);
$$;

-- Pode ver registos desta especialidade deste utente?
create function private.clinical_can_see(p_staff uuid, p_client uuid, p_discipline text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when not coalesce((select clinical_restricted from public.disciplines where id = p_discipline), false)
      then private.clinical_follows(p_staff, p_client) or private.clinical_has_grant(p_staff, p_client)
    else
      (private.staff_has_discipline(p_staff, p_discipline) and private.clinical_follows(p_staff, p_client))
      or exists (select 1 from clinical.restricted_authorizations r
                  where r.client_id = p_client and r.discipline_id = p_discipline
                    and r.staff_id = p_staff and r.revoked_at is null)
  end;
$$;

-- Quem está a usar a app (membro ativo com `clinical.access`), ou erro.
create function private.clinical_me()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare v_me uuid := rls.current_staff_id();
begin
  if v_me is null or not rls.has_permission('clinical.access') then
    raise exception 'sem acesso às fichas clínicas' using errcode = 'insufficient_privilege';
  end if;
  return v_me;
end;
$$;

create function private.clinical_error(p_hint text, p_message text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  raise exception '%', p_message using errcode = 'check_violation', hint = p_hint;
end;
$$;

do $$
declare f text;
begin
  foreach f in array array['private.clinical_follows(uuid, uuid)', 'private.clinical_has_grant(uuid, uuid)',
                           'private.staff_has_discipline(uuid, text)',
                           'private.clinical_can_see(uuid, uuid, text)', 'private.clinical_me()',
                           'private.clinical_error(text, text)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- Funções da app
-- -----------------------------------------------------------------------------
-- Estado do acesso à ficha deste utente (não regista nada; não devolve dados clínicos).
create function public.clinical_access(p_client uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := rls.current_staff_id();
  v_perm boolean := rls.has_permission('clinical.access');
begin
  return jsonb_build_object(
    'allowed', v_perm and v_me is not null,
    'follows', v_perm and private.clinical_follows(v_me, p_client),
    'grant_until', (select max(expires_at) from clinical.access_grants
                     where staff_id = v_me and client_id = p_client and expires_at > now()),
    'my_disciplines', coalesce((select jsonb_agg(discipline_id order by discipline_id)
                                  from public.staff_disciplines where staff_id = v_me), '[]'::jsonb)
  );
end;
$$;

-- Abrir a ficha de quem não acompanho: motivo obrigatório (fica registado), 12 h, só leitura.
create function public.clinical_open_with_reason(p_client uuid, p_reason text)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.clinical_me();
  v_until timestamptz;
begin
  if length(btrim(coalesce(p_reason, ''))) < 5 then
    perform private.clinical_error('reason_required', 'Indica o motivo (pelo menos 5 caracteres).');
  end if;
  if not exists (select 1 from public.clients where id = p_client) then
    raise exception 'cliente não encontrado' using errcode = 'no_data_found';
  end if;
  insert into clinical.access_grants (client_id, staff_id, reason)
  values (p_client, v_me, btrim(p_reason))
  returning expires_at into v_until;
  return v_until;
end;
$$;

-- A ficha toda (o que esta pessoa pode ver). Cada leitura fica registada.
create function public.clinical_record(p_client uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.clinical_me();
begin
  if not (private.clinical_follows(v_me, p_client) or private.clinical_has_grant(v_me, p_client)
          or exists (select 1 from clinical.restricted_authorizations r
                      where r.client_id = p_client and r.staff_id = v_me and r.revoked_at is null)) then
    raise exception 'não acompanhas este utente' using errcode = 'insufficient_privilege',
      hint = 'reason_required';
  end if;
  perform audit.record_view('clinical', 'record', p_client::text);

  return jsonb_build_object(
    'can_write', private.clinical_follows(v_me, p_client),
    'alerts', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', a.id, 'kind', a.kind, 'text', a.text, 'created_at', a.created_at,
               'author', m.display_name) order by a.created_at)
        from clinical.alerts a join public.staff_members m on m.id = a.created_by
       where a.client_id = p_client and a.resolved_at is null), '[]'::jsonb),
    'episodes', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', e.id, 'discipline_id', e.discipline_id, 'discipline', d.name,
               'title', e.title, 'opened_on', e.opened_on, 'closed_on', e.closed_on,
               'close_note', e.close_note, 'author', m.display_name,
               'restricted', d.clinical_restricted,
               'team', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.display_name)
                                                  order by s.display_name)
                                   from clinical.episode_staff es
                                   join public.staff_members s on s.id = es.staff_id
                                  where es.episode_id = e.id), '[]'::jsonb),
               'authorized', case when d.clinical_restricted then coalesce((
                    select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.display_name))
                      from clinical.restricted_authorizations r
                      join public.staff_members s on s.id = r.staff_id
                     where r.client_id = p_client and r.discipline_id = e.discipline_id
                       and r.revoked_at is null), '[]'::jsonb) end)
             order by (e.closed_on is null) desc, e.opened_on desc)
        from clinical.episodes e
        join public.disciplines d on d.id = e.discipline_id
        join public.staff_members m on m.id = e.created_by
       where e.client_id = p_client
         and private.clinical_can_see(v_me, p_client, e.discipline_id)), '[]'::jsonb),
    'entries', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', x.id, 'episode_id', x.episode_id, 'discipline_id', x.discipline_id,
               'kind', x.kind, 'appointment_id', x.appointment_id,
               'appointment_at', ap.starts_at, 'template_name', x.template_name,
               'data', x.data, 'body', x.body, 'pain_vas', x.pain_vas, 'body_map', x.body_map,
               'author', m.display_name, 'author_id', x.created_by,
               'created_at', x.created_at, 'updated_at', x.updated_at,
               'editable', x.created_by = v_me and x.created_at > now() - interval '24 hours',
               'addenda', coalesce((select jsonb_agg(jsonb_build_object(
                                       'id', ad.id, 'body', ad.body, 'created_at', ad.created_at,
                                       'author', am.display_name) order by ad.created_at)
                                      from clinical.addenda ad
                                      join public.staff_members am on am.id = ad.created_by
                                     where ad.entry_id = x.id), '[]'::jsonb))
             order by x.created_at desc)
        from clinical.entries x
        join public.staff_members m on m.id = x.created_by
        left join public.appointments ap on ap.id = x.appointment_id
       where x.client_id = p_client
         and private.clinical_can_see(v_me, p_client, x.discipline_id)), '[]'::jsonb)
  );
end;
$$;

-- Escrever exige acompanhar o utente e ser da especialidade do registo.
create function private.clinical_check_write(p_me uuid, p_client uuid, p_discipline text)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.clinical_follows(p_me, p_client) then
    raise exception 'só quem acompanha o utente pode escrever na ficha'
      using errcode = 'insufficient_privilege', hint = 'not_following';
  end if;
  if not private.staff_has_discipline(p_me, p_discipline) then
    perform private.clinical_error('not_your_discipline',
      'Só podes escrever registos da tua especialidade.');
  end if;
end;
$$;
revoke all on function private.clinical_check_write(uuid, uuid, text) from public, anon, authenticated;

-- Novo acompanhamento (o autor entra na equipa).
create function public.clinical_open_episode(p_client uuid, p_discipline text, p_title text,
                                             p_team uuid[] default '{}')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.clinical_me();
  v_id uuid;
  v_staff uuid;
begin
  perform private.clinical_check_write(v_me, p_client, p_discipline);
  insert into clinical.episodes (client_id, discipline_id, title, created_by)
  values (p_client, p_discipline, btrim(p_title), v_me)
  returning id into v_id;
  insert into clinical.episode_staff (episode_id, staff_id, added_by) values (v_id, v_me, v_me);
  foreach v_staff in array coalesce(p_team, '{}') loop
    if v_staff <> v_me and exists (select 1 from public.staff_members
                                    where id = v_staff and is_active) then
      insert into clinical.episode_staff (episode_id, staff_id, added_by)
      values (v_id, v_staff, v_me) on conflict do nothing;
    end if;
  end loop;
  return v_id;
end;
$$;

-- Dar alta (fecha o acompanhamento; a equipa extra deixa de "acompanhar" por ele).
create function public.clinical_close_episode(p_episode uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.clinical_me();
  e clinical.episodes%rowtype;
begin
  select * into e from clinical.episodes where id = p_episode;
  if e.id is null then raise exception 'acompanhamento não encontrado' using errcode = 'no_data_found'; end if;
  perform private.clinical_check_write(v_me, e.client_id, e.discipline_id);
  if e.closed_on is not null then
    perform private.clinical_error('already_closed', 'Este acompanhamento já teve alta.');
  end if;
  update clinical.episodes
     set closed_on = greatest((now() at time zone 'Europe/Lisbon')::date, opened_on),
         close_note = nullif(btrim(coalesce(p_note, '')), '')
   where id = p_episode;
end;
$$;

-- Acrescentar alguém à equipa de um acompanhamento aberto.
create function public.clinical_add_to_team(p_episode uuid, p_staff uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.clinical_me();
  e clinical.episodes%rowtype;
begin
  select * into e from clinical.episodes where id = p_episode;
  if e.id is null then raise exception 'acompanhamento não encontrado' using errcode = 'no_data_found'; end if;
  perform private.clinical_check_write(v_me, e.client_id, e.discipline_id);
  if not exists (select 1 from public.staff_members where id = p_staff and is_active) then
    perform private.clinical_error('staff_inactive', 'Colaborador desativado.');
  end if;
  insert into clinical.episode_staff (episode_id, staff_id, added_by)
  values (p_episode, p_staff, v_me) on conflict do nothing;
end;
$$;

-- Criar (p_id null) ou corrigir (só o autor, nas primeiras 24 h) um registo.
create function public.clinical_save_entry(
  p_id uuid, p_client uuid, p_episode uuid, p_discipline text,
  p_kind public.clinical_entry_kind, p_appointment uuid, p_template_name text,
  p_data jsonb, p_body text, p_pain_vas smallint, p_body_map jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.clinical_me();
  v_old clinical.entries%rowtype;
  v_id uuid;
begin
  if p_id is not null then
    select * into v_old from clinical.entries where id = p_id;
    if v_old.id is null then raise exception 'registo não encontrado' using errcode = 'no_data_found'; end if;
    if v_old.created_by <> v_me or v_old.created_at <= now() - interval '24 hours' then
      perform private.clinical_error('entry_locked',
        'Este registo já está fechado (24 h). Acrescenta uma correção.');
    end if;
    p_client := v_old.client_id;
    p_discipline := v_old.discipline_id;
  end if;
  perform private.clinical_check_write(v_me, p_client, p_discipline);

  if p_episode is not null and not exists (
       select 1 from clinical.episodes
        where id = p_episode and client_id = p_client and discipline_id = p_discipline) then
    perform private.clinical_error('episode_mismatch', 'O acompanhamento não é deste utente/especialidade.');
  end if;
  if p_appointment is not null and not exists (
       select 1 from public.appointments where id = p_appointment and client_id = p_client) then
    perform private.clinical_error('appointment_mismatch', 'A marcação não é deste utente.');
  end if;
  if coalesce(btrim(p_body), '') = '' and coalesce(p_data -> 'answers', '{}'::jsonb) = '{}'::jsonb
     and p_pain_vas is null and coalesce(jsonb_array_length(p_body_map), 0) = 0 then
    perform private.clinical_error('entry_empty', 'O registo está vazio.');
  end if;

  if p_id is null then
    insert into clinical.entries (client_id, episode_id, discipline_id, kind, appointment_id,
                                  template_name, data, body, pain_vas, body_map, created_by)
    values (p_client, p_episode, p_discipline, p_kind, p_appointment, p_template_name,
            coalesce(p_data, '{}'), nullif(btrim(coalesce(p_body, '')), ''), p_pain_vas,
            coalesce(p_body_map, '[]'), v_me)
    returning id into v_id;
  else
    update clinical.entries
       set episode_id = p_episode, kind = p_kind, appointment_id = p_appointment,
           template_name = p_template_name, data = coalesce(p_data, '{}'),
           body = nullif(btrim(coalesce(p_body, '')), ''), pain_vas = p_pain_vas,
           body_map = coalesce(p_body_map, '[]'), updated_at = now()
     where id = p_id;
    v_id := p_id;
  end if;
  return v_id;
end;
$$;

-- Correção depois das 24 h (qualquer profissional que acompanha e é da especialidade).
create function public.clinical_add_addendum(p_entry uuid, p_body text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.clinical_me();
  x clinical.entries%rowtype;
  v_id uuid;
begin
  select * into x from clinical.entries where id = p_entry;
  if x.id is null then raise exception 'registo não encontrado' using errcode = 'no_data_found'; end if;
  perform private.clinical_check_write(v_me, x.client_id, x.discipline_id);
  if length(btrim(coalesce(p_body, ''))) = 0 then
    perform private.clinical_error('entry_empty', 'Escreve a correção.');
  end if;
  insert into clinical.addenda (entry_id, body, created_by)
  values (p_entry, btrim(p_body), v_me) returning id into v_id;
  return v_id;
end;
$$;

-- Alertas: qualquer profissional que acompanha.
create function public.clinical_add_alert(p_client uuid, p_kind text, p_text text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.clinical_me();
  v_id uuid;
begin
  if not private.clinical_follows(v_me, p_client) then
    raise exception 'só quem acompanha o utente pode escrever na ficha'
      using errcode = 'insufficient_privilege', hint = 'not_following';
  end if;
  insert into clinical.alerts (client_id, kind, text, created_by)
  values (p_client, p_kind, btrim(p_text), v_me) returning id into v_id;
  return v_id;
end;
$$;

create function public.clinical_resolve_alert(p_alert uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.clinical_me();
  a clinical.alerts%rowtype;
begin
  select * into a from clinical.alerts where id = p_alert;
  if a.id is null then raise exception 'alerta não encontrado' using errcode = 'no_data_found'; end if;
  if not private.clinical_follows(v_me, a.client_id) then
    raise exception 'só quem acompanha o utente pode escrever na ficha'
      using errcode = 'insufficient_privilege', hint = 'not_following';
  end if;
  update clinical.alerts set resolved_at = now(), resolved_by = v_me where id = p_alert;
end;
$$;

-- Especialidade reservada: um profissional dela (que acompanha) autoriza ou retira um colega.
create function public.clinical_authorize(p_client uuid, p_discipline text, p_staff uuid,
                                          p_allow boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.clinical_me();
begin
  if not coalesce((select clinical_restricted from public.disciplines where id = p_discipline), false) then
    perform private.clinical_error('not_restricted', 'Esta especialidade não é reservada.');
  end if;
  perform private.clinical_check_write(v_me, p_client, p_discipline);
  if p_allow then
    if not exists (select 1 from clinical.restricted_authorizations
                    where client_id = p_client and discipline_id = p_discipline
                      and staff_id = p_staff and revoked_at is null) then
      insert into clinical.restricted_authorizations (client_id, discipline_id, staff_id, granted_by)
      values (p_client, p_discipline, p_staff, v_me);
    end if;
  else
    update clinical.restricted_authorizations
       set revoked_at = now(), revoked_by = v_me
     where client_id = p_client and discipline_id = p_discipline
       and staff_id = p_staff and revoked_at is null;
  end if;
end;
$$;

-- Funções da app: nada para anónimos.
do $$
declare f text;
begin
  foreach f in array array[
    'public.clinical_access(uuid)',
    'public.clinical_open_with_reason(uuid, text)',
    'public.clinical_record(uuid)',
    'public.clinical_open_episode(uuid, text, text, uuid[])',
    'public.clinical_close_episode(uuid, text)',
    'public.clinical_add_to_team(uuid, uuid)',
    'public.clinical_save_entry(uuid, uuid, uuid, text, public.clinical_entry_kind, uuid, text, jsonb, text, smallint, jsonb)',
    'public.clinical_add_addendum(uuid, text)',
    'public.clinical_add_alert(uuid, text, text)',
    'public.clinical_resolve_alert(uuid)',
    'public.clinical_authorize(uuid, text, uuid, boolean)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- Modelos propostos (o Rodrigo ajusta-os com os do Zappy em Definições)
-- -----------------------------------------------------------------------------
insert into public.clinical_templates (discipline_id, kind, name, fields, sort) values
('physio', 'anamnesis', 'Anamnese — Fisioterapia', '[
  {"id":"queixa","label":"Queixa principal","type":"textarea"},
  {"id":"inicio","label":"Início e evolução dos sintomas","type":"textarea"},
  {"id":"mecanismo","label":"Mecanismo de lesão","type":"choice","options":["Traumático","Insidioso","Pós-cirúrgico","Outro"]},
  {"id":"agravantes","label":"O que agrava","type":"textarea"},
  {"id":"aliviantes","label":"O que alivia","type":"textarea"},
  {"id":"antecedentes","label":"Antecedentes clínicos e cirúrgicos","type":"textarea"},
  {"id":"medicacao","label":"Medicação atual","type":"textarea"},
  {"id":"exames","label":"Exames complementares","type":"textarea"},
  {"id":"red_flags","label":"Sinais de alerta (perda de peso, dor noturna, alterações neurológicas…)","type":"yesno"},
  {"id":"atividade","label":"Profissão e atividade física","type":"textarea"},
  {"id":"objetivos","label":"Objetivos do utente","type":"textarea"}
]', 1),
('physio', 'assessment', 'Avaliação — Fisioterapia', '[
  {"id":"observacao","label":"Observação / postura","type":"textarea"},
  {"id":"mobilidade","label":"Amplitudes articulares","type":"textarea"},
  {"id":"forca","label":"Força muscular","type":"textarea"},
  {"id":"testes","label":"Testes específicos","type":"textarea"},
  {"id":"palpacao","label":"Palpação","type":"textarea"},
  {"id":"diagnostico","label":"Diagnóstico em fisioterapia","type":"textarea"},
  {"id":"plano","label":"Plano de intervenção e objetivos","type":"textarea"}
]', 2),
('speech', 'anamnesis', 'Anamnese — Terapia da Fala', '[
  {"id":"motivo","label":"Motivo da consulta","type":"textarea"},
  {"id":"encaminhamento","label":"Encaminhado por","type":"text"},
  {"id":"desenvolvimento","label":"Desenvolvimento (linguagem, motor)","type":"textarea"},
  {"id":"audicao","label":"Audição","type":"choice","options":["Sem queixas","Com queixas","Avaliada recentemente"]},
  {"id":"escola","label":"Contexto escolar / profissional","type":"textarea"},
  {"id":"antecedentes","label":"Antecedentes clínicos","type":"textarea"},
  {"id":"objetivos","label":"Objetivos","type":"textarea"}
]', 1),
('psychology', 'anamnesis', 'Anamnese — Psicologia', '[
  {"id":"motivo","label":"Motivo da consulta","type":"textarea"},
  {"id":"historia","label":"História do problema","type":"textarea"},
  {"id":"antecedentes","label":"Antecedentes pessoais e familiares","type":"textarea"},
  {"id":"acompanhamentos","label":"Acompanhamentos anteriores / medicação","type":"textarea"},
  {"id":"risco","label":"Avaliação de risco","type":"textarea"},
  {"id":"objetivos","label":"Objetivos terapêuticos","type":"textarea"}
]', 1),
('nutrition', 'anamnesis', 'Anamnese — Nutrição', '[
  {"id":"motivo","label":"Motivo da consulta","type":"textarea"},
  {"id":"peso","label":"Peso (kg)","type":"text"},
  {"id":"altura","label":"Altura (cm)","type":"text"},
  {"id":"patologias","label":"Patologias e medicação","type":"textarea"},
  {"id":"alergias","label":"Alergias / intolerâncias alimentares","type":"textarea"},
  {"id":"habitos","label":"Hábitos alimentares","type":"textarea"},
  {"id":"atividade","label":"Atividade física","type":"textarea"},
  {"id":"objetivos","label":"Objetivos","type":"textarea"}
]', 1),
('pilates', 'anamnesis', 'Anamnese — Pilates', '[
  {"id":"objetivos","label":"Objetivos com o Pilates","type":"textarea"},
  {"id":"lesoes","label":"Lesões ou dores atuais","type":"textarea"},
  {"id":"cirurgias","label":"Cirurgias","type":"textarea"},
  {"id":"gravidez","label":"Gravidez ou pós-parto","type":"yesno"},
  {"id":"cardio","label":"Problemas cardíacos ou de tensão arterial","type":"yesno"},
  {"id":"experiencia","label":"Experiência anterior de Pilates","type":"choice","options":["Nenhuma","Alguma","Regular"]},
  {"id":"restricoes","label":"Movimentos a evitar","type":"textarea"}
]', 1);
