-- Testes do registo de auditoria.
begin;
create extension if not exists pgtap with schema extensions;

select plan(8);

-- Tabela temporária de teste (desaparece no rollback).
create table public.__audit_probe (
  id uuid primary key default gen_random_uuid(),
  name text,
  notes text
);
alter table public.__audit_probe enable row level security;
select audit.track('public.__audit_probe');

-- Simula um utilizador com sessão iniciada (claims do JWT).
select set_config(
  'request.jwt.claims',
  '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}',
  true
);

insert into public.__audit_probe (id, name, notes)
values ('22222222-2222-2222-2222-222222222222', 'Ana', 'nota secreta');

select results_eq(
  $$ select action, record_id, actor_id::text from audit.log where table_name = '__audit_probe' $$,
  $$ values ('INSERT'::text, '22222222-2222-2222-2222-222222222222'::text, '11111111-1111-1111-1111-111111111111'::text) $$,
  'INSERT fica registado com o autor e o id'
);

update public.__audit_probe set notes = 'outra nota secreta';

select results_eq(
  $$ select changed_columns from audit.log where table_name = '__audit_probe' and action = 'UPDATE' $$,
  $$ values (array['notes']::text[]) $$,
  'UPDATE regista só o NOME da coluna alterada'
);

select is_empty(
  $$ select 1 from audit.log as l where to_jsonb(l)::text like '%secreta%' $$,
  'Os valores (ex.: notas) nunca aparecem no registo'
);

update public.__audit_probe set notes = 'outra nota secreta';
select is(
  (select count(*)::int from audit.log where table_name = '__audit_probe' and action = 'UPDATE'),
  1,
  'UPDATE sem alterações reais não é registado'
);

delete from public.__audit_probe;
select is(
  (select count(*)::int from audit.log where table_name = '__audit_probe' and action = 'DELETE'),
  1,
  'DELETE fica registado'
);

select audit.record_view('public', '__audit_probe', '22222222-2222-2222-2222-222222222222');
select is(
  (select count(*)::int from audit.log where table_name = '__audit_probe' and action = 'VIEW'),
  1,
  'Consultas (VIEW) ficam registadas'
);

-- O registo é só de acrescentar.
select throws_ok(
  $$ update audit.log set action = 'INSERT' $$,
  '42501',
  'audit.log é só de acrescentar (append-only)',
  'Não é possível alterar o registo'
);
select throws_ok(
  $$ delete from audit.log $$,
  '42501',
  'audit.log é só de acrescentar (append-only)',
  'Não é possível apagar o registo'
);

select * from finish();
rollback;
