-- =============================================================================
-- Site: uma página por especialidade e «O que nos distingue» (pedido do Rodrigo, 2026-12-23).
--  * disciplines.site_slug: endereço da página (/especialidades/fisioterapia); fica igual
--    mesmo que o nome mude (os links do Google não se perdem).
--  * disciplines.site_for_whom («Em que podemos ajudar») e site_approach («Como
--    trabalhamos»): textos editáveis em Definições → Serviços → Especialidades.
--  * public.site_highlights: pontos de «O que nos distingue» na página inicial
--    (Definições → Site; desligam-se, não se apagam).
-- Os textos que vêm aqui são uma PROPOSTA para o Rodrigo rever. Publicidade em saúde:
-- só informação factual (dúvidas 24–25).
-- =============================================================================

alter table public.disciplines
  add column site_slug text unique
    check (site_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(site_slug) <= 40),
  add column site_for_whom text check (length(site_for_whom) <= 1000),
  add column site_approach text check (length(site_approach) <= 2000);
comment on column public.disciplines.site_slug is
  'Endereço da página da especialidade no site (/especialidades/<slug>). Dado ao criar; não muda com o nome.';
comment on column public.disciplines.site_for_whom is 'Site: «Em que podemos ajudar».';
comment on column public.disciplines.site_approach is 'Site: «Como trabalhamos».';

-- Nome → endereço: minúsculas, sem acentos, palavras separadas por hífen.
create function private.site_slugify(t text)
returns text
language sql
immutable
set search_path = ''
as $$
  select left(btrim(regexp_replace(
    translate(lower(coalesce(t, '')),
      'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn'),
    '[^a-z0-9]+', '-', 'g'), '-'), 40);
$$;

-- Especialidade nova (ou antiga sem endereço): o endereço sai do nome, sem repetir.
-- SECURITY DEFINER: quem gere o catálogo não pode chamar funções de private diretamente.
create function private.disciplines_site_slug()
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
  if new.site_slug is not null then
    return new;
  end if;
  base := private.site_slugify(new.name);
  if base = '' then
    base := 'especialidade';
  end if;
  candidate := base;
  while exists (select 1 from public.disciplines d
                 where d.site_slug = candidate and d.id is distinct from new.id) loop
    n := n + 1;
    candidate := left(base, 36) || '-' || n;
  end loop;
  new.site_slug := candidate;
  return new;
end;
$$;

create trigger disciplines_site_slug
  before insert or update on public.disciplines
  for each row execute function private.disciplines_site_slug();

update public.disciplines set site_slug = case id
  when 'physio' then 'fisioterapia'
  when 'pilates' then 'pilates'
  when 'speech' then 'terapia-da-fala'
  when 'psychology' then 'psicologia'
  when 'nutrition' then 'nutricao'
end
where id in ('physio', 'pilates', 'speech', 'psychology', 'nutrition') and site_slug is null;
-- As outras (criadas à mão) recebem o endereço pelo trigger.
update public.disciplines set site_slug = null where site_slug is null;

