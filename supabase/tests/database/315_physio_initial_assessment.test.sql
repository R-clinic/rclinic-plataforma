-- Avaliação inicial da Fisioterapia com a estrutura do Rodrigo: um só modelo ativo
-- (queixas, início da dor, alterações presentes, antecedentes, alterações viscerais em
-- destaque com os órgãos a escolher); a anamnese e o exame antigos ficam desativados.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

select is(
  (select array_agg(f ->> 'id' order by n) from public.clinical_templates t,
     jsonb_array_elements(t.fields) with ordinality x(f, n)
    where t.name = 'Avaliação inicial — Fisioterapia' and t.is_active),
  array['queixa','inicio_dor','alteracoes','antecedentes','visceral_orgaos','visceral'],
  'perguntas pela ordem pedida');
select is(
  (select f ->> 'type' from public.clinical_templates t, jsonb_array_elements(t.fields) f
    where t.name = 'Avaliação inicial — Fisioterapia' and f ->> 'id' = 'visceral_orgaos'),
  'multi', 'órgãos: escolher vários');
select is(
  (select count(*)::int from public.clinical_templates t, jsonb_array_elements(t.fields) f
    where t.name = 'Avaliação inicial — Fisioterapia' and (f ->> 'highlight')::boolean),
  2, 'alterações viscerais em destaque');
select ok(
  (select (f ->> 'carry')::boolean from public.clinical_templates t, jsonb_array_elements(t.fields) f
    where t.name = 'Avaliação inicial — Fisioterapia' and f ->> 'id' = 'antecedentes'),
  'os antecedentes passam para a avaliação seguinte');
select is(
  (select name from public.clinical_templates
    where discipline_id = 'physio' and kind = 'anamnesis' and is_active
    order by sort, name limit 1),
  'Avaliação inicial — Fisioterapia', 'é o primeiro modelo proposto');
select is(
  (select count(*)::int from public.clinical_templates
    where discipline_id = 'physio' and is_active
      and name in ('Anamnese — Fisioterapia', 'Avaliação — Fisioterapia')),
  0, 'a anamnese e o exame antigos ficam desativados (não se apagam)');

select is(
  (select name from public.clinical_templates
    where discipline_id = 'physio' and kind = 'assessment' and is_active
    order by sort, name limit 1),
  'Mais detalhes — Fisioterapia', 'o separador «Mais detalhes» é o exame proposto');
select is(
  (select count(*)::int from public.clinical_templates t, jsonb_array_elements(t.fields) f
    where t.name = 'Mais detalhes — Fisioterapia'
      and f ->> 'id' in ('mecanismo','agravantes','aliviantes','medicacao','exames','red_flags',
                         'atividade','observacao','mobilidade','forca','testes','palpacao')),
  12, 'as perguntas antigas continuam, no separador ao lado');

select * from finish();
rollback;
