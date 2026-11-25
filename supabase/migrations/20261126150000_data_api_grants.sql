-- =============================================================================
-- Autorizações da API de dados (PostgREST)
--
-- No Supabase online, as tabelas novas NÃO ficam acessíveis aos papéis da API
-- (`authenticated`, `service_role`) sem GRANT explícito. Este ficheiro dá esse
-- acesso de forma explícita. Quem vê o quê continua a ser decidido pelo RLS
-- (todas as tabelas têm RLS ativo — ver 000_security_baseline).
--
-- `anon` (visitantes sem sessão) continua SEM acesso a nenhuma tabela.
-- =============================================================================

-- Equipa com sessão: ler e escrever, sempre filtrado pelo RLS.
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- Servidor (chave secreta): tudo (o service_role ignora o RLS — só em código de servidor).
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- Tabelas futuras criadas pelas migrações recebem as mesmas autorizações.
alter default privileges for role postgres in schema public
  grant select, insert, update, delete on tables to authenticated;
alter default privileges for role postgres in schema public
  grant usage, select on sequences to authenticated;
alter default privileges for role postgres in schema public
  grant all on tables to service_role;
alter default privileges for role postgres in schema public
  grant usage, select on sequences to service_role;

-- Garantia explícita: anónimos sem acesso.
revoke all on all tables in schema public from anon;
