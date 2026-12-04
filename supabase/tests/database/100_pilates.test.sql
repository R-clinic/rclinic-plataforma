-- Pilates: turmas, aulas geradas, lugares fixos, lotação, reposições (24 h / 1 mês),
-- lista de espera, aula experimental, cancelamento pela clínica, pagamentos e RLS.
begin;
create extension if not exists pgtap with schema extensions;
select plan(66);

insert into auth.users (id, email, email_confirmed_at) values
  ('a1000000-0000-0000-0000-000000000001', 'rececao@pil.pt', now()),
  ('a1000000-0000-0000-0000-000000000002', 'instrutora@pil.pt', now()),
  ('a1000000-0000-0000-0000-000000000003', 'fisio@pil.pt', now()),
  ('a1000000-0000-0000-0000-000000000004', 'cliente@pil.pt', now());

insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('51000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000001', 'Receção Pil', 'Rec', 'rececao@pil.pt', 'reception'),
  ('51000000-0000-0000-0000-000000000002', 'a1000000-0000-0000-0000-000000000002', 'Instrutora Pil', 'Inst', 'instrutora@pil.pt', 'pilates_instructor'),
  ('51000000-0000-0000-0000-000000000003', 'a1000000-0000-0000-0000-000000000003', 'Fisio Pil', 'Fis', 'fisio@pil.pt', 'clinician');

insert into public.services (id, discipline_id, name, duration_min, price_cents) values
  ('5e100000-0000-0000-0000-000000000001', 'pilates', 'Pilates de teste', 50, 0);
insert into public.staff_services (staff_id, service_id) values
  ('51000000-0000-0000-0000-000000000002', '5e100000-0000-0000-0000-000000000001');
insert into public.resources (id, name, type, capacity) values
  ('4e100000-0000-0000-0000-000000000001', 'Estúdio Teste', 'studio', 3);

insert into public.clients (id, full_name, user_id) values
  ('c1000000-0000-0000-0000-00000000000a', 'Aluna A', null),
  ('c1000000-0000-0000-0000-00000000000b', 'Aluno B', null),
  ('c1000000-0000-0000-0000-00000000000c', 'Aluna C', null),
  ('c1000000-0000-0000-0000-00000000000d', 'Aluno D', 'a1000000-0000-0000-0000-000000000004'),
  ('c1000000-0000-0000-0000-00000000000e', 'Aluna E', null);

-- Turma: daqui a 3 dias (mesmo dia da semana todas as semanas), às 10:00, 2 lugares.
create temp table t as
select ((now() at time zone 'Europe/Lisbon')::date + 3) as d;
grant select on t to authenticated;

create function pg_temp.as_system()
returns void language sql as $$ select set_config('request.jwt.claims', '', true); $$;
create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

-- 1. Turmas: só quem gere o Pilates ---------------------------------------------
select pg_temp.act_as('a1000000-0000-0000-0000-000000000003');
set local role authenticated;
select throws_ok($$
  insert into public.class_templates (name, service_id, staff_id, resource_id, weekday, start_time, duration_min, capacity)
  values ('X', '5e100000-0000-0000-0000-000000000001', '51000000-0000-0000-0000-000000000002',
          '4e100000-0000-0000-0000-000000000001', 1, '10:00', 50, 2) $$,
  '42501', null, 'fisioterapeuta não cria turmas');
reset role;

select pg_temp.act_as('a1000000-0000-0000-0000-000000000001');
set local role authenticated;
select throws_ok($$
  insert into public.class_templates (name, service_id, staff_id, resource_id, weekday, start_time, duration_min, capacity)
  values ('X', '5e100000-0000-0000-0000-000000000001', '51000000-0000-0000-0000-000000000002',
          '4e100000-0000-0000-0000-000000000001', 1, '10:00', 50, 9) $$,
  '23514', 'A sala Estúdio Teste só leva 3 pessoas.', 'lotação acima da sala');
select throws_ok($$
  insert into public.class_templates (name, service_id, staff_id, resource_id, weekday, start_time, duration_min, capacity)
  values ('X', '5e100000-0000-0000-0000-000000000001', '51000000-0000-0000-0000-000000000003',
          '4e100000-0000-0000-0000-000000000001', 1, '10:00', 50, 2) $$,
  '23514', 'Este profissional não faz este serviço.', 'instrutor tem de fazer o serviço');
