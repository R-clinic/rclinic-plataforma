# RGPD — dados tratados e fornecedores

Documento de trabalho (não é aconselhamento jurídico). Validar com jurista — ver
`docs/DUVIDAS-LEGAIS.md`.

## Responsável pelo tratamento

Rclinic (dados da empresa a preencher: denominação, NIF, morada, contacto RGPD).

## Categorias de dados

| Categoria                                              | Exemplos                                                                           | Fase | Notas                                                                                                                                                              |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Identificação e contacto                               | nome, telemóvel, email, NIF, data de nascimento                                    | 1–2  | Base para marcações e faturação.                                                                                                                                   |
| Marcações e frequência                                 | horas, serviços, faltas, créditos                                                  | 1–3  | Indiretamente revelam que a pessoa é doente → tratar com o mesmo cuidado.                                                                                          |
| Pagamentos e faturação                                 | valores, método, número da fatura                                                  | 3    | Dados de cartão **nunca** passam pela plataforma (ficam no fornecedor de pagamentos).                                                                              |
| Consentimentos                                         | finalidade, sim/não, origem, quem registou, data                                   | 2–4  | Por finalidade (lembretes, promoções SMS/email, inquéritos, fotografias); só de acrescentar.                                                                       |
| Mensagens enviadas                                     | canal, telemóvel/email, texto, estado, data                                        | 4    | Texto **sem dados de saúde** (só dia/hora); só quem gere as mensagens vê o registo.                                                                                |
| Inquérito de satisfação                                | respostas (0–10, estrelas, sim/não, comentário), data, especialidade, profissional | 4    | Só com o consentimento «inquéritos»; resultados sem nomes de clientes; por profissional (médias e profissional de cada comentário) só o administrador (dúvida 33). |
| **Dados de saúde** (categoria especial, art. 9.º RGPD) | ficha clínica, anamnese, exercícios, anexos                                        | 6    | Esquema separado, acesso só pela equipa que acompanha o doente, cada consulta registada.                                                                           |
| Dados de menores                                       | dependentes                                                                        | 2    | Geridos pelo encarregado até aos 16 anos (a confirmar).                                                                                                            |
| Registo de ponto da equipa                             | entradas, saídas, pausas, dentro/fora da clínica                                   | 2B   | Nunca coordenadas; só o próprio e quem gere o RH veem; nada se apaga (prazo: dúvida 21).                                                                           |
| Ausências da equipa e comprovativos                    | férias, faltas, baixas, documentos                                                 | 2B   | **Comprovativos = saúde**: só administrador e quem ele autorizar; aberturas registadas.                                                                            |
| Fotografias da equipa no site                          | fotografia, quem registou a autorização e quando                                   | 2C   | Só com a autorização da pessoa (registada); tirar do site a qualquer momento; sem dados da câmara (dúvida 40).                                                     |

## Medidas técnicas em vigor

- Base de dados na UE (Supabase, Irlanda — eu-west-1); funções da Vercel em Dublin (`dub1`).
- Row Level Security em **todas** as tabelas, com teste automático que falha se alguma ficar sem.
- Registo de auditoria (`audit.log`): quem criou/alterou/apagou/consultou, **sem guardar valores**.
- Nada de dados de saúde em logs, URLs, notificações push, WhatsApp ou SMS. Os lembretes (Fase 4) dizem só
  o dia e a hora — nunca o serviço, a especialidade ou o profissional. As notificações da app para a equipa
  não têm o nome do cliente.
- Campanhas só para quem deu consentimento (promoções SMS/email), com link "deixar de receber" em cada uma
  (fica registado como nova linha de consentimento).
- Segredos só em variáveis de ambiente; deteção automática de segredos no código (gitleaks).
- Equipa com palavra-passe forte (12+, maiúsculas, minúsculas, algarismos) e bloqueio de 15 min após 8
  tentativas erradas. Segundo fator preparado mas **desligado por agora** (dúvida legal n.º 18).
- Cabeçalhos de segurança no site; sem Google Fonts nem rastreadores de terceiros.
- Cópias de segurança diárias (Supabase Pro) — restauro a testar na Fase 0.
- Staging só com dados fictícios.
- **Ficha clínica (Fase 6A)**: tabelas no esquema `clinical`, **fechado à API** (sem permissões diretas);
  tudo passa por funções que verificam o acesso. Vê e escreve quem acompanha o utente (marcação/aula ou
  acompanhamento aberto); os outros só leem depois de indicar um motivo (registado, 12 h); especialidades
  reservadas (Psicologia) só com autorização do profissional; cada abertura da ficha fica no `audit.log`;
  registos fechados ao fim de 24 h (correções = acrescentos); nada se apaga. Rascunho da AIPD: `docs/AIPD.md`.
- **6B**: anexos clínicos verificados pelo conteúdo (não pela extensão) e guardados na base de dados (UE);
  consentimentos guardam o texto exato assinado e a assinatura; respostas do portal só a perguntas do modelo;
  documentos emitidos não se alteram; declaração de presença sem especialidade por omissão.

## Fornecedores (subcontratantes) e contratos de tratamento de dados

