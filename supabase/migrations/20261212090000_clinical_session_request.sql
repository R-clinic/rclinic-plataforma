-- Pedido de sessões de fisioterapia (com os códigos dos atos): novo tipo de documento clínico.
-- Como os outros documentos, guarda-se tal como foi emitido e não muda. Os códigos são os de
-- fisioterapia, por isso este tipo só existe na especialidade de Fisioterapia.
alter table clinical.documents drop constraint documents_kind_check;
alter table clinical.documents
  add constraint documents_kind_check
  check (kind in ('report', 'unfitness', 'session_request'));
alter table clinical.documents
  add constraint documents_session_request_physio
  check (kind <> 'session_request' or discipline_id = 'physio');
