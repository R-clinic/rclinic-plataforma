-- =============================================================================
-- Marcações repetidas (como o "Recorrente" do Zappy): todas as marcações de uma
-- série partilham o mesmo series_id. Cada uma é uma marcação normal (validada e
-- com conflitos garantidos pela base de dados); a série só serve para as agrupar
-- e para cancelar "esta e as seguintes".
-- =============================================================================
alter table public.appointments add column series_id uuid;
comment on column public.appointments.series_id is
  'Marcações criadas de uma vez com "Repetir" (mesmo cliente, serviço e hora).';
create index appointments_series_idx on public.appointments (series_id, starts_at)
  where series_id is not null;
