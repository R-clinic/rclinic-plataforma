-- Site: «Próxima vaga online» de cada especialidade (só a hora, regras do portal).
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into public.staff_members (id, full_name, display_name, email, role_id, has_agenda, online_booking) values
  ('59450000-0000-0000-0000-000000000001', 'Terapeuta Vaga', 'TV', 'tv@vaga.pt', 'clinician', true, true);
insert into public.staff_disciplines values ('59450000-0000-0000-0000-000000000001', 'speech');
insert into public.working_hours (staff_id, weekday, start_time, end_time)
select '59450000-0000-0000-0000-000000000001', w, '00:00', '23:45' from generate_series(1, 7) w;
insert into public.services (id, discipline_id, name, duration_min, price_cents, online_booking, requires_confirmation) values
  ('5e450000-0000-0000-0000-000000000001', 'speech', 'Sessão vaga', 45, 3000, 'everyone', false);
insert into public.staff_services (staff_id, service_id)
  values ('59450000-0000-0000-0000-000000000001', '5e450000-0000-0000-0000-000000000001')
  on conflict do nothing;
update public.portal_settings set is_open = true;
select set_config('test.lead', (select min_lead_minutes from public.portal_settings)::text, true);

set local role anon;
select ok(public.site_next_slot('terapia-da-fala') is not null, 'com o portal aberto há próxima vaga');
select ok(public.site_next_slot('terapia-da-fala') >= now() + make_interval(mins => current_setting('test.lead')::int) - interval '1 second',
  'respeita a antecedência mínima do portal');
select is(public.site_next_slot('pilates'), null, 'o Pilates não (tem aulas)');
select is(public.site_next_slot('nao-existe'), null, 'especialidade desconhecida: nada');
select throws_ok($$ select * from public.services $$, '42501', null, 'o visitante não lê os serviços');
reset role;

update public.portal_settings set is_open = false;
set local role anon;
select is(public.site_next_slot('terapia-da-fala'), null, 'portal fechado: sem próxima vaga');
reset role;

select * from finish();
rollback;
