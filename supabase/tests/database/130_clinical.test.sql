-- Ficha clínica: quem acompanha vê e escreve; os outros só com motivo (e só leem);
-- psicologia reservada; 24 h para corrigir; nada se apaga; tudo registado.
begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

insert into auth.users (id, email) values
  ('a1300000-0000-0000-0000-00000000000a', 'fisio.a@cli.pt'),
  ('a1300000-0000-0000-0000-00000000000b', 'fisio.b@cli.pt'),
  ('a1300000-0000-0000-0000-00000000000c', 'psi@cli.pt'),
  ('a1300000-0000-0000-0000-00000000000d', 'rec@cli.pt'),
  ('a1300000-0000-0000-0000-00000000000e', 'adm@cli.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('51300000-0000-0000-0000-00000000000a', 'a1300000-0000-0000-0000-00000000000a', 'Fisio A', 'FisioA', 'fisio.a@cli.pt', 'clinician'),
  ('51300000-0000-0000-0000-00000000000b', 'a1300000-0000-0000-0000-00000000000b', 'Fisio B', 'FisioB', 'fisio.b@cli.pt', 'clinician'),
  ('51300000-0000-0000-0000-00000000000c', 'a1300000-0000-0000-0000-00000000000c', 'Psi C', 'PsiC', 'psi@cli.pt', 'clinician'),
  ('51300000-0000-0000-0000-00000000000d', 'a1300000-0000-0000-0000-00000000000d', 'Rec D', 'RecD', 'rec@cli.pt', 'reception'),
  ('51300000-0000-0000-0000-00000000000e', 'a1300000-0000-0000-0000-00000000000e', 'Adm E', 'AdmE', 'adm@cli.pt', 'admin');
insert into public.staff_disciplines (staff_id, discipline_id) values
  ('51300000-0000-0000-0000-00000000000a', 'physio'),
  ('51300000-0000-0000-0000-00000000000b', 'physio'),
  ('51300000-0000-0000-0000-00000000000c', 'psychology'),
  ('51300000-0000-0000-0000-00000000000e', 'physio');
insert into public.services (id, discipline_id, name, duration_min) values
  ('5e130000-0000-0000-0000-000000000001', 'physio', 'Fisio Cli', 45),
  ('5e130000-0000-0000-0000-000000000002', 'psychology', 'Psi Cli', 50);
insert into public.clients (id, full_name) values ('c1300000-0000-0000-0000-000000000001', 'Utente Clínico');
insert into public.staff_services (staff_id, service_id) values
  ('51300000-0000-0000-0000-00000000000a', '5e130000-0000-0000-0000-000000000001'),
  ('51300000-0000-0000-0000-00000000000c', '5e130000-0000-0000-0000-000000000002')
on conflict do nothing;
-- A (fisio) e C (psicóloga) acompanham por terem marcações; B e o administrador não.
insert into public.appointments (client_id, service_id, staff_id, starts_at, ends_at, allow_outside_hours, allow_overlap)
values
  ('c1300000-0000-0000-0000-000000000001', '5e130000-0000-0000-0000-000000000001', '51300000-0000-0000-0000-00000000000a',
   '2031-05-05 09:00 Europe/Lisbon', '2031-05-05 09:45 Europe/Lisbon', true, true),
  ('c1300000-0000-0000-0000-000000000001', '5e130000-0000-0000-0000-000000000002', '51300000-0000-0000-0000-00000000000c',
   '2031-05-05 11:00 Europe/Lisbon', '2031-05-05 11:50 Europe/Lisbon', true, true);

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;
create temp table ids (k text primary key, v uuid);
grant all on ids to authenticated;

-- ---------------------------------------------------------------- Fisio A
select pg_temp.act_as('a1300000-0000-0000-0000-00000000000a');
set local role authenticated;
select ok((public.clinical_access('c1300000-0000-0000-0000-000000000001') ->> 'follows')::boolean,
  'quem tem marcação acompanha');
insert into ids values ('ep', public.clinical_open_episode('c1300000-0000-0000-0000-000000000001', 'physio', 'Lombalgia'));
insert into ids values ('e1', public.clinical_save_entry(null, 'c1300000-0000-0000-0000-000000000001',
  (select v from ids where k = 'ep'), 'physio', 'assessment', null, 'Avaliação',
  '{"answers":{"queixa":"dor lombar"}}', 'Dor ao fletir', 6::smallint,
  '[{"view":"back","x":50,"y":55,"label":"L4"}]'));
select lives_ok($$ select public.clinical_save_entry((select v from ids where k = 'e1'), null, null, null,
  'assessment', null, 'Avaliação', '{}', 'Dor ao fletir e rodar', 5::smallint, '[]') $$,
  'o autor corrige nas primeiras 24 h');
select throws_ok($$ select public.clinical_save_entry(null, 'c1300000-0000-0000-0000-000000000001', null,
  'psychology', 'note', null, null, '{}', 'x', null, '[]') $$, '23514', null,
  'só escreve registos da sua especialidade');
select lives_ok($$ select public.clinical_add_alert('c1300000-0000-0000-0000-000000000001', 'allergy', 'Alergia ao látex') $$,
  'acrescenta um alerta');
select throws_ok($$ select * from clinical.entries $$, '42501', null, 'tabelas clínicas fechadas à API');
reset role;

-- Passadas 24 h o registo fecha: só acrescentos.
update clinical.entries set created_at = now() - interval '25 hours' where id = (select v from ids where k = 'e1');
select pg_temp.act_as('a1300000-0000-0000-0000-00000000000a');
set local role authenticated;
select throws_ok($$ select public.clinical_save_entry((select v from ids where k = 'e1'), null, null, null,
  'assessment', null, null, '{}', 'mudar depois', null, '[]') $$, '23514', null, 'depois de 24 h não se muda');
select lives_ok($$ select public.clinical_add_addendum((select v from ids where k = 'e1'), 'Correção: L5, não L4') $$,
  'correção como acrescento');
select is((select jsonb_array_length(r -> 'entries' -> 0 -> 'addenda')
             from (select public.clinical_record('c1300000-0000-0000-0000-000000000001') r) s), 1,
  'o acrescento aparece junto do original');
reset role;

-- ---------------------------------------------------------------- Psicóloga C
select pg_temp.act_as('a1300000-0000-0000-0000-00000000000c');
set local role authenticated;
insert into ids values ('psi', public.clinical_save_entry(null, 'c1300000-0000-0000-0000-000000000001', null,
  'psychology', 'session', null, null, '{}', 'Nota reservada', null, '[]'));
select is((select count(*)::int from jsonb_array_elements(
             public.clinical_record('c1300000-0000-0000-0000-000000000001') -> 'entries') x
            where x ->> 'discipline_id' = 'psychology'), 1, 'a psicóloga vê o seu registo');
select is((select count(*)::int from jsonb_array_elements(
             public.clinical_record('c1300000-0000-0000-0000-000000000001') -> 'entries') x
            where x ->> 'discipline_id' = 'physio'), 1, 'e também os de fisioterapia de quem acompanha');
reset role;

select pg_temp.act_as('a1300000-0000-0000-0000-00000000000a');
set local role authenticated;
select is((select count(*)::int from jsonb_array_elements(
             public.clinical_record('c1300000-0000-0000-0000-000000000001') -> 'entries') x
            where x ->> 'discipline_id' = 'psychology'), 0, 'o fisioterapeuta não vê a psicologia');
select throws_ok($$ select public.clinical_authorize('c1300000-0000-0000-0000-000000000001', 'psychology',
  '51300000-0000-0000-0000-00000000000a', true) $$, '23514', null, 'só quem é de psicologia autoriza');
reset role;

-- A psicóloga autoriza o fisioterapeuta A.
select pg_temp.act_as('a1300000-0000-0000-0000-00000000000c');
set local role authenticated;
select lives_ok($$ select public.clinical_authorize('c1300000-0000-0000-0000-000000000001', 'psychology',
  '51300000-0000-0000-0000-00000000000a', true) $$, 'a psicóloga autoriza um colega');
reset role;
select pg_temp.act_as('a1300000-0000-0000-0000-00000000000a');
set local role authenticated;
select is((select count(*)::int from jsonb_array_elements(
             public.clinical_record('c1300000-0000-0000-0000-000000000001') -> 'entries') x
            where x ->> 'discipline_id' = 'psychology'), 1, 'autorizado, passa a ver');
reset role;
select pg_temp.act_as('a1300000-0000-0000-0000-00000000000c');
set local role authenticated;
select public.clinical_authorize('c1300000-0000-0000-0000-000000000001', 'psychology',
  '51300000-0000-0000-0000-00000000000a', false);
reset role;
select pg_temp.act_as('a1300000-0000-0000-0000-00000000000a');
set local role authenticated;
select is((select count(*)::int from jsonb_array_elements(
             public.clinical_record('c1300000-0000-0000-0000-000000000001') -> 'entries') x
            where x ->> 'discipline_id' = 'psychology'), 0, 'autorização retirada, deixa de ver');
reset role;

-- ---------------------------------------------------------------- Fisio B (não acompanha)
select pg_temp.act_as('a1300000-0000-0000-0000-00000000000b');
set local role authenticated;
select throws_ok($$ select public.clinical_record('c1300000-0000-0000-0000-000000000001') $$, '42501', null,
  'quem não acompanha não abre');
select throws_ok($$ select public.clinical_open_with_reason('c1300000-0000-0000-0000-000000000001', 'x') $$,
  '23514', null, 'motivo obrigatório');
select lives_ok($$ select public.clinical_open_with_reason('c1300000-0000-0000-0000-000000000001',
  'Substituição da colega A') $$, 'abre com motivo');
select ok(not (public.clinical_record('c1300000-0000-0000-0000-000000000001') ->> 'can_write')::boolean,
  'com motivo só lê');
select throws_ok($$ select public.clinical_add_alert('c1300000-0000-0000-0000-000000000001', 'other', 'tentativa') $$,
  '42501', null, 'com motivo não escreve');
reset role;

-- ---------------------------------------------------------------- Administrador (não acompanha)
select pg_temp.act_as('a1300000-0000-0000-0000-00000000000e');
set local role authenticated;
select public.clinical_open_with_reason('c1300000-0000-0000-0000-000000000001', 'Revisão de qualidade');
select is((select count(*)::int from jsonb_array_elements(
             public.clinical_record('c1300000-0000-0000-0000-000000000001') -> 'entries') x
            where x ->> 'discipline_id' = 'psychology'), 0, 'o motivo não abre a psicologia (nem ao administrador)');
reset role;

-- ---------------------------------------------------------------- Receção
select pg_temp.act_as('a1300000-0000-0000-0000-00000000000d');
set local role authenticated;
select ok(not (public.clinical_access('c1300000-0000-0000-0000-000000000001') ->> 'allowed')::boolean,
  'a receção não tem acesso clínico');
select throws_ok($$ select public.clinical_open_with_reason('c1300000-0000-0000-0000-000000000001',
  'curiosidade da receção') $$, '42501', null, 'a receção nem com motivo');
reset role;

-- ---------------------------------------------------------------- Registo e conservação
select ok((select count(*) from audit.log where table_schema = 'clinical' and table_name = 'record'
            and action = 'VIEW' and record_id = 'c1300000-0000-0000-0000-000000000001') >= 5,
  'cada abertura da ficha fica registada');
select ok((select count(*) from clinical.access_grants
            where client_id = 'c1300000-0000-0000-0000-000000000001' and reason = 'Substituição da colega A') = 1,
  'o motivo fica guardado');
select throws_ok($$ delete from clinical.entries where id = (select v from ids where k = 'e1') $$,
  '42501', null, 'os registos clínicos não se apagam');
select ok(not has_schema_privilege('authenticated', 'clinical', 'usage'), 'esquema clínico fechado');

select * from finish();
rollback;
