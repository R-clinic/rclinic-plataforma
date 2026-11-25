-- =============================================================================
-- 2.º fator opcional (decisão do Rodrigo, 2026-11-26) + bloqueio de tentativas
--
-- 1. O código da app de autenticação deixa de ser obrigatório, mas fica
--    preparado: basta `update private.auth_settings set require_mfa = true;`
--    para voltar a exigi-lo (base de dados e app seguem esta definição).
-- 2. Bloqueio temporário de uma conta depois de várias palavras-passe erradas.
--    O email é guardado só como resumo (hash), nunca em texto.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Definição: exigir 2.º fator?
-- -----------------------------------------------------------------------------
create table private.auth_settings (
  id          boolean primary key default true check (id),
  require_mfa boolean not null default false,
  updated_at  timestamptz not null default now()
);
comment on table private.auth_settings is
  'Uma só linha. require_mfa = true volta a exigir o código da app de autenticação à equipa.';
alter table private.auth_settings enable row level security;
insert into private.auth_settings (require_mfa) values (false);

-- Sem linha (nunca deve acontecer): exige 2.º fator, por precaução.
create function rls.require_mfa()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select s.require_mfa from private.auth_settings s), true);
$$;

create or replace function rls.is_staff()
returns boolean
language sql
stable
set search_path = ''
as $$
  select (not rls.require_mfa() or rls.has_mfa()) and rls.current_staff_id() is not null;
$$;

create or replace function rls.has_permission(p_code text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (not rls.require_mfa() or rls.has_mfa()) and coalesce(
    (select o.granted
       from public.staff_permission_overrides o
       join public.staff_members s on s.id = o.staff_id
      where s.user_id = auth.uid() and s.is_active and o.permission_code = p_code),
    exists (
      select 1
        from public.staff_members s
        join public.role_permissions rp on rp.role_id = s.role_id
       where s.user_id = auth.uid() and s.is_active and rp.permission_code = p_code
    ),
    false
  );
$$;

revoke all on function rls.require_mfa() from public, anon;
grant execute on function rls.require_mfa() to authenticated, service_role;

-- A app pergunta se deve pedir o código depois da palavra-passe.
create function public.auth_requires_mfa()
returns boolean
language sql
stable
set search_path = ''
as $$
  select rls.require_mfa();
$$;
revoke all on function public.auth_requires_mfa() from public, anon;
grant execute on function public.auth_requires_mfa() to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Bloqueio de tentativas de entrada
-- -----------------------------------------------------------------------------
create table private.login_attempts (
  email_hash   text primary key check (email_hash ~ '^[0-9a-f]{64}$'),
  failures     smallint not null default 0,
  locked_until timestamptz,
  updated_at   timestamptz not null default now()
);
comment on table private.login_attempts is
  'Tentativas falhadas por conta (email em SHA-256, nunca em texto). Só o servidor mexe.';
alter table private.login_attempts enable row level security;

-- Devolve até quando a conta está bloqueada (null = não está).
create function public.login_locked_until(p_email_hash text)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select a.locked_until
    from private.login_attempts a
   where a.email_hash = p_email_hash
     and a.locked_until > now();
$$;

-- Regista o resultado de uma tentativa. Devolve o bloqueio (se ficou bloqueada).
-- Regra: 8 falhas seguidas (num intervalo de 15 min) → bloqueio de 15 minutos.
create function public.login_register_attempt(p_email_hash text, p_success boolean)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row private.login_attempts%rowtype;
begin
  if p_email_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'email_hash inválido' using errcode = 'invalid_parameter_value';
  end if;

  if p_success then
    delete from private.login_attempts where email_hash = p_email_hash;
    return null;
  end if;

  insert into private.login_attempts as a (email_hash, failures, updated_at)
  values (p_email_hash, 1, now())
  on conflict (email_hash) do update
     set failures = case
                      when a.updated_at < now() - interval '15 minutes' then 1
                      else a.failures + 1
                    end,
         updated_at = now()
  returning * into v_row;

  if v_row.failures >= 8 then
    update private.login_attempts
       set locked_until = now() + interval '15 minutes', failures = 0
     where email_hash = p_email_hash
    returning * into v_row;
  end if;

  return case when v_row.locked_until > now() then v_row.locked_until end;
end;
$$;

revoke all on function public.login_locked_until(text) from public, anon, authenticated;
revoke all on function public.login_register_attempt(text, boolean) from public, anon, authenticated;
grant execute on function public.login_locked_until(text) to service_role;
grant execute on function public.login_register_attempt(text, boolean) to service_role;
