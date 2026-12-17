-- Feriados nacionais: datas certas, fecho automático uma vez por ano, permissões.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

select is(private.easter_sunday(2026), date '2026-04-05', 'Páscoa 2026 = 5 de abril');
select is(private.easter_sunday(2027), date '2027-03-28', 'Páscoa 2027 = 28 de março');
select is((select count(*)::int from public.pt_national_holidays(2027)), 13, '13 feriados obrigatórios');
select ok(exists (select 1 from public.pt_national_holidays(2027)
                  where day = date '2027-03-26' and name = 'Sexta-feira Santa'),
  'Sexta-feira Santa 2027 = 26 de março');
select ok(exists (select 1 from public.pt_national_holidays(2027)
                  where day = date '2027-05-27' and name = 'Corpo de Deus'),
  'Corpo de Deus 2027 = 27 de maio');

-- Tarefa automática com o interruptor ligado.
update public.closure_settings set auto_national_holidays = true;
delete from private.holiday_years;
delete from public.clinic_closures where holiday;
select private.holidays_tick();
select ok(exists (select 1 from public.clinic_closures
                  where holiday and day = make_date(extract(year from now())::int + 1, 12, 25)),
  'Natal do próximo ano fica fechado');

-- Reabrir um feriado à mão: a tarefa não o volta a fechar.
delete from public.clinic_closures where day = make_date(extract(year from now())::int + 1, 12, 25);
select private.holidays_tick();
select ok(not exists (select 1 from public.clinic_closures
                      where day = make_date(extract(year from now())::int + 1, 12, 25)),
  'feriado reaberto não volta a fechar sozinho');

-- Com o interruptor desligado, nada acontece.
update public.closure_settings set auto_national_holidays = false;
delete from private.holiday_years;
delete from public.clinic_closures where holiday;
select private.holidays_tick();
select ok(not exists (select 1 from public.clinic_closures where holiday),
  'desligado: não fecha feriados');

-- Permissões: a receção não pode usar o botão; o administrador sim.
create function pg_temp.as_staff(p_role text) returns void language plpgsql as $$
declare v_user uuid := gen_random_uuid();
begin
  insert into auth.users (id, email) values (v_user, v_user || '@t.pt');
  insert into public.staff_members (full_name, display_name, email, role_id, user_id)
  values ('T ' || p_role, 'T ' || p_role, v_user || '@t.pt', p_role, v_user);
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_user, 'role', 'authenticated', 'aal', 'aal2')::text, true);
end $$;

select pg_temp.as_staff('clinician');
set local role authenticated;
select throws_ok('select public.closures_add_national_holidays()', '42501', null,
  'um profissional não fecha os feriados');
select is((select count(*)::int from public.pt_national_holidays(2027)), 13,
  'a equipa pode ver a lista de feriados');
reset role;

select pg_temp.as_staff('admin');
set local role authenticated;
select cmp_ok(public.closures_add_national_holidays(), '>', 0,
  'o administrador fecha os feriados do ano seguinte');
select lives_ok('update public.closure_settings set auto_national_holidays = true',
  'o administrador liga e desliga o fecho automático');
reset role;

select * from finish();
rollback;
