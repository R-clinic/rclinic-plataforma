-- =============================================================================
-- Site, 3.º pedido (pedido do Rodrigo, 2026-12-23): perguntas frequentes, horário das
-- turmas de Pilates com lugares livres e seguros/subsistemas aceites para reembolso.
--  * public.site_faqs: perguntas e respostas (gerais ou de uma especialidade), desligar
--    em vez de apagar; Definições → Site (site.manage). Só informação factual.
--  * public.site_pilates_classes(): turmas ativas (dia, hora, duração, lugares livres
--    para lugar fixo). Nunca nomes de alunos; o instrutor só aparece se estiver
--    visível no site.
--  * insurers.site_visible: entidades que aparecem no site (desligado por omissão).
--    A clínica não tem convenção: o texto do site explica o reembolso.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Perguntas frequentes
-- -----------------------------------------------------------------------------
create table public.site_faqs (
  id            uuid primary key default gen_random_uuid(),
  question      text not null check (length(btrim(question)) between 5 and 200),
  answer        text not null check (length(btrim(answer)) between 2 and 1500),
  discipline_id text references public.disciplines (id),
  sort          smallint not null default 0,
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
comment on table public.site_faqs is
  'Site: perguntas frequentes (gerais, ou de uma especialidade com discipline_id). Desligam-se, não se apagam.';

create trigger site_faqs_updated_at
  before update on public.site_faqs
  for each row execute function private.set_updated_at();

alter table public.site_faqs enable row level security;
create policy site_faqs_select on public.site_faqs
  for select to authenticated using (rls.is_staff());
create policy site_faqs_insert on public.site_faqs
  for insert to authenticated with check (rls.has_permission('site.manage'));
create policy site_faqs_update on public.site_faqs
  for update to authenticated
  using (rls.has_permission('site.manage'))
  with check (rls.has_permission('site.manage'));
grant select, insert, update on public.site_faqs to authenticated;
revoke delete, truncate on public.site_faqs from authenticated;
select audit.track('public.site_faqs');

-- Propostas (o Rodrigo revê): só como funciona a clínica, nada sobre resultados.
insert into public.site_faqs (question, answer, sort) values
  ('Como marco uma consulta?',
   'Online, na área de cliente, a qualquer hora: escolhe o serviço, o profissional e a hora livre. Também pode ligar ou passar pela receção.', 1),
  ('Posso mudar ou desmarcar uma consulta?',
   'Sim. Na área de cliente pode mudar ou desmarcar com a antecedência indicada lá; mais perto da hora, ligue para a receção.', 2),
  ('Recebo um lembrete?',
   'Sim, na véspera, por SMS ou email, com um link para confirmar que vem ou desmarcar.', 3),
  ('Que formas de pagamento aceitam?',
   'Dinheiro, Multibanco, MB WAY e transferência. Recebe sempre a fatura-recibo.', 4);

create function public.site_faqs()
returns table (id uuid, question text, answer text, slug text)
language sql
stable
security definer
set search_path = ''
as $$
  select f.id, f.question, f.answer, d.site_slug
    from public.site_faqs f
    left join public.disciplines d on d.id = f.discipline_id
   where f.is_active and (f.discipline_id is null or d.is_active)
   order by f.sort, f.created_at;
$$;

-- -----------------------------------------------------------------------------
-- Turmas de Pilates no site
-- -----------------------------------------------------------------------------
-- Uma linha por turma ativa hoje (ou a começar nos próximos 60 dias). Lugares livres =
-- lotação − lugares fixos em vigor ou já marcados para o futuro (nunca negativo).
create function public.site_pilates_classes()
returns table (id uuid, name text, weekday smallint, start_time time, duration_min smallint,
               capacity smallint, free_spots integer, instructor text, starts_on date)
language sql
stable
security definer
set search_path = ''
as $$
  with today as (select (now() at time zone 'Europe/Lisbon')::date as d)
  select t.id, t.name, t.weekday, t.start_time, t.duration_min, t.capacity,
         greatest(0, t.capacity - (
           select count(*) from public.class_memberships cm
            where cm.template_id = t.id
              and (cm.ends_on is null or cm.ends_on >= (select d from today))
         ))::integer,
         case when m.is_active and m.show_on_site then m.full_name end,
         -- Só para as turmas que ainda não começaram («Começa a …»).
         case when t.starts_on > (select d from today) then t.starts_on end
    from public.class_templates t
    join public.staff_members m on m.id = t.staff_id
   where t.is_active
     and (t.ends_on is null or t.ends_on >= (select d from today))
     and t.starts_on <= (select d from today) + 60
   order by t.weekday, t.start_time, t.name;
$$;

-- -----------------------------------------------------------------------------
-- Seguros e subsistemas no site
-- -----------------------------------------------------------------------------
alter table public.insurers add column site_visible boolean not null default false;
comment on column public.insurers.site_visible is
  'Aparece no site («Seguros e subsistemas»). Sem convenção: o utente pede o reembolso.';

create function public.site_insurers()
returns table (name text, kind text)
language sql
stable
security definer
set search_path = ''
as $$
  select i.name, i.kind from public.insurers i
   where i.is_active and i.site_visible
   order by i.sort, i.name;
$$;

revoke all on function public.site_faqs() from public;
revoke all on function public.site_pilates_classes() from public;
revoke all on function public.site_insurers() from public;
grant execute on function public.site_faqs() to anon, authenticated, service_role;
grant execute on function public.site_pilates_classes() to anon, authenticated, service_role;
grant execute on function public.site_insurers() to anon, authenticated, service_role;
