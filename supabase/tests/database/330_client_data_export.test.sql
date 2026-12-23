-- Exportar os dados de um cliente: só clients.export; leva a ficha e o que está ligado a ela;
-- nunca notas internas, códigos dos links nem a ficha clínica; fica registado.
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

insert into auth.users (id, email) values
  ('a3300000-0000-0000-0000-000000000001', 'ger@exp.pt'),
  ('a3300000-0000-0000-0000-000000000002', 'rec@exp.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('53300000-0000-0000-0000-000000000001', 'a3300000-0000-0000-0000-000000000001', 'Gina Gerente', 'Gina', 'ger@exp.pt', 'manager'),
  ('53300000-0000-0000-0000-000000000002', 'a3300000-0000-0000-0000-000000000002', 'Rui Receção', 'Rui', 'rec@exp.pt', 'reception');
insert into public.clients (id, full_name, email, phone_e164, agenda_note) values
  ('c3300000-0000-0000-0000-00000000000a', 'Ana Exporta', 'ana@exp.pt', '+351910000330', 'nota da agenda'),
  ('c3300000-0000-0000-0000-00000000000b', 'Bia Outra', 'bia@exp.pt', null, null);
insert into public.manual_payments (client_id, kind, amount_cents, method, note) values
  ('c3300000-0000-0000-0000-00000000000a', 'other', 2500, 'cash', 'Bola'),
  ('c3300000-0000-0000-0000-00000000000b', 'other', 9900, 'cash', 'Outra');
insert into public.client_consents (client_id, purpose, granted, source)
values ('c3300000-0000-0000-0000-00000000000a', 'surveys', true, 'reception');
insert into public.message_outbox (client_id, kind, channel, body, reply_code)
select 'c3300000-0000-0000-0000-00000000000a', 'reminder', 'email', 'texto', 'abcdef0123456789'
 where exists (select 1 from information_schema.columns where table_name = 'message_outbox' and column_name = 'body');

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

select pg_temp.act_as('a3300000-0000-0000-0000-000000000002');
set local role authenticated;
select throws_ok($$ select public.client_data_export('c3300000-0000-0000-0000-00000000000a') $$, '42501', null,
  'a receção não exporta');
reset role;

select pg_temp.act_as('a3300000-0000-0000-0000-000000000001');
set local role authenticated;
create temp table x on commit drop as
  select public.client_data_export('c3300000-0000-0000-0000-00000000000a') as j;
select is((select j -> 'ficha' ->> 'full_name' from x), 'Ana Exporta', 'ficha');
select is((select j -> 'ficha' ->> 'phone_e164' from x), '+351910000330', 'com os contactos');
select ok((select not (j -> 'ficha' ? 'agenda_note') from x), 'sem a nota interna da ficha');
select is((select jsonb_array_length(j -> 'pagamentos') from x), 1, 'só os pagamentos dela');
select is((select jsonb_array_length(j -> 'consentimentos') from x), 1, 'consentimentos');
select ok((select position('abcdef0123456789' in j::text) = 0 from x), 'sem códigos dos links');
select ok((select not (j ? 'ficha_clinica') and j ->> 'nota' like '%ficha clínica não está incluída%' from x),
  'sem a ficha clínica, e diz porquê');
select throws_ok($$ select public.client_data_export(gen_random_uuid()) $$, 'P0002', null, 'cliente inexistente');
reset role;

select is((select count(*)::int from audit.log where table_name = 'client_data_export'
            and record_id = 'c3300000-0000-0000-0000-00000000000a'), 1, 'cada exportação fica registada');

select * from finish();
