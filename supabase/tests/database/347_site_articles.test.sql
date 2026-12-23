-- Site: «Conselhos e novidades» — endereço fixo, publicação por data, quem escreve.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email) values
  ('a9470000-0000-0000-0000-000000000001', 'rec@art.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('59470000-0000-0000-0000-000000000001', 'a9470000-0000-0000-0000-000000000001', 'Rece Art', 'Rec', 'rec@art.pt', 'reception_basic');


insert into public.site_articles (title, summary, body)
values ('Postura ao computador: o essencial', 'Três ajustes simples ao posto de trabalho.',
        repeat('Texto informativo. ', 5));
select is((select slug from public.site_articles where title like 'Postura%'),
  'postura-ao-computador-o-essencial', 'o endereço sai do título, sem acentos');

insert into public.site_articles (title, summary, body)
values ('Postura ao computador: o essencial', 'Outro resumo com o mesmo título.',
        repeat('Texto informativo. ', 5));
select is((select count(*)::int from public.site_articles where slug like 'postura-ao-computador-o-essencial%'),
  2, 'título repetido dá outro endereço');
select ok(exists (select 1 from public.site_articles where slug = 'postura-ao-computador-o-essencial-2'),
  'o segundo leva -2');

update public.site_articles set title = 'Novo título do artigo', slug = 'outro'
 where slug = 'postura-ao-computador-o-essencial';
select ok(exists (select 1 from public.site_articles where slug = 'postura-ao-computador-o-essencial'
                  and title = 'Novo título do artigo'),
  'o endereço não muda ao mudar o título');

insert into public.site_articles (title, summary, body, published_on)
values ('Artigo marcado para mais tarde', 'Só aparece a partir da data.', repeat('Texto informativo. ', 5),
        (now() at time zone 'Europe/Lisbon')::date + 3);
insert into public.site_articles (title, summary, body, is_active)
values ('Artigo desligado pela equipa', 'Não aparece no site.', repeat('Texto informativo. ', 5), false);

set local role anon;
select is((select count(*)::int from public.site_articles()), 2,
  'visitantes só veem os ligados e já publicados');
select throws_ok($$ select * from public.site_articles $$, '42501', null,
  'visitantes não leem a tabela');
reset role;

select throws_ok($$ insert into public.site_articles (title, summary, body) values ('abc', 'curto', 'x') $$,
  '23514', null, 'título, resumo e texto têm tamanho mínimo');

-- Equipa sem site.manage não escreve.
select set_config('request.jwt.claims',
  json_build_object('sub', 'a9470000-0000-0000-0000-000000000001', 'role', 'authenticated', 'aal', 'aal1')::text, true);
set local role authenticated;
select throws_ok($$ insert into public.site_articles (title, summary, body)
                    values ('Artigo da receção', 'Resumo do artigo.', repeat('Texto informativo. ', 5)) $$,
  '42501', null, 'sem site.manage não cria artigos');
select throws_ok($$ delete from public.site_articles $$, '42501', null, 'nunca se apagam');
reset role;

select * from finish();
rollback;
