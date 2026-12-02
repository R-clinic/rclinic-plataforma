-- Ficha clínica 6C: planos de exercícios (equipa e portal) e biblioteca.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into auth.users (id, email, email_confirmed_at) values
  ('a1400000-0000-0000-0000-00000000000a', 'fisio@6c.pt', now()),
  ('a1400000-0000-0000-0000-00000000000b', 'outro@6c.pt', now()),
  ('a1400000-0000-0000-0000-00000000000d', 'rec@6c.pt', now()),
  ('a1400000-0000-0000-0000-00000000000f', 'utente@6c.pt', now()),
  ('a1400000-0000-0000-0000-00000000000e', 'outrout@6c.pt', now());
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('51400000-0000-0000-0000-00000000000a', 'a1400000-0000-0000-0000-00000000000a', 'Fisio Seis C', 'Fisio6C', 'fisio@6c.pt', 'clinician'),
  ('51400000-0000-0000-0000-00000000000b', 'a1400000-0000-0000-0000-00000000000b', 'Outro Seis C', 'Outro6C', 'outro@6c.pt', 'clinician'),
  ('51400000-0000-0000-0000-00000000000d', 'a1400000-0000-0000-0000-00000000000d', 'Rec Seis C', 'Rec6C', 'rec@6c.pt', 'reception');
insert into public.staff_disciplines (staff_id, discipline_id) values
  ('51400000-0000-0000-0000-00000000000a', 'physio'),
  ('51400000-0000-0000-0000-00000000000b', 'physio');
insert into public.services (id, discipline_id, name, duration_min) values
  ('5e140000-0000-0000-0000-000000000001', 'physio', 'Fisio 6C', 45);
insert into public.staff_services (staff_id, service_id) values
  ('51400000-0000-0000-0000-00000000000a', '5e140000-0000-0000-0000-000000000001')
on conflict do nothing;
insert into public.clients (id, full_name, user_id) values
  ('c1400000-0000-0000-0000-000000000001', 'Utente Seis C', 'a1400000-0000-0000-0000-00000000000f'),
  ('c1400000-0000-0000-0000-000000000002', 'Outro Utente', 'a1400000-0000-0000-0000-00000000000e');
insert into public.appointments (client_id, service_id, staff_id, starts_at, ends_at, allow_outside_hours, allow_overlap)
values ('c1400000-0000-0000-0000-000000000001', '5e140000-0000-0000-0000-000000000001',
        '51400000-0000-0000-0000-00000000000a', now() - interval '1 day',
        now() - interval '1 day' + interval '45 minutes', true, true);

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;
create temp table ids (k text primary key, v uuid);
grant all on ids to authenticated;

select pg_temp.act_as('a1400000-0000-0000-0000-00000000000a');
set local role authenticated;
select ok((select count(*) from public.exercises) >= 4, 'a equipa vê a biblioteca de exercícios');
select lives_ok($$ insert into public.exercises (name, instructions) values ('Prancha 6C', 'Apoio nos antebraços.') $$,
  'o fisioterapeuta acrescenta à biblioteca');
insert into ids values ('plan', public.clinical_exercise_plan_save(null, 'c1400000-0000-0000-0000-000000000001', null,
  'physio', 'Plano lombar', 'Todos os dias', '[{"name":"Ponte (glúteos)","sets":3,"reps":10},{"name":"Gato-camelo","reps":8,"frequency":"2x/dia"}]'));
select is((select jsonb_array_length(public.clinical_exercise_plans('c1400000-0000-0000-0000-000000000001') -> 0 -> 'items')),
  2, 'plano com dois exercícios');
select lives_ok($$ select public.clinical_exercise_plan_save((select v from ids where k = 'plan'), null, null, null,
  'Plano lombar', 'Todos os dias', '[{"name":"Ponte (glúteos)","sets":3,"reps":12}]') $$, 'atualizar o plano');
select is((select (public.clinical_exercise_plans('c1400000-0000-0000-0000-000000000001') -> 0 -> 'items' -> 0 ->> 'reps')::int),
  12, 'os itens novos substituem os antigos');
select throws_ok($$ select public.clinical_exercise_plan_save(null, 'c1400000-0000-0000-0000-000000000001', null,
  'physio', 'Vazio', null, '[]') $$, '23514', null, 'um plano precisa de exercícios');
reset role;
select ok((select count(*) from clinical.exercise_plan_items
            where plan_id = (select v from ids where k = 'plan') and removed_at is not null) = 2,
  'os itens antigos ficam guardados como retirados');

-- Portal: o próprio vê o plano ativo; outro cliente não.
select pg_temp.act_as('a1400000-0000-0000-0000-00000000000f');
set local role authenticated;
select is((select jsonb_array_length(public.portal_exercise_plans())), 1, 'o utente vê o seu plano no portal');
reset role;
select pg_temp.act_as('a1400000-0000-0000-0000-00000000000e');
set local role authenticated;
select is((select jsonb_array_length(public.portal_exercise_plans())), 0, 'outro cliente não vê planos alheios');
reset role;

-- Quem não acompanha não cria planos; a receção não abre.
select pg_temp.act_as('a1400000-0000-0000-0000-00000000000b');
set local role authenticated;
select throws_ok($$ select public.clinical_exercise_plan_save(null, 'c1400000-0000-0000-0000-000000000001', null,
  'physio', 'Tentativa', null, '[{"name":"X x"}]') $$, '42501', null, 'quem não acompanha não cria planos');
reset role;
select pg_temp.act_as('a1400000-0000-0000-0000-00000000000d');
set local role authenticated;
select throws_ok($$ select public.clinical_exercise_plans('c1400000-0000-0000-0000-000000000001') $$, '42501', null,
  'a receção não vê planos');
reset role;

-- Terminar: deixa de aparecer no portal.
select pg_temp.act_as('a1400000-0000-0000-0000-00000000000a');
set local role authenticated;
select public.clinical_exercise_plan_end((select v from ids where k = 'plan'));
reset role;
select pg_temp.act_as('a1400000-0000-0000-0000-00000000000f');
set local role authenticated;
select is((select jsonb_array_length(public.portal_exercise_plans())), 0, 'plano terminado sai do portal');
reset role;

select * from finish();
rollback;
