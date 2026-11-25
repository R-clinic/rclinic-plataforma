-- =============================================================================
-- Registo de consultas a fichas de clientes.
--
-- A app chama public.log_client_view(id) sempre que alguém da equipa abre a
-- ficha de um cliente. Fica em audit.log: quem, quando e que ficha — nunca
-- os dados da ficha.
-- =============================================================================

create function public.log_client_view(p_client_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not rls.has_permission('clients.view') then
    raise exception 'sem permissão para ver fichas de clientes'
      using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from public.clients where id = p_client_id) then
    raise exception 'cliente não encontrado' using errcode = 'no_data_found';
  end if;
  perform audit.record_view('public', 'clients', p_client_id::text);
end;
$$;
comment on function public.log_client_view(uuid) is
  'Regista em audit.log que a pessoa atual abriu a ficha deste cliente.';

revoke all on function public.log_client_view(uuid) from public, anon;
grant execute on function public.log_client_view(uuid) to authenticated;
