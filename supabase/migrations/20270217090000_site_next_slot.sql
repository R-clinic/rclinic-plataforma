-- Site: «Próxima vaga online» na página de cada especialidade.
-- A primeira hora livre que um cliente novo pode marcar online (as mesmas regras da área de cliente:
-- portal aberto, serviços «todos os clientes», profissionais com marcações online, antecedência e
-- dias fechados), procurada nos próximos 21 dias. Só a hora: nunca quem, nem o serviço.
create function public.site_next_slot(p_slug text)
returns timestamptz
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_disc  text;
  v_today date := (now() at time zone 'Europe/Lisbon')::date;
  v_day   date;
  v_best  timestamptz;
begin
  if not coalesce((select is_open from public.portal_settings), false) then
    return null;
  end if;
  select id into v_disc from public.disciplines
   where site_slug = p_slug and is_active and id <> 'pilates';
  if v_disc is null then
    return null;
  end if;
  for v_day in select generate_series(v_today, v_today + 21, interval '1 day')::date loop
    select min(sl.starts_at) into v_best
      from public.services s
      cross join lateral private.portal_slots(s.id, null, v_day) sl
     where s.discipline_id = v_disc
       and s.is_active
       and s.online_booking = 'everyone';
    if v_best is not null then
      return v_best;
    end if;
  end loop;
  return null;
end;
$$;
comment on function public.site_next_slot(text) is
  'Site: primeira hora livre online de uma especialidade (21 dias), só a hora.';
revoke all on function public.site_next_slot(text) from public;
grant execute on function public.site_next_slot(text) to anon, authenticated, service_role;
