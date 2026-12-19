-- =============================================================================
-- Controlo de faltas (melhoria n.º 2, 2026-12-19)
--
--  * client_attendance(ids): por cliente, quantas vezes faltou (`no_show`) e desmarcou
--    tarde (`cancelled_late`) nos últimos `portal_settings.no_show_months` meses (6 por
--    omissão). Só números; só para a equipa. Conta todas as consultas (também as de
--    outros profissionais), porque o aviso serve para a receção decidir.
--  * Bloqueio opcional das marcações online: `portal_settings.no_show_block` (vazio =
--    desligado, por omissão). Com N faltas no período, o portal recusa marcações novas
--    (hint `no_show_blocked`); a equipa continua a marcar.
-- =============================================================================

alter table public.portal_settings
  add column no_show_block  smallint check (no_show_block between 1 and 20),
  add column no_show_months smallint not null default 6 check (no_show_months between 1 and 24);
comment on column public.portal_settings.no_show_block is
  'Faltas no período que impedem marcar online (null = não bloqueia).';
comment on column public.portal_settings.no_show_months is
  'Meses contados para as faltas (aviso na agenda e bloqueio).';

-- Faltas e desmarcações tardias de um cliente no período (sem verificar permissões).
create function private.client_no_show_counts(p_client uuid)
returns table (no_shows integer, late_cancels integer)
language sql
stable
security definer
set search_path = ''
as $$
  select count(*) filter (where a.status = 'no_show')::integer,
         count(*) filter (where a.status = 'cancelled_late')::integer
    from public.appointments a
   where a.client_id = p_client
     and a.status in ('no_show', 'cancelled_late')
     and a.starts_at >= now() - make_interval(months => (select s.no_show_months from public.portal_settings s))
     and a.starts_at < now();
$$;
revoke all on function private.client_no_show_counts(uuid) from public, anon, authenticated;

create function public.client_attendance(p_ids uuid[])
returns table (client_id uuid, no_shows integer, late_cancels integer, months smallint)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, n.no_shows, n.late_cancels, (select s.no_show_months from public.portal_settings s)
    from (select distinct unnest(p_ids[1:500]) as id) c
   cross join lateral private.client_no_show_counts(c.id) n
   where rls.is_staff()
     and (n.no_shows > 0 or n.late_cancels > 0);
$$;
comment on function public.client_attendance(uuid[]) is
  'Faltas e desmarcações tardias por cliente (só números, só a equipa).';
revoke all on function public.client_attendance(uuid[]) from public, anon;
grant execute on function public.client_attendance(uuid[]) to authenticated;

-- Bloqueio no portal: só marcações novas feitas pelo próprio cliente.
create function private.appointments_no_show_block()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit smallint := (select s.no_show_block from public.portal_settings s);
begin
  if new.source <> 'portal' or v_limit is null then
    return new;
  end if;
  if (select n.no_shows from private.client_no_show_counts(new.client_id) n) >= v_limit then
    perform private.portal_error('no_show_blocked',
      'Por causa de faltas recentes, as marcações são feitas pela receção. Ligue-nos para marcar.');
  end if;
  return new;
end;
$$;
revoke all on function private.appointments_no_show_block() from public, anon, authenticated;
create trigger appointments_no_show_block
  before insert on public.appointments
  for each row execute function private.appointments_no_show_block();
