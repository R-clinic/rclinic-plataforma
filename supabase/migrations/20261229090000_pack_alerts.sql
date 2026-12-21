-- =============================================================================
-- Aviso de pack a acabar (melhoria n.º 3, 2026-12-19)
--
-- client_pack_alerts(ids): packs em vigor (não cancelados nem fora do prazo) a que restam
-- 2 sessões ou menos por marcar, ou cujo prazo acaba nos próximos 15 dias. Um pack já todo
-- usado só aparece enquanto a última sessão for recente (até 30 dias), para não ficar
-- para sempre. Só para a equipa; só nome do pack, números e datas.
-- =============================================================================

create function public.client_pack_alerts(p_ids uuid[])
returns table (client_id uuid, pack_id uuid, name text, sessions_total smallint,
               remaining integer, expires_on date)
language sql
stable
security definer
set search_path = ''
as $$
  with p as (
    select cp.client_id, cp.id, cp.name, cp.sessions_total, cp.expires_on,
           cp.sessions_total - private.pack_used(cp.id) as remaining
      from public.client_packs cp
     where cp.client_id = any (p_ids[1:500])
       and cp.cancelled_at is null
       and cp.starts_on <= private.lisbon_today()
       and (cp.expires_on is null or cp.expires_on >= private.lisbon_today())
  )
  select p.client_id, p.id, p.name, p.sessions_total, greatest(p.remaining, 0), p.expires_on
    from p
   where rls.is_staff()
     and (
       (p.remaining between 1 and 2)
       or (p.expires_on is not null and p.expires_on <= private.lisbon_today() + 15 and p.remaining > 0)
       or (p.remaining <= 0 and exists (
             select 1 from public.appointments a
              where a.client_pack_id = p.id and private.is_active_status(a.status)
                and a.starts_at >= now() - interval '30 days'))
     )
   order by p.client_id, p.expires_on nulls last;
$$;
comment on function public.client_pack_alerts(uuid[]) is
  'Packs a acabar (≤ 2 sessões por marcar) ou a expirar (≤ 15 dias), por cliente; só a equipa.';
revoke all on function public.client_pack_alerts(uuid[]) from public, anon;
grant execute on function public.client_pack_alerts(uuid[]) to authenticated;
