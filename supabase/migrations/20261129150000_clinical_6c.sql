-- =============================================================================
-- Fase 6C — Ficha clínica: exercícios partilhados no portal (+ modelo de
-- reavaliação com medidas em número, para o gráfico de evolução).
--
-- Mesmas regras: planos no esquema `clinical` (fechado), acesso só por funções,
-- leituras registadas, nada se apaga (um plano termina; não desaparece).
-- =============================================================================

-- Biblioteca de exercícios (não são dados de saúde): a equipa clínica cria e usa.
create table public.exercises (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (length(btrim(name)) between 2 and 120),
  instructions  text check (length(instructions) <= 3000),
  video_url     text check (video_url ~ '^https://[^\s]{4,500}$'),
  discipline_id text references public.disciplines (id),
  is_active     boolean not null default true,
  created_by    uuid references public.staff_members (id) default rls.current_staff_id(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create unique index exercises_name_key on public.exercises (lower(name));
create trigger exercises_updated_at before update on public.exercises
  for each row execute function private.set_updated_at();
alter table public.exercises enable row level security;
create policy exercises_select on public.exercises
  for select to authenticated using (rls.is_staff());
create policy exercises_insert on public.exercises
  for insert to authenticated with check (rls.has_permission('clinical.access'));
create policy exercises_update on public.exercises
  for update to authenticated
  using (rls.has_permission('clinical.access'))
  with check (rls.has_permission('clinical.access'));
select audit.track('public.exercises');

-- Planos de exercícios de um utente.
create table clinical.exercise_plans (
  id            uuid primary key default gen_random_uuid(),
  client_id     uuid not null references public.clients (id),
  episode_id    uuid references clinical.episodes (id),
  discipline_id text not null references public.disciplines (id),
  title         text not null check (length(btrim(title)) between 2 and 120),
  notes         text check (length(notes) <= 3000),
  created_by    uuid not null references public.staff_members (id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  ended_at      timestamptz,
  ended_by      uuid references public.staff_members (id)
);
create index clinical_exercise_plans_client_idx on clinical.exercise_plans (client_id);

create table clinical.exercise_plan_items (
  id           uuid primary key default gen_random_uuid(),
  plan_id      uuid not null references clinical.exercise_plans (id),
  sort         smallint not null default 0,
  exercise_id  uuid references public.exercises (id),
  -- Cópia do exercício no momento (mudar a biblioteca não muda o plano).
  name         text not null check (length(btrim(name)) between 2 and 120),
  instructions text check (length(instructions) <= 3000),
  video_url    text check (video_url ~ '^https://[^\s]{4,500}$'),
  sets         smallint check (sets between 1 and 20),
  reps         smallint check (reps between 1 and 200),
  hold_seconds smallint check (hold_seconds between 1 and 600),
  frequency    text check (length(frequency) <= 80),
  notes        text check (length(notes) <= 500),
  removed_at   timestamptz
);
create index clinical_exercise_plan_items_plan_idx on clinical.exercise_plan_items (plan_id);

do $$
declare t text;
begin
  foreach t in array array['exercise_plans', 'exercise_plan_items'] loop
    execute format('alter table clinical.%I enable row level security', t);
    execute format('create trigger %I before delete on clinical.%I
                    for each row execute function private.clinical_no_delete()',
                   t || '_no_delete', t);
    perform audit.track('clinical.' || t);
  end loop;
end $$;

-- Itens de um plano em JSON (os retirados não aparecem).
create function private.exercise_plan_items_json(p_plan uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', i.id, 'exercise_id', i.exercise_id, 'name', i.name,
           'instructions', i.instructions, 'video_url', i.video_url, 'sets', i.sets,
           'reps', i.reps, 'hold_seconds', i.hold_seconds, 'frequency', i.frequency,
           'notes', i.notes) order by i.sort, i.name), '[]'::jsonb)
    from clinical.exercise_plan_items i
   where i.plan_id = p_plan and i.removed_at is null;
$$;
revoke all on function private.exercise_plan_items_json(uuid) from public, anon, authenticated;

-- Equipa: planos do utente (o que esta pessoa pode ver). Registado.
create function public.clinical_exercise_plans(p_client uuid)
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
  perform audit.record_view('clinical', 'exercise_plans', p_client::text);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', p.id, 'episode_id', p.episode_id, 'discipline_id', p.discipline_id,
             'title', p.title, 'notes', p.notes, 'author', m.display_name,
             'created_at', p.created_at, 'updated_at', p.updated_at, 'ended_at', p.ended_at,
             'items', private.exercise_plan_items_json(p.id))
           order by (p.ended_at is null) desc, p.created_at desc)
      from clinical.exercise_plans p
      join public.staff_members m on m.id = p.created_by
     where p.client_id = p_client
       and private.clinical_can_see(v_me, p_client, p.discipline_id)), '[]'::jsonb);
end;
$$;

