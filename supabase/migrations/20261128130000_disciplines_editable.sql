-- =============================================================================
-- Especialidades editáveis (pedido do Rodrigo, 2026-11-28): criar novas em
-- Definições → Serviços, com um texto curto para o site.
-- =============================================================================
alter table public.disciplines
  add column description text check (length(description) <= 300);
comment on column public.disciplines.description is 'Texto curto mostrado no site (Especialidades).';

update public.disciplines set description = case id
  when 'physio' then 'Avaliação e tratamento de dores e lesões, e reabilitação depois de uma lesão ou cirurgia.'
  when 'pilates' then 'Aulas em grupos pequenos, com horário fixo semanal, em dois estúdios próprios.'
  when 'speech' then 'Avaliação e acompanhamento da comunicação, linguagem, fala e deglutição.'
  when 'psychology' then 'Consultas de psicologia para crianças, jovens e adultos.'
  when 'nutrition' then 'Consultas de nutrição e acompanhamento alimentar.'
end
where description is null;

-- O site passa a ler o texto da base de dados.
drop function public.site_disciplines();
create function public.site_disciplines()
returns table (id text, name text, short_label text, description text)
language sql
stable
security definer
set search_path = ''
as $$
  select d.id, d.name, d.short_label, d.description
    from public.disciplines d where d.is_active order by d.sort, d.name;
$$;
revoke all on function public.site_disciplines() from public;
grant execute on function public.site_disciplines() to anon, authenticated, service_role;
