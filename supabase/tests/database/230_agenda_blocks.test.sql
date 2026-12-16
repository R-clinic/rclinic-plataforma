-- Bloquear tempo: ocupa o profissional (a equipa marca por cima só com "marcar na mesma",
-- o portal nunca), pode ficar por cima de marcações, nota privada, quem pode criar.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into auth.users (id, email) values
  ('a2300000-0000-0000-0000-000000000001', 'adm@bt.pt'),
  ('a2300000-0000-0000-0000-000000000002', 'rec@bt.pt'),
  ('a2300000-0000-0000-0000-000000000003', 'pro@bt.pt'),
  ('a2300000-0000-0000-0000-000000000004', 'ro@bt.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('52300000-0000-0000-0000-000000000001', 'a2300000-0000-0000-0000-000000000001', 'Adm BT', 'AdmBT', 'adm@bt.pt', 'admin'),
  ('52300000-0000-0000-0000-000000000002', 'a2300000-0000-0000-0000-000000000002', 'Rec BT', 'RecBT', 'rec@bt.pt', 'reception'),
  ('52300000-0000-0000-0000-000000000003', 'a2300000-0000-0000-0000-000000000003', 'Pro BT', 'ProBT', 'pro@bt.pt', 'clinician'),
  ('52300000-0000-0000-0000-000000000004', 'a2300000-0000-0000-0000-000000000004', 'Ro BT', 'RoBT', 'ro@bt.pt', 'clinician_readonly');
insert into public.services (id, discipline_id, name, duration_min, price_cents) values
  ('5e230000-0000-0000-0000-000000000001', 'physio', 'Fisio BT', 60, 4000);
insert into public.staff_services (staff_id, service_id) values
  ('52300000-0000-0000-0000-000000000003', '5e230000-0000-0000-0000-000000000001') on conflict do nothing;
insert into public.clients (id, full_name) values
  ('c2300000-0000-0000-0000-000000000001', 'Bruno Bloqueio');

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

-- Dia de teste: daqui a 10 dias, às 10:00 (Lisboa).
-- (em public, dentro da transação, para a equipa a poder usar; desaparece no rollback)
create function public.t230_at(p_hour int)
returns timestamptz language sql as $$
  select ((current_date + 10)::timestamp + make_interval(hours => p_hour)) at time zone 'Europe/Lisbon';
$$;
grant execute on function public.t230_at(int) to authenticated;

-- Marca para o profissional e devolve a dica do erro (ou 'ok').
create function pg_temp.book(p_from int, p_to int, p_overlap boolean)
returns text language plpgsql as $$
declare v_hint text;
begin
  insert into public.appointments (client_id, service_id, staff_id, starts_at, ends_at, price_cents,
                                   allow_outside_hours, allow_overlap)
  values ('c2300000-0000-0000-0000-000000000001', '5e230000-0000-0000-0000-000000000001',
          '52300000-0000-0000-0000-000000000003', public.t230_at(p_from), public.t230_at(p_to), 4000, true, p_overlap);
  return 'ok';
exception when exclusion_violation then
  get stacked diagnostics v_hint = pg_exception_hint;
  return v_hint;
end;
$$;

-- Uma marcação às 12:00, antes de haver bloqueio.
select is(pg_temp.book(12, 13, false), 'ok', 'marcação às 12:00');

-- A receção bloqueia 10:00–13:00 (reunião), por cima da marcação das 12:00.
select pg_temp.act_as('a2300000-0000-0000-0000-000000000002');
set local role authenticated;
select lives_ok($$ insert into public.agenda_blocks (id, staff_id, period, kind, note)
                   values ('b2300000-0000-0000-0000-000000000001', '52300000-0000-0000-0000-000000000003',
                           tstzrange(public.t230_at(10), public.t230_at(13)), 'meeting', 'Reunião com o hospital') $$,
  'a receção bloqueia tempo de um profissional, mesmo por cima de uma marcação');
select is((select count(*)::int from public.occupancy where source_type = 'block'
             and source_id = 'b2300000-0000-0000-0000-000000000001'), 1, 'o bloqueio ocupa o profissional');
select is((select kind from public.agenda_blocks where id = 'b2300000-0000-0000-0000-000000000001'),
  'meeting', 'todos na equipa veem o tipo');
select throws_ok($$ select note from public.agenda_blocks $$, '42501', null,
  'a nota não se lê pela tabela');
select is((select count(*)::int from public.agenda_block_notes(array['b2300000-0000-0000-0000-000000000001'::uuid])),
  0, 'a receção não vê a nota');

-- Marcar por cima: aviso próprio; com "marcar na mesma" passa.
reset role;
select is(pg_temp.book(10, 11, false), 'conflict_block', 'marcar dentro do bloqueio → aviso de horário bloqueado');
select is(pg_temp.book(10, 11, true), 'ok', '"marcar na mesma" passa por cima do bloqueio');
select is(pg_temp.book(12, 13, false), 'conflict_staff', 'com marcação e bloqueio à mesma hora, o aviso é de marcação');

-- O portal nunca usa tempo bloqueado.
select is(private.portal_staff_free('52300000-0000-0000-0000-000000000003', tstzrange(public.t230_at(11), public.t230_at(12))),
  false, 'o portal não oferece horas bloqueadas');

-- O próprio vê a nota; o administrador também.
select pg_temp.act_as('a2300000-0000-0000-0000-000000000003');
set local role authenticated;
select is((select note from public.agenda_block_notes(array['b2300000-0000-0000-0000-000000000001'::uuid])),
  'Reunião com o hospital', 'o próprio vê a nota');
select throws_ok($$ insert into public.agenda_blocks (staff_id, period, kind)
                    values ('52300000-0000-0000-0000-000000000002', tstzrange(public.t230_at(15), public.t230_at(16)), 'personal') $$,
  '42501', null, 'um profissional não bloqueia a agenda de outro');
select lives_ok($$ insert into public.agenda_blocks (staff_id, period, kind)
                   values ('52300000-0000-0000-0000-000000000003', tstzrange(public.t230_at(15), public.t230_at(16)), 'personal') $$,
  'mas bloqueia a sua');
reset role;
select pg_temp.act_as('a2300000-0000-0000-0000-000000000001');
set local role authenticated;
select is((select note from public.agenda_block_notes(array['b2300000-0000-0000-0000-000000000001'::uuid])),
  'Reunião com o hospital', 'o administrador vê a nota');
reset role;

-- Só consulta: não bloqueia.
select pg_temp.act_as('a2300000-0000-0000-0000-000000000004');
set local role authenticated;
select throws_ok($$ insert into public.agenda_blocks (staff_id, period, kind)
                    values ('52300000-0000-0000-0000-000000000004', tstzrange(public.t230_at(17), public.t230_at(18)), 'lunch') $$,
  '42501', null, 'quem só consulta não bloqueia');
reset role;

-- Apagar o bloqueio liberta a hora.
delete from public.agenda_blocks where id = 'b2300000-0000-0000-0000-000000000001';
select is(private.portal_staff_free('52300000-0000-0000-0000-000000000003', tstzrange(public.t230_at(9), public.t230_at(10))),
  true, 'sem o bloqueio, a hora volta a estar livre');

select * from finish();
rollback;
