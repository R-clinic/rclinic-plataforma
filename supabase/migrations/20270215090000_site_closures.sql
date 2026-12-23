-- Site: aviso de encerramento no topo das páginas.
-- Os visitantes veem só os dias fechados dos próximos 21 dias (a contar de hoje, em Lisboa)
-- e se é feriado nacional; nunca o motivo escrito pela equipa (pode ser interno).
create function public.site_closures()
returns table (day date, holiday boolean)
language sql
stable
security definer
set search_path = ''
as $$
  with today as (select (now() at time zone 'Europe/Lisbon')::date as d)
  select c.day, c.holiday
    from public.clinic_closures c
   where c.day between (select d from today) and (select d from today) + 21
   order by c.day;
$$;
comment on function public.site_closures() is
  'Site: dias fechados dos próximos 21 dias (sem o motivo).';
revoke all on function public.site_closures() from public;
grant execute on function public.site_closures() to anon, authenticated, service_role;
