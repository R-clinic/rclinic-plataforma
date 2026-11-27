-- Tarefa automática do Pilates: agendada e capaz de criar as aulas sozinha.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

select is((select schedule from cron.job where jobname = 'pilates-manutencao'), '*/15 * * * *',
  'tarefa agendada de 15 em 15 minutos');

-- Turma nova sem aulas → a tarefa cria-as.
insert into public.services (id, discipline_id, name, duration_min) values
  ('5e105000-0000-0000-0000-000000000001', 'pilates', 'Pilates cron', 50);
insert into public.staff_members (id, full_name, display_name, email, role_id) values
  ('51050000-0000-0000-0000-000000000001', 'Inst Cron', 'IC', 'ic@cron.pt', 'pilates_instructor');
insert into public.staff_services (staff_id, service_id) values
  ('51050000-0000-0000-0000-000000000001', '5e105000-0000-0000-0000-000000000001');
insert into public.resources (id, name, type, capacity) values
  ('4e105000-0000-0000-0000-000000000001', 'Estúdio Cron', 'studio', 4);
insert into public.class_templates (id, name, service_id, staff_id, resource_id, weekday, start_time, duration_min, capacity)
values ('ce105000-0000-0000-0000-000000000001', 'Cron', '5e105000-0000-0000-0000-000000000001',
        '51050000-0000-0000-0000-000000000001', '4e105000-0000-0000-0000-000000000001', 3, '07:00', 50, 4);
select is((select count(*)::int from public.class_sessions where template_id = 'ce105000-0000-0000-0000-000000000001'),
  0, 'antes: sem aulas');
select lives_ok($$ select private.pilates_maintenance() $$, 'a tarefa corre');
select ok((select count(*) from public.class_sessions where template_id = 'ce105000-0000-0000-0000-000000000001') >= 8,
  'depois: 8 semanas de aulas');

select * from finish();
rollback;
