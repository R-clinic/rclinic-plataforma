-- =============================================================================
-- Site: «Conselhos e novidades» (7.ª das novas ideias do site, pedido do Rodrigo, 2026-12-23).
--  * public.site_articles: artigos curtos escritos pela equipa (Definições → Site,
--    site.manage). Endereço (/conselhos/<slug>) dado pelo título ao criar e que não muda
--    depois (links partilhados continuam a funcionar). Desligar, nunca apagar.
--    Data de publicação: só aparece a partir desse dia (hora de Lisboa).
--  * public.site_articles(): o que os visitantes leem (anon). Só informação factual
--    (dúvidas 24–25); a página leva sempre o aviso «não substitui uma consulta».
-- Não vêm artigos de exemplo: os textos são da equipa.
-- =============================================================================

create table public.site_articles (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null default '' unique
                  check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 70),
  title         text not null check (length(btrim(title)) between 5 and 120),
  summary       text not null check (length(btrim(summary)) between 10 and 300),
  body          text not null check (length(btrim(body)) between 50 and 12000),
  discipline_id text references public.disciplines (id),
  published_on  date not null default (now() at time zone 'Europe/Lisbon')::date,
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
comment on table public.site_articles is
  'Site: «Conselhos e novidades». Endereço fixo (slug); desligam-se, não se apagam. Só informação factual.';

create index site_articles_published on public.site_articles (published_on desc) where is_active;

-- Endereço a partir do título ao criar (sem repetir); depois nunca muda.
create function private.site_articles_slug()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  base text;
  candidate text;
  n int := 1;
begin
  if tg_op = 'UPDATE' then
    new.slug := old.slug;
    return new;
  end if;
  base := left(btrim(regexp_replace(
    translate(lower(coalesce(new.title, '')),
      'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn'),
    '[^a-z0-9]+', '-', 'g'), '-'), 64);
  base := btrim(base, '-');
  if base = '' then
    base := 'artigo';
  end if;
  candidate := base;
  while exists (select 1 from public.site_articles a where a.slug = candidate) loop
    n := n + 1;
    candidate := base || '-' || n;
  end loop;
  new.slug := candidate;
  return new;
end;
$$;

create trigger site_articles_slug
  before insert or update on public.site_articles
  for each row execute function private.site_articles_slug();

create trigger site_articles_updated_at
  before update on public.site_articles
  for each row execute function private.set_updated_at();

alter table public.site_articles enable row level security;
create policy site_articles_select on public.site_articles
  for select to authenticated using (rls.is_staff());
create policy site_articles_insert on public.site_articles
  for insert to authenticated with check (rls.has_permission('site.manage'));
create policy site_articles_update on public.site_articles
  for update to authenticated
  using (rls.has_permission('site.manage'))
  with check (rls.has_permission('site.manage'));
grant select, insert, update on public.site_articles to authenticated;
revoke delete, truncate on public.site_articles from authenticated;
select audit.track('public.site_articles');

-- Visitantes: artigos ligados e já publicados (mais recentes primeiro), com a especialidade.
create function public.site_articles()
returns table (id uuid, slug text, title text, summary text, body text,
               published_on date, discipline_slug text, discipline_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.slug, a.title, a.summary, a.body, a.published_on,
         d.site_slug, d.name
    from public.site_articles a
    left join public.disciplines d on d.id = a.discipline_id
   where a.is_active
     and a.published_on <= (now() at time zone 'Europe/Lisbon')::date
     and (a.discipline_id is null or d.is_active)
   order by a.published_on desc, a.created_at desc
   limit 200;
$$;

revoke all on function public.site_articles() from public;
grant execute on function public.site_articles() to anon, authenticated, service_role;
