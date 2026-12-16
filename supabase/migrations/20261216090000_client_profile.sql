-- =============================================================================
-- Ficha do cliente mais completa (falhas do Zappy, parte 2)
--
-- Sexo (para os textos das declarações: «da utente» / «do utente») e profissão.
-- O n.º do Cartão de Cidadão NÃO se guarda até o jurista confirmar que é preciso
-- (dúvida legal n.º 16).
-- =============================================================================

alter table public.clients
  add column sex text check (sex in ('female', 'male')),
  add column profession text check (length(profession) <= 80);

comment on column public.clients.sex is 'Sexo (female/male; vazio = não indicado). Só para os textos dos documentos.';
comment on column public.clients.profession is 'Profissão (texto livre, administrativo).';

-- A equipa lê `clients` por colunas (ver 20261128140000_access_levels.sql).
grant select (sex, profession) on public.clients to authenticated;
