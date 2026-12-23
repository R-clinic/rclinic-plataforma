-- Registo de auditoria à vista do administrador (permissão `audit.view`).
-- O registo (`audit.log`) já guarda quem, quando, o quê (tabela + id) e que colunas mudaram,
-- nunca valores. Esta migração só acrescenta a LEITURA, por uma função:
--   * public.audit_log_list(de, até, pessoa, cliente, tipo, limite, início)
-- O cliente de cada linha descobre-se pela tabela (coluna client_id), sem copiar dados.
-- Cada consulta ao registo também fica registada (quem viu o registo de auditoria).

-- Consultas registadas com o id do CLIENTE (não o da linha).
create function private.audit_client_views()
returns table (table_schema text, table_name text)
language sql
immutable
set search_path = ''
as $$
  values ('public', 'clients'), ('clinical', 'record'), ('clinical', 'extras'),
         ('clinical', 'exercise_plans')
$$;

-- Tabelas com auditoria (trigger audit_changes) e com coluna client_id.
create function private.audit_client_tables()
returns table (table_schema text, table_name text, id_type text)
language sql
stable
set search_path = ''
as $$
  select n.nspname::text, c.relname::text, format_type(ida.atttypid, ida.atttypmod)
    from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    join pg_attribute ca on ca.attrelid = c.oid and ca.attname = 'client_id' and not ca.attisdropped
    join pg_attribute ida on ida.attrelid = c.oid and ida.attname = 'id' and not ida.attisdropped
   where t.tgname = 'audit_changes'
$$;

-- De que cliente é esta linha do registo? (null = não é de um cliente ou já não se sabe)
create function private.audit_record_client(p_schema text, p_table text, p_record text)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_type   text;
  v_client uuid;
begin
  if p_record is null then
    return null;
  end if;
  if exists (select 1 from private.audit_client_views() v
              where v.table_schema = p_schema and v.table_name = p_table) then
    if p_schema = 'public' and p_table = 'clients' then
      return p_record::uuid;
    end if;
    -- clinical.exercise_plans também é tabela: a consulta usa o id do cliente, a mudança o do plano.
    if exists (select 1 from public.clients where id = p_record::uuid) then
      return p_record::uuid;
    end if;
  end if;
  if p_schema = 'clinical' and p_table = 'addenda' then
    select e.client_id into v_client
      from clinical.addenda a join clinical.entries e on e.id = a.entry_id
     where a.id = p_record::uuid;
    return v_client;
  end if;
  if p_schema = 'clinical' and p_table = 'exercise_plan_items' then
    select p.client_id into v_client
      from clinical.exercise_plan_items i join clinical.exercise_plans p on p.id = i.plan_id
     where i.id = p_record::uuid;
    return v_client;
  end if;
  select t.id_type into v_type
    from private.audit_client_tables() t
   where t.table_schema = p_schema and t.table_name = p_table;
  if v_type is null then
    return null;
  end if;
  execute format('select client_id from %I.%I where id = $1::%s', p_schema, p_table, v_type)
    into v_client using p_record;
  return v_client;
exception
  when invalid_text_representation or numeric_value_out_of_range then
    return null;
end;
$$;

