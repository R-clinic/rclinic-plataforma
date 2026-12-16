-- =============================================================================
-- Dados de EXEMPLO para desenvolvimento local (npm run db:reset).
-- Fictícios. Nunca são aplicados ao staging nem à produção.
-- =============================================================================

-- Feriados: localmente não se fecham sozinhos (os testes marcam para "hoje", que pode ser feriado).
update public.closure_settings set auto_national_holidays = false;
delete from public.clinic_closures where holiday;

-- Equipa (sem conta de acesso; as contas criam-se pelos convites)
insert into public.staff_members (id, full_name, display_name, email, role_id, calendar_color, has_agenda, agenda_sort) values
  ('00000000-0000-4000-a000-000000000001', 'Rodrigo Paiva',   'Rodrigo', 'rodrigo@exemplo.pt', 'admin',              '#1f5fa8', true,  1),
  ('00000000-0000-4000-a000-000000000002', 'Marta Exemplo',   'Marta',   'marta@exemplo.pt',   'clinician',          '#2f7d5b', true,  2),
  ('00000000-0000-4000-a000-000000000003', 'Inês Exemplo',    'Inês',    'ines@exemplo.pt',    'clinician',          '#b5476b', true,  3),
  ('00000000-0000-4000-a000-000000000004', 'João Exemplo',    'João',    'joao@exemplo.pt',    'clinician',          '#6b4fa0', true,  4),
  ('00000000-0000-4000-a000-000000000005', 'Carla Exemplo',   'Carla',   'carla@exemplo.pt',   'clinician',          '#c2571a', true,  5),
  ('00000000-0000-4000-a000-000000000006', 'Sofia Exemplo',   'Sofia',   'sofia@exemplo.pt',   'pilates_instructor', '#8a6410', true,  6),
  ('00000000-0000-4000-a000-000000000007', 'Joana Exemplo',   'Joana',   'joana@exemplo.pt',   'reception',          '#4a5b6b', false, 0);

insert into public.staff_disciplines (staff_id, discipline_id) values
  ('00000000-0000-4000-a000-000000000001', 'physio'),
  ('00000000-0000-4000-a000-000000000002', 'physio'),
  ('00000000-0000-4000-a000-000000000003', 'speech'),
  ('00000000-0000-4000-a000-000000000004', 'psychology'),
  ('00000000-0000-4000-a000-000000000005', 'nutrition'),
  ('00000000-0000-4000-a000-000000000006', 'pilates');

-- Serviços de exemplo (preços fictícios)
insert into public.services (id, discipline_id, name, duration_min, price_cents, max_parallel, online_booking, requires_confirmation) values
  ('00000000-0000-4000-b000-000000000001', 'physio',     'Fisioterapia — primeira consulta', 60, 0, 1, 'everyone',         true),
  ('00000000-0000-4000-b000-000000000002', 'physio',     'Fisioterapia — seguimento',        45, 0, 1, 'existing_clients', false),
  ('00000000-0000-4000-b000-000000000003', 'physio',     'Fisioterapia — ginásio',           45, 0, 2, 'staff_only',       false),
  ('00000000-0000-4000-b000-000000000004', 'speech',     'Terapia da fala',                  45, 0, 1, 'existing_clients', false),
  ('00000000-0000-4000-b000-000000000005', 'psychology', 'Psicologia',                       60, 0, 1, 'existing_clients', false),
  ('00000000-0000-4000-b000-000000000006', 'nutrition',  'Nutrição',                         60, 0, 1, 'existing_clients', false),
  ('00000000-0000-4000-b000-000000000007', 'pilates',    'Pilates — aula de grupo',          50, 0, 1, 'staff_only',       false);

insert into public.service_resources (service_id, resource_id)
select s.id, r.id
  from public.services s
  join public.resources r on
       (s.name like 'Fisioterapia — %' and s.name <> 'Fisioterapia — ginásio' and r.name in ('Gabinete 1', 'Gabinete 2', 'Gabinete 3'))
    or (s.name = 'Fisioterapia — ginásio' and r.name = 'Ginásio')
    or (s.name = 'Terapia da fala' and r.name = 'Gabinete 4')
    or (s.name = 'Psicologia' and r.name = 'Gabinete 5')
    or (s.name = 'Nutrição' and r.name = 'Gabinete 6')
    or (s.name = 'Pilates — aula de grupo' and r.name in ('Estúdio A', 'Estúdio B'));

insert into public.staff_services (staff_id, service_id)
select st.id, sv.id
  from public.staff_members st
  join public.staff_disciplines sd on sd.staff_id = st.id
  join public.services sv on sv.discipline_id = sd.discipline_id;

