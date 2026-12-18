-- Chave das tarefas automáticas: gerada na BD, enviada no cabeçalho, confirmada pela app.
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

select ok(length((select value from private.app_config where key = 'cron_secret')) = 64,
  'a chave existe (64 carateres hex)');
select ok((private.cron_headers() ->> 'x-cron-secret') = (select value from private.app_config where key = 'cron_secret'),
  'o cabeçalho leva a chave');
select ok(public.cron_secret_valid((select value from private.app_config where key = 'cron_secret')),
  'a chave certa é aceite');
select ok(not public.cron_secret_valid('errada') and not public.cron_secret_valid('') and not public.cron_secret_valid(null),
  'chave errada, vazia ou nula é recusada');
select ok(not has_function_privilege('authenticated', 'public.cron_secret_valid(text)', 'execute')
      and has_function_privilege('service_role', 'public.cron_secret_valid(text)', 'execute'),
  'só o servidor confirma a chave');

select * from finish();
rollback;
