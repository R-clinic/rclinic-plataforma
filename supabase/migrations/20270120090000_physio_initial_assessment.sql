-- Avaliação inicial da Fisioterapia com a estrutura pedida pelo Rodrigo (2026-12-22):
-- queixas atuais/motivo da consulta (+ início da dor), alterações presentes, antecedentes
-- e alterações viscerais em destaque (órgãos a escolher); o resto num separador ao lado. Diagnóstico, objetivos, plano,
-- prognóstico e EVA já são secções próprias do formulário.
-- Os modelos anteriores ficam desativados (não se apagam: os registos guardam a sua cópia
-- e o administrador pode voltar a ligá-los em Definições → Modelos da ficha clínica).

insert into public.clinical_templates (discipline_id, kind, name, fields, sort) values
('physio', 'anamnesis', 'Avaliação inicial — Fisioterapia', '[
  {"id":"queixa","label":"Queixas atuais / motivo da consulta","type":"textarea"},
  {"id":"inicio_dor","label":"Início da dor","type":"text"},
  {"id":"alteracoes","label":"Alterações presentes","type":"textarea"},
  {"id":"antecedentes","label":"Antecedentes","type":"textarea","carry":true},
  {"id":"visceral_orgaos","label":"Alterações viscerais — órgãos influenciados","type":"multi","highlight":true,
   "options":["Fígado","Vesícula biliar","Estômago","Duodeno","Pâncreas","Baço","Intestino delgado",
              "Cólon (intestino grosso)","Rins","Bexiga","Útero / ovários","Próstata","Pulmões","Coração","Outro"]},
  {"id":"visceral","label":"Alterações viscerais — o que se observa","type":"textarea","highlight":true}
]'::jsonb, 0);

-- O resto (anamnese pormenorizada e exame) fica num separador «Mais detalhes», ao lado
-- (pedido do Rodrigo): modelo de exame da Fisioterapia, todas as perguntas opcionais.
insert into public.clinical_templates (discipline_id, kind, name, fields, sort) values
('physio', 'assessment', 'Mais detalhes — Fisioterapia', '[
  {"id":"mecanismo","label":"Mecanismo de lesão","type":"choice","options":["Traumático","Insidioso","Pós-cirúrgico","Outro"]},
  {"id":"agravantes","label":"O que agrava","type":"textarea"},
  {"id":"aliviantes","label":"O que alivia","type":"textarea"},
  {"id":"medicacao","label":"Medicação atual","type":"textarea"},
  {"id":"exames","label":"Exames complementares","type":"textarea"},
  {"id":"red_flags","label":"Sinais de alerta (perda de peso, dor noturna, alterações neurológicas…)","type":"yesno"},
  {"id":"atividade","label":"Profissão e atividade física","type":"textarea"},
  {"id":"observacao","label":"Observação / postura","type":"textarea"},
  {"id":"mobilidade","label":"Amplitudes articulares","type":"textarea"},
  {"id":"forca","label":"Força muscular","type":"textarea"},
  {"id":"testes","label":"Testes específicos","type":"textarea"},
  {"id":"palpacao","label":"Palpação","type":"textarea"}
]'::jsonb, 0);

-- Os novos ficam em primeiro; a anamnese e o exame antigos deixam de se propor.
update public.clinical_templates set sort = sort + 1
where discipline_id = 'physio' and kind in ('anamnesis', 'assessment')
  and name not in ('Avaliação inicial — Fisioterapia', 'Mais detalhes — Fisioterapia');
update public.clinical_templates set is_active = false
where discipline_id = 'physio'
  and ((kind = 'anamnesis' and name = 'Anamnese — Fisioterapia')
    or (kind = 'assessment' and name = 'Avaliação — Fisioterapia'));
