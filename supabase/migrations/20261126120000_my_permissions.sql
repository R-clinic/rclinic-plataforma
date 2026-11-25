-- =============================================================================
-- Fase 1 — Permissões efetivas da pessoa com sessão (para a app mostrar só os
-- botões que pode usar). A base de dados continua a decidir tudo pelo RLS;
-- isto é só para a interface.
-- =============================================================================

create function public.my_permissions()
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(p.code order by p.code), '{}')
    from public.permissions p
   where rls.has_permission(p.code);
$$;

comment on function public.my_permissions() is
  'Códigos de permissão efetivos de quem chama (perfil + exceções; exige 2.º fator).';

revoke all on function public.my_permissions() from public, anon;
grant execute on function public.my_permissions() to authenticated;
