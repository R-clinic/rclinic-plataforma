-- As tabelas da aplicação estão acessíveis à API para quem tem sessão
-- (o RLS decide as linhas) e fechadas a anónimos.
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

select is_empty(
  $$ select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind in ('r', 'p')
        and not has_table_privilege('authenticated', c.oid, 'select')
        -- clients: leitura por colunas (telefone/email só por funções, ver 115).
        -- agenda_blocks: a nota só por agenda_block_notes (ver 230).
        -- payment_requests: o código do link só por funções (ver 280).
        and not (c.relname in ('clients', 'agenda_blocks', 'payment_requests')
                 and has_any_column_privilege('authenticated', c.oid, 'select')) $$,
  'authenticated pode ler (SELECT) todas as tabelas de public — o RLS filtra as linhas'
);

select is_empty(
  $$ select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind in ('r', 'p')
        and not has_table_privilege('service_role', c.oid, 'select') $$,
  'service_role pode ler todas as tabelas de public'
);

select is_empty(
  $$ select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind in ('r', 'p')
        and has_table_privilege('anon', c.oid, 'select') $$,
  'anon não pode ler nenhuma tabela de public'
);

-- Tabelas criadas no futuro herdam as mesmas autorizações.
create table public.__grant_probe (id int primary key);
alter table public.__grant_probe enable row level security;
select ok(has_table_privilege('authenticated', 'public.__grant_probe', 'select'),
  'tabelas novas ficam acessíveis a authenticated');
select ok(not has_table_privilege('anon', 'public.__grant_probe', 'select'),
  'tabelas novas continuam fechadas a anon');

select * from finish();
rollback;