-- Textos propostos (o Rodrigo revê e muda em Definições → Serviços).
update public.disciplines set
  site_for_whom = case id
    when 'physio' then 'Dores nas costas e no pescoço, lesões desportivas, recuperação depois de uma cirurgia ou de uma fratura, e problemas dos músculos e das articulações.'
    when 'pilates' then 'Quem quer trabalhar a postura, a força e a flexibilidade, e quem terminou a fisioterapia e quer continuar ativo.'
    when 'speech' then 'Crianças com atrasos na fala ou na linguagem, dificuldades na leitura e na escrita ou gaguez, e adultos com alterações da voz ou da deglutição.'
    when 'psychology' then 'Crianças, jovens e adultos que procuram apoio psicológico.'
    when 'nutrition' then 'Quem quer mudar hábitos alimentares, gerir o peso ou adaptar a alimentação a uma fase da vida ou à prática de desporto.'
  end,
  site_approach = case id
    when 'physio' then E'A primeira consulta começa por ouvir e avaliar: o que sente, desde quando e o que piora ou alivia.\n\nDaí sai um plano com objetivos, explicado de forma simples. Nas sessões seguintes juntamos o tratamento a exercícios, que também pode fazer em casa, e voltamos a avaliar ao longo do acompanhamento.'
    when 'pilates' then E'Aulas em grupos pequenos, com horário fixo todas as semanas, em dois estúdios próprios.\n\nPode começar com uma aula experimental.'
    when 'speech' then E'Começamos por uma avaliação.\n\nO plano é combinado com a família (ou com a própria pessoa) e inclui sugestões para praticar em casa.'
    when 'psychology' then E'As consultas são individuais e confidenciais.\n\nA primeira serve para conhecer o motivo da procura e combinar a forma de acompanhamento.'
    when 'nutrition' then E'Na primeira consulta fazemos uma avaliação e falamos sobre a sua rotina.\n\nO plano alimentar é ajustado ao seu dia a dia e revisto nas consultas seguintes.'
  end
where id in ('physio', 'pilates', 'speech', 'psychology', 'nutrition')
  and site_for_whom is null and site_approach is null;

-- O site lê também o endereço e os textos novos.
drop function public.site_disciplines();
create function public.site_disciplines()
returns table (id text, name text, short_label text, description text,
               slug text, for_whom text, approach text)
language sql
stable
security definer
set search_path = ''
as $$
  select d.id, d.name, d.short_label, d.description, d.site_slug, d.site_for_whom, d.site_approach
    from public.disciplines d where d.is_active order by d.sort, d.name;
$$;
revoke all on function public.site_disciplines() from public;
grant execute on function public.site_disciplines() to anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- «O que nos distingue»
-- -----------------------------------------------------------------------------
create table public.site_highlights (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (length(btrim(title)) between 2 and 80),
  body        text not null check (length(btrim(body)) between 2 and 500),
  sort        smallint not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
comment on table public.site_highlights is
  'Site: pontos de «O que nos distingue» na página inicial (só os ativos, pela ordem). Desligam-se, não se apagam.';

create trigger site_highlights_updated_at
  before update on public.site_highlights
  for each row execute function private.set_updated_at();

alter table public.site_highlights enable row level security;
create policy site_highlights_select on public.site_highlights
  for select to authenticated using (rls.is_staff());
create policy site_highlights_insert on public.site_highlights
  for insert to authenticated with check (rls.has_permission('site.manage'));
create policy site_highlights_update on public.site_highlights
  for update to authenticated
  using (rls.has_permission('site.manage'))
  with check (rls.has_permission('site.manage'));
grant select, insert, update on public.site_highlights to authenticated;
revoke delete, truncate on public.site_highlights from authenticated;
select audit.track('public.site_highlights');

insert into public.site_highlights (title, body, sort) values
  ('Várias especialidades no mesmo espaço',
   'Fisioterapia, Pilates, terapia da fala, psicologia e nutrição lado a lado. Quando faz sentido, os profissionais combinam entre si o seu acompanhamento.', 1),
  ('Consultas individuais',
   'Cada consulta é só sua, num gabinete próprio, e sempre que possível com o mesmo profissional.', 2),
  ('Avaliar antes de tratar',
   'O acompanhamento começa por uma avaliação. O plano é-lhe explicado e revisto ao longo do caminho.', 3),
  ('Marcar quando lhe dá jeito',
   'Marque, mude ou desmarque online, e receba um lembrete na véspera.', 4);

create function public.site_highlights()
returns table (id uuid, title text, body text)
language sql
stable
security definer
set search_path = ''
as $$
  select h.id, h.title, h.body from public.site_highlights h
   where h.is_active order by h.sort, h.created_at;
$$;
revoke all on function public.site_highlights() from public;
grant execute on function public.site_highlights() to anon, authenticated, service_role;
