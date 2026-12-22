-- =============================================================================
-- Site: avaliações do Google na página inicial (pedido do Rodrigo, 2026-12-22)
--
-- Guarda-se SÓ o identificador do sítio no Google (Place ID, o Google permite
-- guardá-lo) e o interruptor. As avaliações nunca se guardam: o servidor pede-as
-- ao Google quando a secção aparece no ecrã (regras da Places API).
-- Desligado por omissão; ligar exige o Place ID. Dúvida legal n.º 37.
-- =============================================================================

alter table public.site_settings
  add column google_place_id text
    check (google_place_id ~ '^[A-Za-z0-9_-]{10,200}$'),
  add column google_reviews_enabled boolean not null default false,
  add constraint site_settings_google_reviews_place
    check (not google_reviews_enabled or google_place_id is not null);

comment on column public.site_settings.google_place_id is
  'Place ID da clínica no Google (para ler as avaliações). Não é segredo.';
comment on column public.site_settings.google_reviews_enabled is
  'Mostrar as avaliações do Google na página inicial do site.';

-- Visitantes: o Place ID só quando a secção está ligada (sem linha = não mostrar).
create function public.site_google_reviews()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select google_place_id
    from public.site_settings
   where google_reviews_enabled and google_place_id is not null;
$$;

revoke all on function public.site_google_reviews() from public;
grant execute on function public.site_google_reviews() to anon, authenticated;