insert into public.class_templates (id, name, service_id, staff_id, resource_id, weekday, start_time, duration_min, capacity)
select 'ce100000-0000-0000-0000-000000000001', 'Pilates manhã', '5e100000-0000-0000-0000-000000000001',
       '51000000-0000-0000-0000-000000000002', '4e100000-0000-0000-0000-000000000001',
       extract(isodow from d)::smallint, '10:00', 50, 2
  from t;
select is((select count(*)::int from public.pilates_ensure_sessions()), 0, 'aulas geradas sem problemas');
reset role;

select ok((select count(*) from public.class_sessions where template_id = 'ce100000-0000-0000-0000-000000000001') >= 8,
  '8 semanas de aulas geradas');
select is((select (starts_at at time zone 'Europe/Lisbon')::time from public.class_sessions
            where template_id = 'ce100000-0000-0000-0000-000000000001' order by starts_at limit 1),
  '10:00'::time, 'à hora de Lisboa');
create temp table s as
select id, starts_at, row_number() over (order by starts_at) as n
  from public.class_sessions where template_id = 'ce100000-0000-0000-0000-000000000001';
grant select on s to authenticated;
select is((select count(*)::int from public.occupancy o join s on s.id = o.source_id where o.source_type = 'class_session'),
  (select 2 * count(*)::int from s), 'cada aula ocupa o instrutor e o estúdio');
select is((select min(starts_at) at time zone 'Europe/Lisbon' from s),
  (select d + time '10:00' from t), 'primeira aula daqui a 3 dias');

-- O estúdio fica bloqueado durante a aula.
select throws_ok($$
  insert into public.time_off (resource_id, period, reason)
  select '4e100000-0000-0000-0000-000000000001', tstzrange(starts_at, starts_at + interval '30 minutes'), 'Obras'
    from s where n = 1 $$,
  '23P01', null, 'estúdio ocupado durante a aula');

-- Gerar outra vez não duplica.
select pg_temp.act_as('a1000000-0000-0000-0000-000000000001');
set local role authenticated;
select is((select count(*)::int from public.pilates_ensure_sessions()), 0, 'gerar de novo');
reset role;
select is((select count(*)::int from public.class_sessions where template_id = 'ce100000-0000-0000-0000-000000000001'),
  (select count(*)::int from s), 'sem aulas repetidas');

-- 2. Lugares fixos ----------------------------------------------------------------
select pg_temp.act_as('a1000000-0000-0000-0000-000000000001');
set local role authenticated;
create temp table m as
select public.pilates_add_membership('ce100000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-00000000000a',
                                     (now() at time zone 'Europe/Lisbon')::date) as a,
       public.pilates_add_membership('ce100000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-00000000000b',
                                     (now() at time zone 'Europe/Lisbon')::date) as b;
select throws_ok($$ select public.pilates_add_membership('ce100000-0000-0000-0000-000000000001',
                    'c1000000-0000-0000-0000-00000000000c', (now() at time zone 'Europe/Lisbon')::date) $$,
  '23514', 'A turma já tem todos os lugares fixos ocupados.', 'turma cheia: 3.º lugar fixo recusado');
reset role;
select is((select count(*)::int from public.class_enrollments e join s on s.id = e.session_id
            where e.client_id = 'c1000000-0000-0000-0000-00000000000a' and e.kind = 'fixed'),
  (select count(*)::int from s), 'aluna fixa inscrita em todas as aulas');

-- Aula cheia
select pg_temp.act_as('a1000000-0000-0000-0000-000000000001');
set local role authenticated;
select throws_like($$ select public.pilates_enroll((select id from s where n = 1), 'c1000000-0000-0000-0000-00000000000c', 'single') $$,
  'Aula cheia%', 'aula cheia: avulsa recusada');

-- 3. Lista de espera + desmarcar a tempo -----------------------------------------
create temp table w as
select public.pilates_waitlist_add('c1000000-0000-0000-0000-00000000000c', (select id from s where n = 1), null) as id;
reset role;
select is((select status::text from public.waitlist_entries where id = (select id from w)), 'waiting', 'em espera');

select pg_temp.act_as('a1000000-0000-0000-0000-000000000001');
set local role authenticated;
select is(public.pilates_cancel_enrollment(
            (select e.id from public.class_enrollments e join s on s.id = e.session_id
              where s.n = 1 and e.client_id = 'c1000000-0000-0000-0000-00000000000a')),
  'cancelled_on_time'::public.enrollment_status, 'desmarcou com mais de 24 h: a tempo');
reset role;
select is((select count(*)::int from public.credit_ledger
            where client_id = 'c1000000-0000-0000-0000-00000000000a' and entry = 'grant'),
  1, 'ganhou uma reposição');
