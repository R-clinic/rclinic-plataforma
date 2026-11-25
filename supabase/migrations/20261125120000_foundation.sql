-- =============================================================================
-- Fase 0 — Fundações
-- Extensões, esquemas internos, privilégios por omissão e registo de auditoria.
-- Nenhum dado de negócio ainda: isso começa na Fase 1.
-- =============================================================================

-- Necessária para as regras "sem sobreposições" da agenda (exclusion constraints
-- com tstzrange + uuid). Ver docs/PLANO.md, secção "occupancy".
create extension if not exists btree_gist with schema extensions;

-- -----------------------------------------------------------------------------
-- Esquemas internos: nunca expostos pela API (PostgREST só expõe `public`).
-- -----------------------------------------------------------------------------
create schema if not exists private;
comment on schema private is 'Funções auxiliares e tabelas internas. Sem acesso pela API.';
revoke all on schema private from public, anon, authenticated;

create schema if not exists audit;
comment on schema audit is 'Registo de auditoria (quem fez/consultou o quê). Sem acesso direto pela API.';
revoke all on schema audit from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Funções novas no esquema public NÃO ficam executáveis por anónimos por omissão.
-- Cada função que deva ser chamada pela app recebe um GRANT explícito.
-- -----------------------------------------------------------------------------
-- (PUBLIC recebe EXECUTE por omissão a nível global; o anon recebe-o por
-- esquema na configuração do Supabase. Por isso são precisas as duas linhas.)
alter default privileges for role postgres
  revoke execute on functions from public;
alter default privileges for role postgres in schema public
  revoke execute on functions from anon;

-- -----------------------------------------------------------------------------
-- Registo de auditoria
-- Guarda QUEM, QUANDO, O QUÊ (tabela + id) e QUE COLUNAS mudaram.
-- Nunca guarda valores: minimização de dados (RGPD) — dados de saúde não
-- podem acabar duplicados aqui.
-- -----------------------------------------------------------------------------
create table audit.log (
  id              bigint generated always as identity primary key,
  occurred_at     timestamptz not null default now(),
  actor_id        uuid,  -- auth.uid() de quem agiu; null = sistema/migração
  actor_role      text,  -- papel da ligação: authenticated, service_role, postgres…
  action          text not null check (action in ('INSERT', 'UPDATE', 'DELETE', 'VIEW')),
  table_schema    text not null,
  table_name      text not null,
  record_id       text,
  changed_columns text[] -- só NOMES de colunas (UPDATE); nunca valores
);

comment on table audit.log is
  'Só de acrescentar. Sem valores de colunas (minimização de dados). Ver docs/RGPD.md.';

create index audit_log_record_idx on audit.log (table_schema, table_name, record_id);
create index audit_log_actor_idx on audit.log (actor_id, occurred_at desc);

-- RLS ativo e sem políticas: ninguém da API lê nem escreve diretamente.
-- A Fase 1 acrescenta leitura para o administrador.
alter table audit.log enable row level security;

-- O registo não se altera nem se apaga (nem por engano).
create function audit.prevent_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'audit.log é só de acrescentar (append-only)'
    using errcode = 'insufficient_privilege';
end;
$$;

create trigger audit_log_no_update_delete
  before update or delete on audit.log
  for each row execute function audit.prevent_change();

create trigger audit_log_no_truncate
  before truncate on audit.log
  for each statement execute function audit.prevent_change();

-- Função de trigger genérica: regista INSERT/UPDATE/DELETE de qualquer tabela
-- que tenha uma coluna `id`.
create function audit.record_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_record_id text;
  v_changed   text[];
begin
  if tg_op = 'DELETE' then
    v_record_id := to_jsonb(old) ->> 'id';
  else
    v_record_id := to_jsonb(new) ->> 'id';
  end if;

  if tg_op = 'UPDATE' then
    select array_agg(n.key order by n.key)
      into v_changed
      from jsonb_each(to_jsonb(new)) as n
      join jsonb_each(to_jsonb(old)) as o using (key)
     where n.value is distinct from o.value;

    -- UPDATE sem alterações reais não fica registado.
    if v_changed is null then
      return null;
    end if;
  end if;

  insert into audit.log (actor_id, actor_role, action, table_schema, table_name, record_id, changed_columns)
  values (
    auth.uid(),
    coalesce(auth.jwt() ->> 'role', session_user),
    tg_op,
    tg_table_schema,
    tg_table_name,
    v_record_id,
    v_changed
  );

  return null;
end;
$$;

-- Liga a auditoria a uma tabela: select audit.track('public.services');
create function audit.track(target regclass)
returns void
language plpgsql
set search_path = ''
as $$
begin
  execute format(
    'create trigger audit_changes after insert or update or delete on %s '
    'for each row execute function audit.record_change()',
    target
  );
end;
$$;

-- Regista uma CONSULTA (ex.: abrir uma ficha). Usada a partir da Fase 1/6
-- por funções da app; não é chamável diretamente pela API.
create function audit.record_view(p_table_schema text, p_table_name text, p_record_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into audit.log (actor_id, actor_role, action, table_schema, table_name, record_id)
  values (
    auth.uid(),
    coalesce(auth.jwt() ->> 'role', session_user),
    'VIEW',
    p_table_schema,
    p_table_name,
    p_record_id
  );
end;
$$;

revoke all on all functions in schema audit from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Guarda de segurança: lista tabelas da aplicação SEM Row Level Security.
-- Os testes (supabase/tests) falham se esta lista não estiver vazia.
-- -----------------------------------------------------------------------------
create function private.tables_without_rls()
returns table (table_schema text, table_name text)
language sql
stable
set search_path = ''
as $$
  select n.nspname::text, c.relname::text
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
   where c.relkind in ('r', 'p')          -- tabelas normais e particionadas
     and not c.relrowsecurity
     and n.nspname not in (
       -- esquemas geridos pelo Postgres/Supabase (não são nossos)
       'pg_catalog', 'information_schema', 'pg_toast',
       'extensions', 'auth', 'storage', 'realtime', '_realtime',
       'supabase_functions', 'supabase_migrations', 'graphql', 'graphql_public',
       'vault', 'pgsodium', 'pgsodium_masks', 'net', 'cron', 'pgbouncer',
       '_analytics', 'pgmq', 'pgtle', 'topology', 'tiger', 'tiger_data'
     )
     and n.nspname not like 'pg_temp_%'
     and n.nspname not like 'pg_toast_temp_%';
$$;

revoke all on function private.tables_without_rls() from public, anon, authenticated;