-- Criar (p_id null) ou atualizar um plano. Os itens enviados substituem os atuais
-- (os antigos ficam marcados como retirados, nunca apagados).
-- p_items: [{exercise_id?, name, instructions?, video_url?, sets?, reps?, hold_seconds?, frequency?, notes?}]
create function public.clinical_exercise_plan_save(
  p_id uuid, p_client uuid, p_episode uuid, p_discipline text, p_title text, p_notes text,
  p_items jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.clinical_me();
  p clinical.exercise_plans%rowtype;
  v_id uuid;
  it jsonb;
  n int := 0;
begin
  if p_id is not null then
    select * into p from clinical.exercise_plans where id = p_id;
    if p.id is null then raise exception 'plano não encontrado' using errcode = 'no_data_found'; end if;
    if p.ended_at is not null then
      perform private.clinical_error('plan_ended', 'Este plano já terminou. Cria um novo.');
    end if;
    p_client := p.client_id;
    p_discipline := p.discipline_id;
  end if;
  perform private.clinical_check_write(v_me, p_client, p_discipline);
  if p_episode is not null and not exists (
       select 1 from clinical.episodes
        where id = p_episode and client_id = p_client and discipline_id = p_discipline) then
    perform private.clinical_error('episode_mismatch', 'O acompanhamento não é deste utente/especialidade.');
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0
     or jsonb_array_length(p_items) > 30 then
    perform private.clinical_error('plan_items', 'O plano precisa de 1 a 30 exercícios.');
  end if;

  if p_id is null then
    insert into clinical.exercise_plans (client_id, episode_id, discipline_id, title, notes, created_by)
    values (p_client, p_episode, p_discipline, btrim(p_title), nullif(btrim(coalesce(p_notes, '')), ''), v_me)
    returning id into v_id;
  else
    update clinical.exercise_plans
       set episode_id = p_episode, title = btrim(p_title),
           notes = nullif(btrim(coalesce(p_notes, '')), ''), updated_at = now()
     where id = p_id;
    update clinical.exercise_plan_items set removed_at = now()
     where plan_id = p_id and removed_at is null;
    v_id := p_id;
  end if;

  for it in select * from jsonb_array_elements(p_items) loop
    n := n + 1;
    insert into clinical.exercise_plan_items
      (plan_id, sort, exercise_id, name, instructions, video_url, sets, reps, hold_seconds,
       frequency, notes)
    values (v_id, n, nullif(it ->> 'exercise_id', '')::uuid, btrim(it ->> 'name'),
            nullif(btrim(coalesce(it ->> 'instructions', '')), ''),
            nullif(btrim(coalesce(it ->> 'video_url', '')), ''),
            (it ->> 'sets')::smallint, (it ->> 'reps')::smallint,
            (it ->> 'hold_seconds')::smallint,
            nullif(btrim(coalesce(it ->> 'frequency', '')), ''),
            nullif(btrim(coalesce(it ->> 'notes', '')), ''));
  end loop;
  return v_id;
end;
$$;

create function public.clinical_exercise_plan_end(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.clinical_me();
  p clinical.exercise_plans%rowtype;
begin
  select * into p from clinical.exercise_plans where id = p_id;
  if p.id is null then raise exception 'plano não encontrado' using errcode = 'no_data_found'; end if;
  perform private.clinical_check_write(v_me, p.client_id, p.discipline_id);
  update clinical.exercise_plans set ended_at = now(), ended_by = v_me
   where id = p_id and ended_at is null;
end;
$$;

-- Portal: os planos ativos do próprio cliente.
create function public.portal_exercise_plans()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', p.id, 'title', p.title, 'notes', p.notes, 'professional', m.display_name,
           'updated_at', p.updated_at, 'items', private.exercise_plan_items_json(p.id))
         order by p.created_at desc), '[]'::jsonb)
    from clinical.exercise_plans p
    join public.staff_members m on m.id = p.created_by
   where p.client_id = private.current_client_id()
     and p.ended_at is null;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'public.clinical_exercise_plans(uuid)',
    'public.clinical_exercise_plan_save(uuid, uuid, uuid, text, text, text, jsonb)',
    'public.clinical_exercise_plan_end(uuid)',
    'public.portal_exercise_plans()'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;

-- Modelo de reavaliação com medidas em número (aparecem no gráfico de evolução).
insert into public.clinical_templates (discipline_id, kind, name, fields, sort) values
('physio', 'reassessment', 'Reavaliação — Fisioterapia', '[
  {"id":"amplitude","label":"Amplitude do movimento principal","type":"number","unit":"graus"},
  {"id":"forca","label":"Força muscular (escala 0–5)","type":"number","unit":"/5"},
  {"id":"funcional","label":"Escala funcional","type":"number","unit":"pontos"},
  {"id":"evolucao","label":"Evolução desde a última avaliação","type":"textarea"},
  {"id":"plano","label":"Ajustes ao plano","type":"textarea"}
]', 4);

-- Alguns exercícios de partida (a equipa acrescenta os seus).
insert into public.exercises (name, instructions, discipline_id, created_by) values
('Ponte (glúteos)', 'Deitado de costas, joelhos fletidos e pés apoiados. Contrair os glúteos e elevar a bacia até alinhar com as coxas. Descer devagar.', 'physio', null),
('Gato-camelo', 'Em quatro apoios, arredondar as costas (olhar para o umbigo) e depois afundar devagar (olhar em frente). Movimento lento e sem dor.', 'physio', null),
('Alongamento dos isquiotibiais', 'Deitado de costas, elevar uma perna esticada com a ajuda de uma toalha até sentir alongamento atrás da coxa. Manter sem dor.', 'physio', null),
('Agachamento parcial', 'Pés à largura dos ombros, descer como para sentar numa cadeira até onde for confortável, joelhos alinhados com os pés. Subir devagar.', 'physio', null);