select is((select expires_at from public.credit_ledger
            where client_id = 'c1000000-0000-0000-0000-00000000000a' and entry = 'grant'),
  (select starts_at + interval '1 month' from s where n = 1), 'válida 1 mês depois da aula');
select is((select status::text from public.waitlist_entries where id = (select id from w)), 'offered',
  'vaga oferecida ao 1.º da lista');
select ok((select offer_expires_at - offered_at from public.waitlist_entries where id = (select id from w))
          = interval '2 hours', 'com 2 horas para aceitar');

select pg_temp.act_as('a1000000-0000-0000-0000-000000000001');
set local role authenticated;
select lives_ok($$ select public.pilates_waitlist_accept((select id from w)) $$, 'receção aceita a vaga');
reset role;
select is((select kind::text from public.class_enrollments e join s on s.id = e.session_id
            where s.n = 1 and e.client_id = 'c1000000-0000-0000-0000-00000000000c'
              and e.status = 'booked'), 'single', 'sem reposição: entra como avulsa');

-- 4. Reposições -------------------------------------------------------------------
-- Aula avulsa (sem turma) daqui a 5 dias, 3 lugares.
select pg_temp.as_system();
create temp table x as
with ins as (
  insert into public.class_sessions (service_id, staff_id, resource_id, starts_at, ends_at, capacity)
  select '5e100000-0000-0000-0000-000000000001', '51000000-0000-0000-0000-000000000002',
         '4e100000-0000-0000-0000-000000000001',
         (d + 2 + time '15:00') at time zone 'Europe/Lisbon', (d + 2 + time '15:50') at time zone 'Europe/Lisbon', 3
    from t
  returning id
) select id from ins;
grant select on x to authenticated;

select pg_temp.act_as('a1000000-0000-0000-0000-000000000001');
set local role authenticated;
create temp table mk as
select public.pilates_enroll((select id from x), 'c1000000-0000-0000-0000-00000000000a', 'makeup') as id;
select is((select count(*)::int from public.pilates_client_credits('c1000000-0000-0000-0000-00000000000a')),
  0, 'reposição gasta');
select throws_ok($$ select public.pilates_enroll((select id from x), 'c1000000-0000-0000-0000-00000000000b', 'makeup') $$,
  '23514', 'Sem reposições disponíveis para esta data.', 'sem reposição não marca reposição');
select is(public.pilates_cancel_enrollment((select id from mk)), 'cancelled_on_time'::public.enrollment_status,
  'desmarca a reposição a tempo');
select is((select count(*)::int from public.pilates_client_credits('c1000000-0000-0000-0000-00000000000a')),
  1, 'reposição devolvida');
reset role;

-- 5. Desmarcar tarde --------------------------------------------------------------
select pg_temp.as_system();
create temp table soon as
with ins as (
  insert into public.class_sessions (service_id, staff_id, resource_id, starts_at, ends_at, capacity)
  values ('5e100000-0000-0000-0000-000000000001', '51000000-0000-0000-0000-000000000002',
          '4e100000-0000-0000-0000-000000000001',
          date_trunc('minute', now()) + interval '3 hours', date_trunc('minute', now()) + interval '3 hours 50 minutes', 3)
  returning id
) select id from ins;
grant select on soon to authenticated;
select pg_temp.act_as('a1000000-0000-0000-0000-000000000001');
set local role authenticated;
create temp table late as
select public.pilates_enroll((select id from soon), 'c1000000-0000-0000-0000-00000000000b', 'single') as id;
select throws_ok($$ select public.pilates_set_attendance((select id from late), 'attended') $$,
  '23514', 'A presença marca-se no dia da aula.', 'presença só perto da aula');
select is(public.pilates_cancel_enrollment((select id from late)), 'cancelled_late'::public.enrollment_status,
  'menos de 24 h: tarde');
reset role;
select is((select count(*)::int from public.credit_ledger where client_id = 'c1000000-0000-0000-0000-00000000000b'),
  0, 'desmarcar tarde não dá reposição');

-- 6. Aula experimental (uma por cliente) e portal -----------------------------------
update public.portal_settings set is_open = false;
select pg_temp.act_as('a1000000-0000-0000-0000-000000000004');
set local role authenticated;
select throws_ok($$ select * from public.portal_pilates_mine() $$, '23514', 'O portal ainda não está aberto.',
  'portal fechado');
reset role;
update public.portal_settings set is_open = true;