| Fornecedor                                                            | Para quê                                                                            | Dados pessoais?                                                                                               | Localização dos dados               | Contrato (DPA)                                                            | Estado                                                        |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ----------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Supabase                                                              | Base de dados, autenticação, ficheiros                                              | Sim (todos)                                                                                                   | UE (Irlanda, eu-west-1)             | DPA disponível no painel do Supabase                                      | 🔴 assinar ao criar a conta Pro                               |
| Vercel                                                                | Alojamento do site e funções                                                        | Em trânsito (pedidos)                                                                                         | Funções em Dublin; empresa dos EUA  | DPA da Vercel                                                             | 🔴 aceitar ao criar a conta Pro                               |
| GitHub                                                                | Código-fonte                                                                        | **Não** (proibido pôr dados reais no repositório)                                                             | EUA                                 | —                                                                         | n/a                                                           |
| Google Workspace (emails da equipa)                                   | Caixas de correio `@rclinicvagos.pt`                                                | Sim (emails trocados com clientes; **sem dados de saúde**)                                                    | UE/EUA (Google)                     | Cloud Data Processing Addendum (aceitar na consola)                       | 🔴 conta por criar                                            |
| Brevo (email)                                                         | Confirmações, convites, lembretes, declarações pedidas (PDF)                        | Sim (email, nome; **declarações em anexo podem ter dados de saúde**, dúvida 36)                               | UE (França/Alemanha)                | DPA da Brevo (aceitar ao criar a conta)                                   | 🔴 conta por criar                                            |
| SMS (a escolher: Brevo ou fornecedor PT)                              | Lembretes, avisos de vaga                                                           | Sim (telemóvel, primeiro nome, dia/hora)                                                                      | Exigir UE                           | A definir (aceitar ao criar a conta)                                      | Fase 4 — modo de teste                                        |
| Serviços de notificações dos navegadores (Google FCM, Apple, Mozilla) | Entregar as notificações da app                                                     | Mensagem **cifrada** (só o aparelho a lê); sem dados de saúde                                                 | Varia (EUA/UE)                      | Termos do navegador (não há DPA; o conteúdo vai cifrado)                  | Fase 4 — falta a chave (VAPID)                                |
| Google / Apple (entrar com conta Google ou Apple — opcional)          | Identificar o cliente ao entrar                                                     | Sim (nome e email que o cliente autoriza partilhar)                                                           | EUA/UE                              | Termos do fornecedor (o cliente escolhe usar; responsáveis independentes) | Por ligar (`CLIENT_OAUTH_PROVIDERS`)                          |
| Calendário pessoal da equipa (Google, Apple… — opcional)              | Ver as próprias horas ocupadas                                                      | Só da própria pessoa da equipa: início/fim e «Ocupado»                                                        | Do fornecedor que a pessoa escolher | Termos do fornecedor (a pessoa escolhe; sem dados de clientes)            | Feito (cada um liga/desliga)                                  |
| Google — Places API (avaliações no site — opcional)                   | Ler a nota e as avaliações públicas da clínica no Google Maps para a página inicial | Não envia dados de clientes (só o Place ID da clínica); mostra nomes públicos de quem avaliou, sem os guardar | EUA (Google; cláusulas-tipo da UE)  | Termos da Google Maps Platform (aceitar ao criar a chave)                 | 🔴 desligado até haver chave e o «sim» do jurista (dúvida 37) |
| Meta — WhatsApp Cloud API                                             | Lembretes, vagas                                                                    | Sim (telemóvel, nome)                                                                                         | Meta (EUA/UE)                       | Termos WhatsApp Business                                                  | Fase 4                                                        |
| Pagamentos online (a escolher: ifthenpay, Eupago ou easypay)          | MB WAY e referência Multibanco                                                      | Sim (valor, telemóvel MB WAY; **nunca** o que se paga)                                                        | Exigir PT/UE                        | A definir (aceitar ao criar a conta)                                      | Parte A feita — modo de teste                                 |
| Moloni (faturação)                                                    | Faturas-recibo certificadas (AT)                                                    | Sim (nome, NIF, morada, email; serviço e valor pagos)                                                         | PT (confirmar no contrato)          | Termos/DPA do Moloni (aceitar ao criar a conta)                           | 🔴 conta por criar (modo de teste)                            |
| Fornecedor de IA (a escolher)                                         | Anamnese assistida                                                                  | **Sim — saúde**                                                                                               | Exigir UE                           | Obrigatório antes de usar                                                 | Fase 6                                                        |
| Zappy                                                                 | Sistema atual (migração)                                                            | Sim                                                                                                           | —                                   | Verificar contrato atual e pedir exportação/eliminação no fim             | Fase 7                                                        |

## Direitos dos titulares (a implementar)

- Acesso / portabilidade: ficha do cliente → «Mais» → «Exportar os dados deste cliente» (ficheiro JSON; administrador e
  gerente; registado). Sem notas internas (não se entregam) e sem ficha clínica (entregue à parte pelo profissional); responder no máximo em 1 mês (art. 12.º, n.º 3; dúvida 39).
- Retificação: o cliente edita contactos no portal; a receção edita o resto.
- Apagamento: só após os prazos legais de conservação (dúvida n.º 5); até lá, anonimização
  de contactos de marketing a pedido.
- Retirada de consentimento de marketing: no portal, a qualquer momento.
