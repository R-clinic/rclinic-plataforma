-- Site: aviso de encerramento (só dias dos próximos 21 dias, sem o motivo).
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

delete from public.clinic_closures
 where day between (now() at time zone 'Europe/Lisbon')::date - 5 and (now() at time zone 'Europe/Lisbon')::date + 40;
insert into public.clinic_closures (day, reason) values
  ((now() at time zone 'Europe/Lisbon')::date - 1, 'Ontem'),
  ((now() at time zone 'Europe/Lisbon')::date + 2, 'Formação interna da equipa'),
  ((now() at time zone 'Europe/Lisbon')::date + 3, 'Formação interna da equipa'),
  ((now() at time zone 'Europe/Lisbon')::date + 30, 'Longe');

set local role anon;
select is((select count(*)::int from public.site_closures()), 2, 'só os próximos 21 dias, sem os passados');
select is((select min(day) from public.site_closures()), (now() at time zone 'Europe/Lisbon')::date + 2, 'por ordem');
select is((select bool_or(holiday) from public.site_closures()), false, 'diz se é feriado');
select throws_ok($$ select reason from public.clinic_closures $$, '42501', null, 'visitantes não leem o motivo');
reset role;

select * from finish();
rollback;
