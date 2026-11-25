-- Testes de base de segurança: correm em todas as alterações (CI) com
--   npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;

select plan(9);

-- 1. Nenhuma tabela da aplicação sem Row Level Security.
select is_empty(
  $$ select format('%I.%I', table_schema, table_name) from private.tables_without_rls() $$,
  'Todas as tabelas da aplicação têm RLS ativo'
);

-- 2. A extensão para regras "sem sobreposição" está instalada.
select has_extension('extensions', 'btree_gist', 'btree_gist instalada');

-- 3–6. Os esquemas internos não são acessíveis pela API.
select ok(not has_schema_privilege('anon', 'private', 'USAGE'), 'anon não usa o esquema private');
select ok(not has_schema_privilege('authenticated', 'private', 'USAGE'), 'authenticated não usa o esquema private');
select ok(not has_schema_privilege('anon', 'audit', 'USAGE'), 'anon não usa o esquema audit');
select ok(not has_schema_privilege('authenticated', 'audit', 'USAGE'), 'authenticated não usa o esquema audit');

-- 7. Um utilizador com sessão iniciada não consegue ler o registo de auditoria.
set local role authenticated;
select throws_ok(
  $$ select * from audit.log $$,
  '42501',
  null,
  'authenticated não lê audit.log'
);
reset role;

-- 8. Funções novas no esquema public não ficam executáveis por anónimos.
set local role postgres;
create function public.__test_default_privs() returns int language sql as $$ select 1 $$;
select ok(
  not has_function_privilege('anon', 'public.__test_default_privs()', 'EXECUTE'),
  'Funções novas em public não são executáveis por anon por omissão'
);
reset role;

-- 9. O registo de auditoria não guarda valores de colunas (só nomes).
select columns_are(
  'audit', 'log',
  array['id', 'occurred_at', 'actor_id', 'actor_role', 'action',
        'table_schema', 'table_name', 'record_id', 'changed_columns'],
  'audit.log tem apenas colunas de metadados (sem valores)'
);

select * from finish();
rollback;