-- Gabinete preferido
insert into public.staff_resource_preferences (staff_id, resource_id, rank)
select '00000000-0000-4000-a000-000000000001'::uuid, id, 1 from public.resources where name = 'Gabinete 1'
union all
select '00000000-0000-4000-a000-000000000002'::uuid, id, 1 from public.resources where name = 'Gabinete 2';

-- Horário: segunda a sexta 08:00–20:00, sábado 08:00–13:00
insert into public.working_hours (staff_id, weekday, start_time, end_time)
select s.id, d, '08:00', case when d = 6 then time '13:00' else time '20:00' end
  from public.staff_members s, generate_series(1, 6) d
 where s.role_id <> 'reception';

-- Clientes fictícios
insert into public.clients (id, full_name, phone_e164, email, agenda_note, source) values
  ('00000000-0000-4000-c000-000000000001', 'Ana Martins',     '+351910000001', 'ana@exemplo.pt',    'Prefere contacto por telefone', 'Instagram'),
  ('00000000-0000-4000-c000-000000000002', 'Carlos Ferreira', '+351910000002', 'carlos@exemplo.pt', null, 'Recomendação'),
  ('00000000-0000-4000-c000-000000000003', 'Rita Lopes',      '+351910000003', null,                null, 'Site'),
  ('00000000-0000-4000-c000-000000000004', 'Tomás Martins',   null,            null,                'Vem com a mãe (Ana)', null),
  ('00000000-0000-4000-c000-000000000005', 'Paula Reis',      '+351910000005', 'paula@exemplo.pt',  null, null);

-- Algumas marcações nesta semana (segunda a sexta), relativas à data de hoje
with week as (
  select (date_trunc('week', (now() at time zone 'Europe/Lisbon')))::date as monday
),
slots (staff, service, room, client, day_offset, start_time, minutes) as (values
  ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-b000-000000000002', 'Gabinete 1', '00000000-0000-4000-c000-000000000001', 0, time '09:00', 45),
  ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-b000-000000000001', 'Gabinete 1', '00000000-0000-4000-c000-000000000003', 0, time '10:00', 60),
  ('00000000-0000-4000-a000-000000000002', '00000000-0000-4000-b000-000000000003', 'Ginásio',    '00000000-0000-4000-c000-000000000002', 0, time '09:00', 45),
  ('00000000-0000-4000-a000-000000000002', '00000000-0000-4000-b000-000000000003', 'Ginásio',    '00000000-0000-4000-c000-000000000005', 0, time '09:15', 45),
  ('00000000-0000-4000-a000-000000000003', '00000000-0000-4000-b000-000000000004', 'Gabinete 4', '00000000-0000-4000-c000-000000000004', 1, time '17:00', 45),
  ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-b000-000000000002', 'Gabinete 1', '00000000-0000-4000-c000-000000000001', 2, time '09:00', 45),
  ('00000000-0000-4000-a000-000000000004', '00000000-0000-4000-b000-000000000005', 'Gabinete 5', '00000000-0000-4000-c000-000000000002', 3, time '14:00', 60),
  ('00000000-0000-4000-a000-000000000005', '00000000-0000-4000-b000-000000000006', 'Gabinete 6', '00000000-0000-4000-c000-000000000005', 4, time '11:00', 60)
)
insert into public.appointments (client_id, service_id, staff_id, resource_id, starts_at, ends_at, status)
select s.client::uuid, s.service::uuid, s.staff::uuid, r.id,
       ((w.monday + s.day_offset) + s.start_time) at time zone 'Europe/Lisbon',
       ((w.monday + s.day_offset) + s.start_time + make_interval(mins => s.minutes)) at time zone 'Europe/Lisbon',
       case when s.service = '00000000-0000-4000-b000-000000000001' then 'pending'::public.appointment_status else 'confirmed' end
  from slots s cross join week w
  join public.resources r on r.name = s.room;

-- Pilates: turmas de exemplo (as aulas geram-se ao abrir a página Pilates)
insert into public.class_templates (name, service_id, staff_id, resource_id, weekday, start_time, duration_min, capacity)
select v.name, '00000000-0000-4000-b000-000000000007', '00000000-0000-4000-a000-000000000006', r.id,
       v.weekday, v.start_time, 50, r.capacity
  from (values ('Pilates segunda 18h', 'Estúdio A', 1, time '18:00'),
               ('Pilates quarta 18h',  'Estúdio A', 3, time '18:00'),
               ('Pilates terça 9h',    'Estúdio B', 2, time '09:00')) v(name, room, weekday, start_time)
  join public.resources r on r.name = v.room;

-- Mensagens: localmente a tarefa automática não chama a rota de envio (seria a produção).
delete from private.app_config where key = 'messages_dispatch_url';
-- Faturas: o mesmo para a rota de emissão no Moloni.
delete from private.app_config where key = 'invoices_process_url';
