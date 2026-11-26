-- Equipa (RH): PIN, ponto, férias/faltas/baixas, comprovativos.
begin;
create extension if not exists pgtap with schema extensions;
select plan(39);

insert into auth.users (id, email) values
  ('a8000000-0000-0000-0000-000000000001', 'adm@hr.pt'),
  ('a8000000-0000-0000-0000-000000000002', 'rec@hr.pt'),
  ('a8000000-0000-0000-0000-000000000003', 'pro@hr.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('58000000-0000-0000-0000-000000000001', 'a8000000-0000-0000-0000-000000000001', 'Adm HR', 'Adm', 'adm@hr.pt', 'admin'),
  ('58000000-0000-0000-0000-000000000002', 'a8000000-0000-0000-0000-000000000002', 'Rec HR', 'Rec', 'rec@hr.pt', 'reception'),
  ('58000000-0000-0000-0000-000000000003', 'a8000000-0000-0000-0000-000000000003', 'Pro HR', 'Pro', 'pro@hr.pt', 'clinician');
insert into public.working_hours (staff_id, weekday, start_time, end_time)
select '58000000-0000-0000-0000-000000000003', w, '08:00', '20:00' from generate_series(1, 5) w;
insert into public.services (id, discipline_id, name, duration_min) values
  ('5e800000-0000-0000-0000-000000000001', 'physio', 'Serv HR', 45);
insert into public.staff_services values ('58000000-0000-0000-0000-000000000003', '5e800000-0000-0000-0000-000000000001');
insert into public.clients (id, full_name, phone_e164) values ('c8000000-0000-0000-0000-000000000001', 'Cliente HR', '+351910000080');

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;
create function pg_temp.as_system()
returns void language sql as $$ select set_config('request.jwt.claims', '', true); $$;

-- 1. Permissões ---------------------------------------------------------------
select pg_temp.act_as('a8000000-0000-0000-0000-000000000001');
set local role authenticated;
select ok('hr.sensitive' = any (public.my_permissions()), 'administrador tem hr.sensitive');
reset role;
select pg_temp.act_as('a8000000-0000-0000-0000-000000000002');
set local role authenticated;
select ok(not ('hr.manage' = any (public.my_permissions())), 'receção não gere RH por omissão');

-- 2. PIN -----------------------------------------------------------------------
select throws_ok($$ select public.set_my_pin('1111') $$, '23514', null, 'PIN todo igual: recusado');
select throws_ok($$ select public.set_my_pin('12ab') $$, '23514', null, 'PIN com letras: recusado');
select lives_ok($$ select public.set_my_pin('4821') $$, 'PIN válido gravado');
select throws_ok($$ select public.clock_punch('58000000-0000-0000-0000-000000000002', '4821', 'in', 'kiosk', null, null) $$,
  '42501', null, 'a equipa não chama a picagem diretamente (só o servidor)');
select throws_ok($$ insert into public.time_clock_events (staff_id, kind, source) values ('58000000-0000-0000-0000-000000000002', 'in', 'self') $$,
  '42501', null, 'nem escreve registos de ponto diretamente');
reset role;

-- 3. Picar (como o servidor) -----------------------------------------------------
set local role service_role;
select is(public.clock_punch('58000000-0000-0000-0000-000000000002', '0000', 'in', 'kiosk', null, null),
  null, 'PIN errado: não regista');
select isnt(public.clock_punch('58000000-0000-0000-0000-000000000002', '4821', 'in', 'kiosk', null, null),
  null, 'PIN certo: entrada registada');
select throws_ok($$ select public.clock_punch('58000000-0000-0000-0000-000000000002', '4821', 'out', 'kiosk', null, null) $$,
  '23514', 'Acabaste de picar. Espera um minuto.', 'duas picagens no mesmo minuto: recusado');
reset role;
-- Recuar a entrada 2 h (como se tivesse sido de manhã).
update public.time_clock_events set at = at - interval '2 hours' where staff_id = '58000000-0000-0000-0000-000000000002';
set local role service_role;
select throws_ok($$ select public.clock_punch('58000000-0000-0000-0000-000000000002', '4821', 'in', 'kiosk', null, null) $$,
  '23514', 'Este registo não segue o anterior (ex.: duas entradas seguidas).', 'duas entradas seguidas: recusado');
select isnt(public.clock_punch('58000000-0000-0000-0000-000000000002', '4821', 'break_start', 'kiosk', null, null),
  null, 'início de pausa depois da entrada');
reset role;

-- Bloqueio após 5 PINs errados
set local role service_role;
select public.clock_punch('58000000-0000-0000-0000-000000000002', '9999', 'break_end', 'kiosk', null, null) from generate_series(1, 5);
select throws_ok($$ select public.clock_punch('58000000-0000-0000-0000-000000000002', '4821', 'break_end', 'kiosk', null, null) $$,
  '23514', 'PIN bloqueado por tentativas erradas. Tenta daqui a 15 minutos.', '5 PINs errados: bloqueado');
reset role;
update private.staff_pins set locked_until = null, failed_attempts = 0;

-- Rede e localização obrigatórias
update public.hr_settings set require_network = true, allowed_ips = array['203.0.113.7'],
  require_location = true, clinic_lat = 40.55, clinic_lng = -8.68;
update public.time_clock_events set at = at - interval '2 hours' where staff_id = '58000000-0000-0000-0000-000000000002';
set local role service_role;
select throws_ok($$ select public.clock_punch('58000000-0000-0000-0000-000000000002', '4821', 'break_end', 'kiosk', true, false) $$,
  '23514', 'Só se pode picar ligado à rede da clínica.', 'fora da rede da clínica: recusado');
select throws_ok($$ select public.clock_punch('58000000-0000-0000-0000-000000000002', '4821', 'break_end', 'kiosk', false, true) $$,
  '23514', 'Não foi possível confirmar que estás na clínica (localização).', 'fora da clínica: recusado');
select isnt(public.clock_punch('58000000-0000-0000-0000-000000000002', '4821', 'break_end', 'kiosk', true, true),
  null, 'na rede e no local: registado');
reset role;
select is((select location_ok from public.time_clock_events where kind = 'break_end'), true,
  'guarda-se só "dentro" (nada de coordenadas)');
update public.hr_settings set require_network = false, require_location = false;

-- 4. Quem vê o quê; correções ----------------------------------------------------
select pg_temp.act_as('a8000000-0000-0000-0000-000000000003');
set local role authenticated;
select is((select count(*)::int from public.time_clock_events), 0, 'profissional não vê o ponto dos outros');
reset role;
select pg_temp.act_as('a8000000-0000-0000-0000-000000000002');
set local role authenticated;
select is((select count(*)::int from public.time_clock_events), 3, 'cada um vê o seu ponto');
select throws_ok($$ select public.clock_void((select id from public.time_clock_events limit 1), 'engano') $$,
  '42501', null, 'só quem gere corrige');
reset role;
select pg_temp.act_as('a8000000-0000-0000-0000-000000000001');
set local role authenticated;
select throws_ok($$ select public.clock_add_manual('58000000-0000-0000-0000-000000000002', 'out', now() - interval '10 minutes', '') $$,
  '23514', 'Escreve o motivo da correção.', 'correção sem motivo: recusada');
select lives_ok($$ select public.clock_void((select id from public.time_clock_events where kind = 'break_start'), 'Pausa por engano') $$,
  'anular um registo com motivo');
reset role;
select is((select count(*)::int from public.time_clock_events where voided_at is not null), 1,
  'o registo anulado continua guardado');

-- 5. Férias e baixas ---------------------------------------------------------------
-- Uma marcação já existente daqui a 10 dias.
select pg_temp.as_system();
create temp table t_d as select ((now() at time zone 'Europe/Lisbon')::date + 10) as d;
-- garantir dia útil (segunda a sexta)
update t_d set d = d + case extract(isodow from d)::int when 6 then 2 when 7 then 1 else 0 end;
grant select on t_d to authenticated;
insert into public.appointments (client_id, service_id, staff_id, starts_at, ends_at, status)
select 'c8000000-0000-0000-0000-000000000001', '5e800000-0000-0000-0000-000000000001', '58000000-0000-0000-0000-000000000003',
       (d + time '10:00') at time zone 'Europe/Lisbon', (d + time '10:45') at time zone 'Europe/Lisbon', 'confirmed'
  from t_d;

select pg_temp.act_as('a8000000-0000-0000-0000-000000000003');
set local role authenticated;
create temp table t_l (k text primary key, id uuid);
grant all on t_l to authenticated;
insert into t_l select 'ferias', id from (
  select gen_random_uuid() as id) x;  -- placeholder substituído abaixo
delete from t_l;
insert into public.leave_requests (staff_id, kind, starts_on, ends_on)
select '58000000-0000-0000-0000-000000000003', 'vacation', d, d + 1 from t_d;
insert into t_l select 'ferias', id from public.leave_requests where staff_id = '58000000-0000-0000-0000-000000000003';
select throws_ok($$ insert into public.leave_requests (staff_id, kind, starts_on, ends_on)
  values ('58000000-0000-0000-0000-000000000003', 'sick', current_date, current_date) $$,
  '42501', null, 'baixas não se registam pelo próprio');
select throws_ok($$ select public.leave_decide((select id from t_l where k = 'ferias'), true, null) $$,
  '42501', null, 'o próprio não aprova as férias');
reset role;

select pg_temp.act_as('a8000000-0000-0000-0000-000000000001');
set local role authenticated;
select lives_ok($$ select public.leave_decide((select id from t_l where k = 'ferias'), true, 'Boas férias') $$,
  'administrador aprova');
select is((select reason from public.time_off where id = (select time_off_id from public.leave_requests where id = (select id from t_l where k = 'ferias'))),
  'Férias', 'a ausência aparece na agenda como "Férias"');
select is((select count(*)::int from public.leave_affected_appointments((select id from t_l where k = 'ferias'))), 1,
  'lista a marcação que ficou por baixo das férias');
reset role;

select pg_temp.as_system();
select is((select status::text from public.appointments where client_id = 'c8000000-0000-0000-0000-000000000001'),
  'confirmed', 'a marcação que já existia não é apagada');
select lives_ok($$ update public.appointments set status = 'arrived' where client_id = 'c8000000-0000-0000-0000-000000000001' $$,
  'e continua a poder mudar de estado');
select throws_ok($$ insert into public.appointments (client_id, service_id, staff_id, starts_at, ends_at, status)
  select 'c8000000-0000-0000-0000-000000000001', '5e800000-0000-0000-0000-000000000001', '58000000-0000-0000-0000-000000000003',
         (d + time '15:00') at time zone 'Europe/Lisbon', (d + time '15:45') at time zone 'Europe/Lisbon', 'confirmed' from t_d $$,
  '23P01', null, 'novas marcações nas férias: recusadas');

select pg_temp.act_as('a8000000-0000-0000-0000-000000000001');
set local role authenticated;
insert into t_l select 'baixa', public.leave_register('58000000-0000-0000-0000-000000000003', 'sick', d + 7, d + 8, null) from t_d;
select is((select reason from public.time_off where id = (select time_off_id from public.leave_requests where id = (select id from t_l where k = 'baixa'))),
  'Ausência', 'baixa aparece só como "Ausência" (nada de saúde na agenda)');
select is(public.leave_working_days('58000000-0000-0000-0000-000000000003', (select d from t_d), (select d + 6 from t_d)),
  5, 'dias de trabalho numa semana (segunda a sexta)');
select lives_ok($$ select public.leave_cancel((select id from t_l where k = 'ferias')) $$, 'cancelar as férias');
select is((select count(*)::int from public.time_off where staff_id = '58000000-0000-0000-0000-000000000003' and reason = 'Férias'),
  0, 'a ausência sai da agenda');
reset role;

-- 6. Comprovativos -------------------------------------------------------------------
select pg_temp.act_as('a8000000-0000-0000-0000-000000000002');
set local role authenticated;
select throws_ok($$ insert into public.leave_documents (leave_id, filename, mime, size_bytes, content)
  values ((select id from t_l where k = 'baixa'), 'b.pdf', 'application/pdf', 3, '\x255044') $$,
  '42501', null, 'receção não anexa comprovativos');
reset role;
select pg_temp.as_system();
insert into public.leave_documents (id, leave_id, filename, mime, size_bytes, content)
select 'd8000000-0000-0000-0000-000000000001', id, 'baixa.pdf', 'application/pdf', 3, '\x255044' from t_l where k = 'baixa';
select pg_temp.act_as('a8000000-0000-0000-0000-000000000002');
set local role authenticated;
select throws_ok($$ select * from public.leave_document_get('d8000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'receção não abre comprovativos');
reset role;
-- O administrador autoriza a receção (exceção pessoal) → já pode, e fica registado.
insert into public.staff_permission_overrides values ('58000000-0000-0000-0000-000000000002', 'hr.sensitive', true);
select pg_temp.act_as('a8000000-0000-0000-0000-000000000002');
set local role authenticated;
select is((select filename from public.leave_document_get('d8000000-0000-0000-0000-000000000001')),
  'baixa.pdf', 'com autorização do administrador, abre o comprovativo');
reset role;
select is((select count(*)::int from audit.log where action = 'VIEW' and table_name = 'leave_documents'),
  1, 'cada abertura de comprovativo fica registada');

select * from finish();
rollback;