-- Todas as linhas (tabela + id) que pertencem a um cliente: usado para filtrar o registo.
create function private.audit_client_keys(p_client uuid)
returns table (table_schema text, table_name text, record_id text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  t record;
begin
  return query select v.table_schema, v.table_name, p_client::text from private.audit_client_views() v;
  for t in select * from private.audit_client_tables() loop
    return query execute format(
      'select %L::text, %L::text, id::text from %I.%I where client_id = $1',
      t.table_schema, t.table_name, t.table_schema, t.table_name) using p_client;
  end loop;
  return query
    select 'clinical'::text, 'addenda'::text, a.id::text
      from clinical.addenda a join clinical.entries e on e.id = a.entry_id
     where e.client_id = p_client;
  return query
    select 'clinical'::text, 'exercise_plan_items'::text, i.id::text
      from clinical.exercise_plan_items i join clinical.exercise_plans p on p.id = i.plan_id
     where p.client_id = p_client;
end;
$$;

-- Leitura do registo. Datas em hora de Lisboa (dia inteiro), no máximo 366 dias.
--   p_staff:  só o que esta pessoa da equipa fez/viu
--   p_client: só o que diz respeito a este cliente
--   p_kind:   'view' (consultas) ou 'change' (criar, mudar, apagar); null = tudo
create function public.audit_log_list(
  p_from   date,
  p_to     date,
  p_staff  uuid default null,
  p_client uuid default null,
  p_kind   text default null,
  p_limit  int default 100,
  p_offset int default 0
)
returns table (
  id              bigint,
  occurred_at     timestamptz,
  actor_kind      text,          -- staff, client, removed (conta apagada) ou system
  actor_staff_id  uuid,
  actor_name      text,
  action          text,
  table_schema    text,
  table_name      text,
  record_id       text,
  changed_columns text[],
  client_id       uuid,
  client_name     text,
  total           bigint
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_from  timestamptz;
  v_to    timestamptz;
  v_actor uuid;
begin
  if not rls.has_permission('audit.view') then
    raise exception 'Sem permissão para ver o registo de auditoria'
      using errcode = 'insufficient_privilege';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then
    raise exception 'Período inválido (no máximo um ano)'
      using errcode = 'check_violation', hint = 'audit_range';
  end if;
  if p_kind is not null and p_kind not in ('view', 'change') then
    raise exception 'Tipo inválido' using errcode = 'check_violation', hint = 'audit_kind';
  end if;
  v_from := (p_from::timestamp) at time zone 'Europe/Lisbon';
  v_to := ((p_to + 1)::timestamp) at time zone 'Europe/Lisbon';
  if p_staff is not null then
    select s.user_id into v_actor from public.staff_members s where s.id = p_staff;
    if v_actor is null then
      return; -- pessoa sem conta: nunca fez nada na plataforma
    end if;
  end if;

  return query
  with base as (
    select l.*
      from audit.log l
     where l.occurred_at >= v_from and l.occurred_at < v_to
       and (v_actor is null or l.actor_id = v_actor)
       and (p_kind is null
            or (p_kind = 'view' and l.action = 'VIEW')
            or (p_kind = 'change' and l.action <> 'VIEW'))
       and (p_client is null
            or (l.table_schema, l.table_name, l.record_id) in
               (select k.table_schema, k.table_name, k.record_id from private.audit_client_keys(p_client) k))
  ),
  page as (
    select b.*, count(*) over () as total
      from base b
     order by b.occurred_at desc, b.id desc
     limit least(greatest(coalesce(p_limit, 100), 1), 500)
    offset greatest(coalesce(p_offset, 0), 0)
  ),
  resolved as (
    select p.*, private.audit_record_client(p.table_schema, p.table_name, p.record_id) as client_id
      from page p
  )
  select r.id, r.occurred_at,
         case when s.id is not null then 'staff'
              when ac.id is not null then 'client'
              when r.actor_id is not null then 'removed' -- conta que já não existe
              else 'system' end,
         s.id,
         coalesce(s.full_name, ac.full_name),
         r.action, r.table_schema, r.table_name, r.record_id, r.changed_columns,
         r.client_id, c.full_name, r.total
    from resolved r
    left join public.staff_members s on s.user_id = r.actor_id
    left join public.clients ac on ac.user_id = r.actor_id and s.id is null
    left join public.clients c on c.id = r.client_id
   order by r.occurred_at desc, r.id desc;

  -- Quem consulta o registo também fica registado.
  perform audit.record_view('audit', 'log', p_client::text);
end;
$$;

comment on function public.audit_log_list(date, date, uuid, uuid, text, int, int) is
  'Registo de auditoria (só audit.view): quem, quando, o quê e que colunas; nunca valores.';

revoke all on function public.audit_log_list(date, date, uuid, uuid, text, int, int) from public, anon;
grant execute on function public.audit_log_list(date, date, uuid, uuid, text, int, int) to authenticated;