select pg_temp.act_as('a1000000-0000-0000-0000-000000000004');
set local role authenticated;
select is((select free_spots from public.portal_pilates_sessions((select d from t), (select d + 7 from t))
            where session_id = (select id from x)), 3, 'vê os lugares livres');
select throws_ok($$ select public.portal_pilates_book((select id from x), 'single') $$, '23514', null,
  'online não marca avulsas');
select isnt(public.portal_pilates_book((select id from x), 'trial'), null, 'marca a aula experimental');
select throws_ok($$ select public.portal_pilates_book((select id from soon), 'trial') $$,
  '23514', 'A aula experimental já foi usada.', 'só uma aula experimental');
select is((select count(*)::int from public.portal_pilates_mine()), 1, 'vê a sua aula');
select is((select count(*)::int from public.class_enrollments), 0, 'não lê a tabela de inscrições');
select throws_ok($$ select public.portal_pilates_cancel((select id from mk)) $$, '23514', 'Inscrição não encontrada.',
  'não desmarca inscrições de outros');
select throws_ok($$ select public.portal_pilates_waitlist_join((select id from x)) $$, '23514',
  'Precisas de uma reposição para entrar na lista de espera.', 'lista de espera online precisa de reposição');
reset role;

-- 7. A clínica cancela uma aula -----------------------------------------------------
select pg_temp.act_as('a1000000-0000-0000-0000-000000000002');
set local role authenticated;
select throws_ok($$ select public.pilates_cancel_session((select id from x), 'Doença') $$, '42501', null,
  'instrutora não cancela aulas');
reset role;
select pg_temp.act_as('a1000000-0000-0000-0000-000000000001');
set local role authenticated;
select is(public.pilates_cancel_session((select id from x), 'Instrutora doente'), 1, 'aula cancelada: 1 inscrito');
reset role;
select is((select status::text from public.class_enrollments where session_id = (select id from x) and client_id = 'c1000000-0000-0000-0000-00000000000d'),
  'session_cancelled', 'inscrição marcada como aula cancelada');
select is((select count(*)::int from public.occupancy where source_id = (select id from x)), 0, 'estúdio libertado');
select is((select count(*)::int from public.credit_ledger where client_id = 'c1000000-0000-0000-0000-00000000000d'),
  0, 'aula experimental cancelada não dá reposição');

-- 8. Terminar um lugar fixo → lista de espera da turma (24 h) -------------------------
select pg_temp.act_as('a1000000-0000-0000-0000-000000000001');
set local role authenticated;
create temp table wt as
select public.pilates_waitlist_add('c1000000-0000-0000-0000-00000000000e', null, 'ce100000-0000-0000-0000-000000000001') as id;
select lives_ok($$ select public.pilates_end_membership((select a from m), (select d + 1 from t)) $$,
  'termina o lugar fixo da aluna A');
reset role;
select is((select count(*)::int from public.class_enrollments e join s on s.id = e.session_id
            where e.client_id = 'c1000000-0000-0000-0000-00000000000a' and e.status = 'booked'),
  0, 'saiu das aulas seguintes');
select is((select status::text from public.waitlist_entries where id = (select id from wt)), 'offered',
  'lugar fixo oferecido ao 1.º da lista');
select ok((select offer_expires_at - offered_at from public.waitlist_entries where id = (select id from wt))
          = interval '24 hours', 'com 24 horas para aceitar');
select pg_temp.act_as('a1000000-0000-0000-0000-000000000001');
set local role authenticated;
select lives_ok($$ select public.pilates_waitlist_accept((select id from wt)) $$, 'aceita o lugar fixo');
reset role;
select is((select starts_on from public.class_memberships
            where client_id = 'c1000000-0000-0000-0000-00000000000e'),
  (select d + 2 from t), 'começa no dia a seguir à saída da aluna A');

-- 9. Mudar o horário de uma turma com alunos: não -----------------------------------
select pg_temp.act_as('a1000000-0000-0000-0000-000000000001');
set local role authenticated;
select throws_ok($$ update public.class_templates set start_time = '11:00'
                     where id = 'ce100000-0000-0000-0000-000000000001' $$,
  '23514', 'Esta turma já tem alunos: para mudar o dia, a hora ou a sala, cria uma turma nova.',
  'mudar a hora com alunos: recusado');
reset role;

