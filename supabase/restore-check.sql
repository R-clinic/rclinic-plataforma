-- Ensaio de restauro: confirmar que uma cópia de segurança recuperada está completa.
--
-- Como usar (ver docs/GUIA-CONTAS.md, secção 6):
--   1. Antes de restaurar, correr isto no SQL Editor do projeto original e guardar o resultado
--      (botão "Export" → CSV).
--   2. Restaurar a cópia (no próprio projeto, só enquanto houver dados fictícios, ou num projeto novo).
--   3. Correr outra vez no projeto restaurado e comparar: as linhas de cada tabela têm de bater
--      certo com o momento da cópia, e "Tabelas sem proteção" tem de dar 0.
--
-- Só lê. Mostra apenas números (nunca o conteúdo das tabelas).

with tables as (
  select n.nspname as schema_name, c.relname as table_name
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where c.relkind in ('r', 'p')
    and n.nspname in ('public', 'clinical', 'private', 'audit')
),
counts as (
  select
    t.schema_name,
    t.table_name,
    (xpath(
      '/row/n/text()',
      query_to_xml(format('select count(*) as n from %I.%I', t.schema_name, t.table_name), false, true, '')
    ))[1]::text::bigint as row_count
  from tables t
)
select 'Linhas: ' || schema_name || '.' || table_name as verificacao, row_count::text as resultado
from counts
union all
select 'Total de tabelas', count(*)::text from tables
union all
select 'Total de linhas', sum(row_count)::text from counts
union all
select 'Tabelas sem proteção (tem de ser 0)', count(*)::text from private.tables_without_rls()
union all
select 'Última migração aplicada', max(version) from supabase_migrations.schema_migrations
union all
select 'Última alteração registada na auditoria', max(occurred_at)::text from audit.log
order by 1;
