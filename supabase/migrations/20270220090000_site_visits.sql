-- =============================================================================
-- Site: visitas sem cookies (6.ª das novas ideias do site; escolha do Rodrigo: «Contador
-- nosso, sem fornecedor», 2026-12-23).
--  * public.site_visits: só contagens por dia × página × o quê (página vista, clique em
--    «Marcar», clique no telefone) × origem (Google, outra pesquisa, redes sociais, direto,
--    outro sítio, dentro do site) × aparelho (telemóvel/computador). Nada de cookies, IP,
--    identificadores, navegador ou hora: não há dados pessoais. Sem auditoria (só números).
--  * public.site_visit_add(...): o servidor (/api/visita) acrescenta 1; limite diário para
--    que alguém não encha a tabela.
--  * public.site_visit_stats(de, até): números para Relatórios → Site (reports.view).
-- =============================================================================

create table public.site_visits (
  day     date not null,
  path    text not null check (path ~ '^/([a-z0-9]+(-[a-z0-9]+)*(/[a-z0-9]+(-[a-z0-9]+)*)?)?$' and length(path) <= 90),
  kind    text not null check (kind in ('view', 'book', 'call')),
  source  text not null check (source in ('google', 'search', 'social', 'direct', 'other', 'internal')),
  device  text not null check (device in ('mobile', 'desktop')),
  hits    integer not null default 0 check (hits >= 0),
  primary key (day, path, kind, source, device)
);
comment on table public.site_visits is
  'Site: contagens por dia (páginas vistas, cliques em Marcar/telefone), origem e aparelho. Sem dados pessoais.';

alter table public.site_visits enable row level security;
-- Sem políticas: ninguém lê linhas diretamente (só pelas funções).

-- Máximo de contagens por dia (proteção contra quem chame o endereço em ciclo).
create function public.site_visit_add(p_path text, p_kind text, p_source text, p_device text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  today date := (now() at time zone 'Europe/Lisbon')::date;
begin
  if p_path is null or length(p_path) > 90
     or p_path !~ '^/([a-z0-9]+(-[a-z0-9]+)*(/[a-z0-9]+(-[a-z0-9]+)*)?)?$'
     or p_kind not in ('view', 'book', 'call')
     or p_source not in ('google', 'search', 'social', 'direct', 'other', 'internal')
     or p_device not in ('mobile', 'desktop') then
    return;
  end if;
  if (select coalesce(sum(v.hits), 0) from public.site_visits v where v.day = today) >= 100000 then
    return;
  end if;
  insert into public.site_visits (day, path, kind, source, device, hits)
  values (today, p_path, p_kind, p_source, p_device, 1)
  on conflict (day, path, kind, source, device)
  do update set hits = public.site_visits.hits + 1;
end;
$$;

revoke all on function public.site_visit_add(text, text, text, text) from public;
grant execute on function public.site_visit_add(text, text, text, text) to anon, authenticated, service_role;

-- Relatórios → Site: totais, por dia, por página, por origem e por aparelho.
create function public.site_visit_stats(p_from date, p_to date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not rls.has_permission('reports.view') then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then
    raise exception 'período inválido' using errcode = '22023', hint = 'site_stats_range';
  end if;
  return (
    with v as (
      select * from public.site_visits where day between p_from and p_to
    )
    select jsonb_build_object(
      'views', coalesce((select sum(hits) from v where kind = 'view'), 0),
      'book', coalesce((select sum(hits) from v where kind = 'book'), 0),
      'call', coalesce((select sum(hits) from v where kind = 'call'), 0),
      'by_day', coalesce((
        select jsonb_agg(jsonb_build_object('day', d.day, 'views', d.views, 'book', d.book) order by d.day)
          from (select day,
                       sum(hits) filter (where kind = 'view') as views,
                       sum(hits) filter (where kind = 'book') as book
                  from v group by day) d), '[]'::jsonb),
      'by_path', coalesce((
        select jsonb_agg(jsonb_build_object('path', p.path, 'views', p.views, 'book', p.book, 'call', p.call)
                         order by p.views desc nulls last, p.path)
          from (select path,
                       coalesce(sum(hits) filter (where kind = 'view'), 0) as views,
                       coalesce(sum(hits) filter (where kind = 'book'), 0) as book,
                       coalesce(sum(hits) filter (where kind = 'call'), 0) as call
                  from v group by path) p), '[]'::jsonb),
      'by_source', coalesce((
        select jsonb_object_agg(s.source, s.n)
          from (select source, sum(hits) as n from v where kind = 'view' and source <> 'internal'
                 group by source) s), '{}'::jsonb),
      'by_device', coalesce((
        select jsonb_object_agg(d.device, d.n)
          from (select device, sum(hits) as n from v where kind = 'view' group by device) d), '{}'::jsonb)
    )
  );
end;
$$;

revoke all on function public.site_visit_stats(date, date) from public;
grant execute on function public.site_visit_stats(date, date) to authenticated, service_role;
