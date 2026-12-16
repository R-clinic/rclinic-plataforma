-- Lista de clientes: última vinda, próxima marcação, estado, letra, aniversários e exportação.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, email) values
  ('a2100000-0000-0000-0000-000000000001', 'adm@lc.pt'),
  ('a2100000-0000-0000-0000-000000000002', 'rec@lc.pt'),
  ('a2100000-0000-0000-0000-000000000003', 'pro@lc.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('52100000-0000-0000-0000-000000000001', 'a2100000-0000-0000-0000-000000000001', 'Adm LC', 'AdmLC', 'adm@lc.pt', 'admin'),
  ('52100000-0000-0000-0000-000000000002', 'a2100000-0000-0000-0000-000000000002', 'Rec LC', 'RecLC', 'rec@lc.pt', 'reception'),
  ('52100000-0000-0000-0000-000000000003', 'a2100000-0000-0000-0000-000000000003', 'Pro LC', 'ProLC', 'pro@lc.pt', 'clinician'),
  ('52100000-0000-0000-0000-000000000004', null, 'Outro LC', 'OutroLC', 'outro@lc.pt', 'clinician');
insert into public.services (id, discipline_id, name, duration_min, price_cents) values
  ('5e210000-0000-0000-0000-000000000001', 'physio', 'Fisio LC', 60, 4000);
insert into public.staff_services (staff_id, service_id) values
  ('52100000-0000-0000-0000-000000000003', '5e210000-0000-0000-0000-000000000001'),
  ('52100000-0000-0000-0000-000000000004', '5e210000-0000-0000-0000-000000000001')
  on conflict do nothing;

-- Nomes com "zz lc" para não se misturarem com outros dados.
insert into public.clients (id, full_name, birth_date) values
  ('c2100000-0000-0000-0000-000000000001', 'Ábaco Zzlc Ativo', null),
  ('c2100000-0000-0000-0000-000000000002', 'Bruno Zzlc Perdido', null),
  ('c2100000-0000-0000-0000-000000000003', 'Carla Zzlc Potencial',
     make_date(1990, extract(month from (now() at time zone 'Europe/Lisbon'))::int, 1)),
  ('c2100000-0000-0000-0000-000000000004', 'Duarte Zzlc Marcado', null);
insert into public.clients (id, full_name, is_active) values
  ('c2100000-0000-0000-0000-000000000005', 'Eva Zzlc Inativa', false);

insert into public.appointments (client_id, service_id, staff_id, starts_at, ends_at, price_cents, status,
                                 allow_outside_hours, allow_overlap) values
  -- veio há 1 mês (com o Pro) → ativo
  ('c2100000-0000-0000-0000-000000000001', '5e210000-0000-0000-0000-000000000001', '52100000-0000-0000-0000-000000000003',
   date_trunc('hour', now()) - interval '30 days', date_trunc('hour', now()) - interval '30 days' + interval '1 hour',
   4000, 'completed', true, true),
  -- veio há 1 ano → perdido; faltou há 1 mês (não conta como vinda)
  ('c2100000-0000-0000-0000-000000000002', '5e210000-0000-0000-0000-000000000001', '52100000-0000-0000-0000-000000000004',
   date_trunc('hour', now()) - interval '365 days', date_trunc('hour', now()) - interval '365 days' + interval '1 hour',
   4000, 'arrived', true, true),
  ('c2100000-0000-0000-0000-000000000002', '5e210000-0000-0000-0000-000000000001', '52100000-0000-0000-0000-000000000004',
   date_trunc('hour', now()) - interval '29 days', date_trunc('hour', now()) - interval '29 days' + interval '1 hour',
   4000, 'no_show', true, true),
  -- nunca veio mas tem marcação daqui a 10 dias (com outro profissional) → ativo
  ('c2100000-0000-0000-0000-000000000004', '5e210000-0000-0000-0000-000000000001', '52100000-0000-0000-0000-000000000004',
   date_trunc('hour', now()) + interval '10 days', date_trunc('hour', now()) + interval '10 days' + interval '1 hour',
   4000, 'confirmed', true, true);

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

select pg_temp.act_as('a2100000-0000-0000-0000-000000000002');
set local role authenticated;

select results_eq(
  $$ select full_name, status from public.clients_overview('zzlc') order by full_name $$,
  $$ values ('Ábaco Zzlc Ativo', 'active'), ('Bruno Zzlc Perdido', 'lost'),
            ('Carla Zzlc Potencial', 'potential'), ('Duarte Zzlc Marcado', 'active') $$,
  'estado: ativo (veio há pouco ou tem marcação), perdido (> 6 meses), potencial (nunca veio)'
);
select is((select count(*)::int from public.clients_overview('zzlc') where total = 4), 4, 'total em cada linha');
select ok((select last_visit < now() - interval '300 days' from public.clients_overview('zzlc')
            where id = 'c2100000-0000-0000-0000-000000000002'), 'a falta não conta como última vinda');
select ok((select next_visit > now() and last_visit is null from public.clients_overview('zzlc')
            where id = 'c2100000-0000-0000-0000-000000000004'), 'próxima marcação');
select results_eq($$ select full_name from public.clients_overview('zzlc', null, 'a') $$,
  $$ values ('Ábaco Zzlc Ativo') $$, 'letra sem acentos: «Á» conta como «A»');
select results_eq($$ select full_name from public.clients_overview('zzlc', null, null, 'lost') $$,
  $$ values ('Bruno Zzlc Perdido') $$, 'filtro por estado');
select results_eq($$ select full_name from public.clients_overview('zzlc', null, null, null, true) $$,
  $$ values ('Carla Zzlc Potencial') $$, 'fazem anos este mês');
select results_eq($$ select full_name from public.clients_overview('zzlc', null, null, null, false, true) $$,
  $$ values ('Eva Zzlc Inativa') $$, 'inativos à parte');
select results_eq($$ select full_name from public.clients_overview('zzlc', null, null, null, false, false, 2, 2) $$,
  $$ values ('Carla Zzlc Potencial'), ('Duarte Zzlc Marcado') $$, 'páginas');
select throws_ok($$ select public.log_clients_export() $$, '42501', null, 'a receção não exporta');

-- Quem só vê a própria agenda só conta as próprias marcações.
reset role;
select pg_temp.act_as('a2100000-0000-0000-0000-000000000003');
set local role authenticated;
select results_eq(
  $$ select full_name, status from public.clients_overview('zzlc') order by full_name $$,
  $$ values ('Ábaco Zzlc Ativo', 'active'), ('Bruno Zzlc Perdido', 'potential'),
            ('Carla Zzlc Potencial', 'potential'), ('Duarte Zzlc Marcado', 'potential') $$,
  'profissional: só as marcações que pode ver'
);

-- O administrador exporta e fica registado.
reset role;
select pg_temp.act_as('a2100000-0000-0000-0000-000000000001');
set local role authenticated;
select lives_ok($$ select public.log_clients_export() $$, 'o administrador exporta');
reset role;
select is((select count(*)::int from audit.log where table_name = 'clients_export'
            and actor_id = 'a2100000-0000-0000-0000-000000000001'), 1, 'exportação registada');
select ok(exists (select 1 from public.role_permissions where role_id = 'manager' and permission_code = 'clients.export')
          and not exists (select 1 from public.role_permissions where role_id = 'reception' and permission_code = 'clients.export'),
  'exportar: administrador e gerente, não a receção');

select * from finish();
rollback;