-- 10. Quem vê o quê ------------------------------------------------------------------
select pg_temp.act_as('a1000000-0000-0000-0000-000000000002');
set local role authenticated;
select ok((select count(*) from public.class_enrollments) > 0, 'instrutora vê os inscritos');
select is((select count(*)::int from public.manual_payments), 0, 'instrutora não vê pagamentos');
reset role;
select pg_temp.act_as('a1000000-0000-0000-0000-000000000003');
set local role authenticated;
select is((select count(*)::int from public.class_enrollments), 0, 'fisioterapeuta não vê inscritos do Pilates');
select ok((select count(*) from public.class_sessions) > 0, 'mas vê as aulas (sem nomes)');
reset role;

-- 11. Mensalidades, pagamentos e acerto anual ----------------------------------------
select pg_temp.act_as('a1000000-0000-0000-0000-000000000001');
set local role authenticated;
-- O lugar fixo do aluno B já criou a mensalidade (1×/semana, preço da tabela); o teste
-- estica-a ao ano inteiro para ver o acerto anual.
update public.pilates_plans
   set id = '9e100000-0000-0000-0000-000000000001',
       starts_on = make_date(extract(year from now())::int, 1, 1),
       ends_on = make_date(extract(year from now())::int, 12, 31)
 where client_id = 'c1000000-0000-0000-0000-00000000000b';
insert into public.manual_payments (id, client_id, kind, plan_id, period_month, amount_cents, method)
values ('9a100000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-00000000000b', 'pilates_monthly',
        '9e100000-0000-0000-0000-000000000001', date_trunc('month', now())::date, 4000, 'mbway');
select throws_ok($$
  insert into public.manual_payments (client_id, kind, plan_id, period_month, amount_cents, method)
  values ('c1000000-0000-0000-0000-00000000000b', 'pilates_monthly', '9e100000-0000-0000-0000-000000000001',
          date_trunc('month', now())::date, 4000, 'cash') $$,
  '23505', null, 'mês já pago: não paga duas vezes');
select is((select paid_cents from public.pilates_monthly_status(now()::date)
            where plan_id = '9e100000-0000-0000-0000-000000000001'), 4000, 'mês aparece pago');
select lives_ok($$ select public.payment_void('9a100000-0000-0000-0000-000000000001', 'Engano no valor') $$,
  'anula o pagamento com motivo');
select is((select paid_cents from public.pilates_monthly_status(now()::date)
            where plan_id = '9e100000-0000-0000-0000-000000000001'), null, 'mês volta a estar por pagar');
select is((select included from public.pilates_annual_adjustment(extract(year from now())::int)
            where client_id = 'c1000000-0000-0000-0000-00000000000b'), 48, '1×/semana: 48 aulas incluídas no ano');
select is((select extra from public.pilates_annual_adjustment(extract(year from now())::int)
            where client_id = 'c1000000-0000-0000-0000-00000000000b'),
  (select count(*)::int - 48 from public.class_enrollments e join public.class_sessions cs on cs.id = e.session_id
    where e.client_id = 'c1000000-0000-0000-0000-00000000000b' and e.kind = 'fixed'
      and e.status not in ('session_cancelled', 'withdrawn')
      and extract(year from cs.starts_at at time zone 'Europe/Lisbon') = extract(year from now())),
  'diferença = aulas que houve − incluídas');
reset role;

select throws_ok($$ update public.manual_payments set amount_cents = 1 where id = '9a100000-0000-0000-0000-000000000001' $$,
  '23514', null, 'pagamentos não se alteram');
select throws_ok($$ delete from public.credit_ledger where client_id = 'c1000000-0000-0000-0000-00000000000a' $$,
  '23514', null, 'reposições: só de acrescentar');

select pg_temp.act_as('a1000000-0000-0000-0000-000000000002');
set local role authenticated;
select throws_ok($$ select * from public.pilates_monthly_status(now()::date) $$, '42501', null,
  'instrutora não vê mensalidades');
reset role;

-- 12. Dia fechado → aulas desse dia canceladas ------------------------------------------
select pg_temp.as_system();
insert into public.clinic_closures (day, reason)
select (starts_at at time zone 'Europe/Lisbon')::date, 'Feriado municipal' from s where n = 3;
select is((select status::text from public.class_sessions where id = (select id from s where n = 3)),
  'cancelled', 'aula num dia fechado é cancelada');
select is((select cancel_reason from public.class_sessions where id = (select id from s where n = 3)),
  'Clínica fechada: Feriado municipal', 'com o motivo');

set local role anon;
select throws_ok($$ select * from public.portal_pilates_sessions(current_date, current_date + 7) $$, '42501', null,
  'anónimo não vê aulas');
reset role;

select * from finish();
rollback;
