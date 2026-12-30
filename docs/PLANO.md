# Plano — Plataforma Rclinic + Pilates

Versão de 2026-11-25. Junta o plano inicial com as respostas do Rodrigo.
Decisões técnicas e convenções: ver `CLAUDE.md`.

## Fases

| Fase | Conteúdo                                                                                                                                                                                                           | Estado                                                                                                                       |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| 0    | Preparação: repositório, testes, CI, Supabase, Vercel, documentação, escolha de fornecedores                                                                                                                       | Quase (faltam contas Brevo, SMS, Moloni e planos Pro)                                                                        |
| 1    | Base: contas da equipa, permissões, serviços, profissionais, salas, agenda sem conflitos                                                                                                                           | Feita                                                                                                                        |
| 2    | Portal do cliente: registo aberto, marcação online, ver/cancelar/reagendar                                                                                                                                         | Feita (portal fechado até o abrir)                                                                                           |
| 2B   | **Equipa (RH)**: picagem de ponto (aparelho da clínica + PIN), férias com aprovação (bloqueiam a agenda), faltas e baixas com comprovativo, resumo mensal para o contabilista. Substitui a picagem da `rclinicapp` | Feita, falta experimentar                                                                                                    |
| 2C   | **Site da clínica** (rclinicvagos.pt): Início, Pilates, Contactos, promoções; dados em Definições → Site                                                                                                           | No ar, faltam os dados reais                                                                                                 |
| 3A   | **Pilates**: turmas, aulas, lugares fixos, aulas avulsas, reposições, lista de espera, aula experimental, mensalidades e acerto anual                                                                              | Feita, falta experimentar                                                                                                    |
| 3B   | **Recebimentos, packs, dívidas e Caixa** (feito); faturação no Moloni (feita, modo de teste); pagamentos online (partes A e B feitas, modo de teste; C por fazer)                                                  | Parte 1 feita                                                                                                                |
| 4    | Mensagens: lembretes SMS/email, avisos de marcação, notificações na app, campanhas com consentimento                                                                                                               | Feita, em modo de teste (faltam Brevo e SMS)                                                                                 |
| 5    | Convenções e seguros (relatórios já feitos)                                                                                                                                                                        | Partes 1 e 2 feitas (seguros na ficha, credenciais, fatura com códigos, reembolso); convenção direta só quando houver acordo |
| 6    | Clínico: ficha, avaliação estruturada, consentimento informado, anexos, questionário, gráficos, exercícios (assistente de IA depois da dúvida 9)                                                                   | Feita, sem dados reais até haver 2.º fator, DPAs e teste de restauro                                                         |
| 7    | Migração do Zappy, testes e arranque em paralelo                                                                                                                                                                   | Parte 1 feita (importar a lista de clientes); faltam marcações, packs, dívidas e fichas                                      |

### Fase 0 — Preparação: "feito" quando

- [x] Repositório com Next.js + TypeScript + Tailwind e esqueleto de PWA (manifesto, ícones).
- [x] Testes: Vitest, Playwright (computador + telemóvel) e pgTAP a passar localmente.
- [x] CI no GitHub: formatação, lint, tipos, testes, build, testes no navegador, testes da BD
      e deteção de segredos.
- [x] Migração inicial: extensões, esquemas internos, auditoria, guarda de RLS.
- [x] `CLAUDE.md`, `.env.example`, `docs/` (plano, dúvidas legais, RGPD, migração, guia de contas).
- [x] CI verde no GitHub (2026-11-25).
- [x] Supabase de testes (`rclinic-staging`, gratuito, Irlanda eu-west-1) criado e com as migrações aplicadas.
- [ ] Supabase de produção (Pro) — mais tarde, antes de dados reais.
- [x] Vercel ligado ao GitHub: https://rclinic-plataforma.vercel.app
- [ ] Abrir no telemóvel e "Adicionar ao ecrã principal" (confirmação do Rodrigo).
- [ ] Restauro de uma cópia de segurança testado (passos em `docs/GUIA-CONTAS.md` §6, verificação `supabase/restore-check.sql`; precisa do Supabase Pro).
- [ ] Decisão escrita do programa de faturação (Vendus / InvoiceXpress / Moloni), validada
      com o contabilista. Comparação pronta: `docs/FATURACAO.md`.

### Fase 1 — progresso

- [x] **Parte 1 — base de dados**: equipa, perfis e permissões (com exceções por pessoa e
      2.º fator — hoje desligado por interruptor), especialidades, salas reais, serviços (duração, intervalo,
      paralelo), horários, encerramentos, ausências, clientes (dados administrativos),
      marcações e ocupação sem conflitos. 73 testes pgTAP + teste de concorrência.
- [x] **Parte 2 — entrada da equipa**: palavra-passe, ativação da app de autenticação
      (código QR), código em cada sessão, sair, recuperar palavra-passe por email, links
      de convite. Área da equipa fechada a quem não entrou, a quem não é da equipa e a
      quem não confirmou o código. Testes no navegador para todo o percurso.
- [x] **Parte 3 — ecrãs**:
  - [x] 3a. Agenda: dia (por profissional ou sala), semana, mês; 15/30/60 min; menu de
        colaboradores; cor por profissional; ausências e encerramentos; linha da hora atual;
        janela da marcação (estado, cancelar, nota interna).
  - [x] 3b. Nova marcação (botão ou clique na grelha) e reagendar; procura e criação rápida
        de cliente; sala sugerida; conflitos com "marcar na mesma" e "marcar fora do horário".
  - [x] 3c. Clientes: lista com pesquisa (nome, telemóvel, email, NIF, n.º Zappy), ficha
        administrativa, criar/editar com validação (NIF, código postal, telefones) e aviso
        de duplicados, desativar/reativar, marcações do cliente; cada abertura de ficha
        fica registada (quem e quando).
  - [x] 3d. Definições: equipa (convite por email, cor, perfil, especialidades, horário
        semanal, ausências, serviços que faz, salas preferidas, exceções de permissões),
        serviços (duração, intervalo, preço, paralelo, salas, quem faz), salas (capacidade,
        atribuição automática) e dias fechados (aviso se já houver marcações). Proteções:
        fica sempre um administrador; o perfil Administrador não perde permissões.

### Fase 2 — Portal do cliente: regras (Rodrigo, 2026-11-26)

- Cancelar ou reagendar no portal **até 12 h antes**; depois disso, só pela receção.
- O cliente **pode escolher o profissional ou "qualquer um"** (vê mais horas livres).
- Marcar online com **pelo menos 2 h de antecedência** e **até 60 dias** à frente.
- Só os serviços com "Marcação online" ligada aparecem; os que pedem confirmação ficam
  "por confirmar" até a receção aceitar. Nunca há sobreposições pelo portal.
- Valores editáveis pelo administrador (Definições).
- Conta própria a partir dos 16 anos (dúvida n.º 6); menores pela conta do encarregado (mais tarde).
- Os emails do portal em português e com o nome da Rclinic precisam do **domínio** + fornecedor
  de email antes de abrir a clientes reais.

### Fase 2 — progresso

- [x] 2a. Base de dados: contas de clientes, regras do portal, horas livres, marcar/cancelar/
      reagendar online (tudo verificado na BD).
- [x] 2b. Ecrãs: criar conta (confirmação por email, 16+ anos), entrar, recuperar palavra-passe,
      as minhas marcações, marcar (serviço → profissional ou "qualquer um" → dia → hora),
      mudar de hora e cancelar (até 12 h antes). Página provisória "Os teus dados".
- [x] 2c. Definições → Portal (abrir/fechar, 12 h, 2 h, 60 dias, máximo por cliente); aviso na
      agenda das marcações online por confirmar.

### Fase 2B — Equipa (RH): pedido do Rodrigo (2026-11-26)

- **Picagem de ponto** num **computador/tablet da clínica** (ou telemóvel), cada pessoa com o
  seu **PIN**. Garantia de estar na clínica: **localização no momento de picar** (guarda-se só
  "dentro/fora") e/ou **rede da clínica** — ligáveis nas Definições. Sem biometria. Entradas, saídas e pausas; correções só pelo administrador, com
  motivo e o original guardado; resumo mensal de horas vs. horário.
- **Férias com aprovação**: pedido → aprovação do administrador → ausência na agenda
  (bloqueia marcações; lista das marcações a remarcar). Mapa anual e saldo de dias
  (dias por ano configuráveis).
- **Faltas e baixas**: tipo + período + comprovativo. Comprovativos de baixa = **dados de
  saúde** → só o administrador vê (dúvida n.º 22). A baixa bloqueia a agenda e lista os
  clientes a remarcar.
- **Resumo para o contabilista**: horas, faltas, férias e baixas do mês, para exportar.
- A **`rclinicapp`** deixa de ser usada para picar o ponto; não há histórico a importar.
- Comprovativos: só o administrador e quem ele autorizar (permissão pessoa a pessoa).
- Registo de ponto guardado **5 anos** (decisão do Rodrigo); nada se apaga antes.

### Fase 2B — progresso

- [x] Base de dados: PIN, registo de ponto só de acrescentar (correções com motivo), rede e/ou
      localização da clínica, pedidos de férias/ausências, aprovação → ausência na agenda (bloqueia
      novas marcações; lista as existentes), comprovativos só para quem tem autorização.
- [x] Ecrãs: picar o ponto (aparelho da clínica e telemóvel), o meu ponto e férias, RH → ponto de
      todos (correções), RH → férias e ausências (aprovar, registar baixas, mapa do mês,
      comprovativos), RH → resumo do mês + exportação para Excel, Definições → Ponto e férias.

### Fase 2C — Site da clínica: progresso

- [x] Endereços separados: `rclinicvagos.pt` (e `www.`) = site; `agenda.rclinicvagos.pt` = plataforma
      (o `proxy.ts` reencaminha o que estiver no endereço errado).
- [x] Páginas: Início (especialidades, espaço, como marcar, equipa, promoções), Pilates, Contactos.
      Só aparece o que estiver preenchido; sem fotografias por agora.
- [x] Definições → Site (permissão `site.manage`): morada, telefone, email, horário, mapa, dados
      legais (empresa, NIF, ERS), texto de Pilates; promoções e novidades com datas de início/fim
      (ligar/desligar sem apagar); quem aparece na equipa e com que função.
- [x] Registos DNS de `rclinicvagos.pt` e `www` (2026-11-27).
- [ ] Dados reais (o Rodrigo preenche em Definições → Site).
- [ ] Publicidade em saúde e obrigações do site: dúvidas 24–25.
- [x] **Avaliações do Google** (2026-12-22): secção «O que dizem de nós» na página inicial (nota média, até 5
      avaliações pela ordem do Google, «Ver todas» e «Deixar uma avaliação»), ligada em Definições → Site com o
      Place ID; a chave `GOOGLE_PLACES_API_KEY` só na Vercel. Desligada até o jurista responder (dúvida 37).
- [x] **Melhorar o site, 1.º pedido** (2026-12-23): uma página por especialidade (`/especialidades/<endereço>`,
      «Em que podemos ajudar», «Como trabalhamos», quem acompanha, «Marcar …»), secção «O que nos distingue»
      na página inicial, «Marcar» já com a especialidade escolhida (também depois de entrar) e dados para o
      Google e o WhatsApp (morada/telefone em schema.org, imagem de partilha, mapa do site). Textos propostos
      por nós, à espera das notas do Rodrigo.
- [x] **Melhorar o site, 2.º pedido** (2026-12-23): fotografias do espaço (Definições → Site, até 12 à vista;
      página inicial ou página de uma especialidade; a primeira da página inicial vai para o topo) e da equipa
      (cartões «A equipa» e «Quem o acompanha», só com a autorização da pessoa registada, dúvida 40). Reduzidas
      no navegador (1600 px, sem dados da câmara), guardadas na base de dados, `/fotos/<id>` em cache.
- [ ] Fotografias verdadeiras (o Rodrigo carrega; sem clientes nas fotografias).
- [x] **Melhorar o site, 3.º pedido** (2026-12-23): perguntas frequentes editáveis (página inicial e especialidades),
      horário das turmas de Pilates com lugares livres em `/pilates`, seguros e subsistemas («Mostrar no site»).
- [x] **Aviso de encerramento no site** (2026-12-23): faixa no topo com os dias fechados das próximas 3 semanas
      (Definições → Encerramentos), sem o motivo. Outras ideias propostas: página de cada profissional, próxima vaga,
      «Ligamos-lhe», preços, visitas sem cookies, artigos.
- [x] **Profissionais dentro de cada especialidade** (2026-12-23): apresentação curta e «Marcar com …» (marcação online
      já com a pessoa escolhida). A seguir: próxima vaga, «Ligamos-lhe», visitas sem cookies, artigos.
- [x] **Próxima vaga online** (2026-12-23): na página de cada especialidade, a primeira hora livre para marcar online.
- [x] **«Ligamos-lhe»** (2026-12-23): pedido de contacto no site (nome, telemóvel, melhor altura) que aparece à receção no «Hoje»; dados apagados 30 dias depois (dúvida 41).
- [x] **«Conselhos e novidades»** (2026-12-23): artigos curtos da equipa em /conselhos, na página inicial e na da especialidade, com o aviso «não substitui uma consulta».
- [x] **Visitas ao site** (2026-12-23): contador próprio sem cookies nem IP, em Relatórios → Site (dúvida 42).

### Fase 3A — Pilates: regras (Rodrigo, 2026-11-27)

- Mensalidade **sempre igual** (4 aulas por mês por cada vez por semana); **sem packs**.
  No fim do ano conta-se o que houve a mais (meses com 5 semanas) e **o cliente paga a
  diferença** (Pilates → Acerto anual; faturação: dúvida n.º 26).
- Lista de espera com dois prazos: vaga de **uma aula** → o 1.º da lista tem **2 h** para
  aceitar (perto da aula avisam-se todos e fica quem aceitar primeiro); **lugar fixo** livre →
  **24 h**. Editáveis em Definições → Pilates.
- Até haver pagamentos online (3B), a **receção regista os pagamentos** (dinheiro, MB WAY,
  multibanco…) e a fatura-recibo continua a sair no programa de faturação.

### Fase 3A — progresso

- [x] Base de dados: turmas (horário fixo), aulas geradas 8 semanas à frente (hora de Lisboa,
      ocupam o estúdio e o instrutor), lugares fixos, inscrições (fixo, avulsa, reposição,
      experimental), reposições em livro-razão, lista de espera, mensalidades, pagamentos só de
      acrescentar, acerto anual; dias fechados cancelam as aulas (com reposição).
- [x] Equipa (menu **Pilates**, endereço `/aulas`): semana de aulas, janela da aula (presenças,
      juntar aluno, desmarcar, lista de espera, cancelar aula), turmas e lugares fixos,
      mensalidades (pagamentos), acerto anual; Pilates na ficha do cliente; Definições → Pilates.
- [x] Agenda do Pilates: carregar numa hora livre → «Criar turma aqui» ou «Aula só neste dia» (2026-12-22).
- [x] Portal (**Pilates**): as minhas aulas, desmarcar (com/sem reposição), usar reposições,
      lista de espera e aceitar vagas, aula experimental.
- [x] Avisos por SMS/email quando abre uma vaga (Fase 4, 2026-12-02; em modo de teste até haver
      fornecedor).

### Revisão (2026-11-28)

- [x] Site público em cache (atualiza ao guardar em Definições → Site, ou de hora a hora).
- [x] Tarefas automáticas do Pilates na base de dados (pg_cron, de 15 em 15 min).
- [x] Segurança: avisos do Supabase revistos (os restantes são funções que verificam quem as chama,
      de propósito), teste que fixa o que anónimos e clientes podem chamar, Content-Security-Policy.
- [x] Desempenho: índices em falta, política de acesso mais leve; Lighthouse 97–100 (velocidade) e
      100 (acessibilidade) no site, entrada, agenda, Pilates e definições.
- [ ] Antes de dados reais: planos Pro (cópias de segurança, proteção de palavras-passe divulgadas),
      emails em PT (Brevo), 2.º fator, alertas de erros (feitos a 2026-12-22 sem fornecedor novo: Definições → Pronto para arrancar?).
- [ ] Antes de dados reais (revisão de 2026-12-30, opinião de um programador): repositório do GitHub **privado**,
      2FA e códigos de recuperação no GitHub, Supabase e Vercel, segundo dono na Supabase, AIPD validada pelo jurista.
      Nos minutos de testes: no `main`, o conteúdo igual a um ramo já testado não repete os testes pesados.

### Comparação com o Zappy (gravação do Rodrigo, 2026-11-27)

Feito: repetir marcações (frequência + "até"), copiar/cortar e colar, arrastar; serviços do Zappy no staging.
Por fazer (por ordem de utilidade para a receção):

- [x] Menu rápido ao clicar numa marcação (Chegou, Faltou, Concluída, Cancelar, Ver ficha, Copiar, Cortar).
- [x] Semana com uma coluna por profissional dentro de cada dia (2026-12-22; no telemóvel um dia de cada vez). Intervalo de 5 min: não (decisão do Rodrigo).
- [x] Lista de clientes: idade, aniversário, última/próxima marcação, estado (ativo/perdido/potencial),
      filtro A–Z, exportar (administrador e gerente).
- [x] **Juntar fichas duplicadas** (administrador e gerente; tudo passa para a ficha que fica, a outra fica desativada).
- [ ] Feriados nacionais automáticos nos encerramentos.
- [x] Ficha do cliente: sexo, profissão, "como nos conheceu" com sugestões, separadores (Resumo, Marcações, Conta e
      pagamentos, Pilates, Consentimentos e mensagens).
- [ ] N.º do Cartão de Cidadão na ficha: só depois de o jurista confirmar (dúvida n.º 16).
- [ ] Formulário: vários serviços seguidos, "Guardar e criar nova", desconto.
- [x] Fase 4: consentimentos RGPD por finalidade (lembretes, marketing, inquéritos, fotografias) + relatório (2026-12-02).
- [x] Fase 3B: packs de fisioterapia (ex.: 20 sessões, pressoterapia), dívida, recebimentos (2026-11-30).
- [ ] Fase 5: comissões por profissional (%), relatórios (marcações, recebimentos, dívida, caixa).
- [x] Relatório financeiro: despesas (à mão, fixas, Excel do contabilista), EBITDA, margem e indicadores (2026-12-21).
- [x] Relatório financeiro, 2.ª parte: **Margens** por especialidade e por profissional (custo de cada profissional, por mês ou por sessão; só o administrador).
- [x] **Comissões** por profissional: percentagem do valor de todas as consultas realizadas (mesmo por pagar), total do mês em Relatórios → Margens e no Excel.
- Notas internas do Zappy têm informação clínica: na migração vão para a ficha clínica, não para a agenda.

### Fase 3B — progresso (2026-11-30)

- [x] Packs (Definições → Packs): sessões, preço, prazo, serviços; venda e pagamento na ficha do cliente.
- [x] Janela da marcação: pagar, usar uma sessão de um pack (e devolver), aviso de dívida.
- [x] Conta do cliente: packs, marcações por pagar, pagamentos com estado da fatura (por faturar / com NIF /
      consumidor final), registar e anular faturas.
- [x] Caixa (`/caixa`): totais por forma de pagamento e por estado da fatura, por faturar (aviso a 5 dias úteis),
      pagamentos do período, clientes com dívida. Portal: "Os meus packs".
- [x] Ligação ao Moloni (2026-12-06), em **modo de teste** até haver conta: Definições → Faturação (empresa, série,
      isenção M07, formas de pagamento, artigos, limite do consumidor final), "Emitir no Moloni" na Caixa (vários
      pagamentos na mesma fatura-recibo), emissão automática opcional ao registar o pagamento, fila com novas
      tentativas, PDF por email ao cliente, nota de crédito para corrigir. Falta: conta Moloni + chaves na Vercel,
      primeira emissão verdadeira acompanhada, dúvidas 19 e 31.
- [x] "Caixa" na agenda (2026-12-07, como no Zappy): venda rápida a partir da marcação ou do botão redondo da agenda
      (consulta + serviços/packs/outro, forma de pagamento ou dívida, NIF ou consumidor final, fatura-recibo no
      Moloni numa só fatura). Produtos com stock feitos (2026-12-22). Falta: rascunhos.
- [ ] IVA por artigo (para serviços que não sejam isentos): hoje todos isentos pelo Art. 9.º (contabilista).
- [x] Pagamentos online, parte A (2026-12-19, modo de teste): o cliente paga na área de cliente (Pagamentos) a
      mensalidade do Pilates, packs e consultas em dívida por MB WAY ou referência Multibanco; a receção envia
      um pedido de pagamento por email (link `/pagar/<código>` que só mostra o valor); o recebimento entra
      sozinho na Caixa («Online», separador «Pagamentos online») e pede a fatura-recibo no Moloni. Cada opção
      tem um interruptor (Definições → Pagamentos online), todas desligadas por omissão.
- [x] Pagamentos online, parte B (2026-12-19, modo de teste): pagar antes da consulta (opcional, «Pagar já» nas
      próximas marcações) e aula avulsa/experimental do Pilates («Aulas por pagar» → «Pagar agora»), cada uma com interruptor;
      paga e depois desmarcada fica «para rever» na Caixa.
- [x] Pagamentos online, parte C (2026-12-19, modo de teste): pagar ao marcar online, só por MB WAY, com a hora
      guardada 15 minutos (editável); sem pagamento a marcação é desmarcada sozinha e o cliente avisado.
- [ ] Escolher a empresa de pagamentos (ifthenpay, Eupago ou easypay; pedir propostas) e abrir conta.
- [x] Produtos vendidos na receção (Definições → Produtos e stock; «+ Produto» na Caixa; IVA: dúvida 35).

### Fase 4 — progresso (2026-12-02)

Decisões do Rodrigo: lembretes por **SMS + email**, na **véspera, até às 12:00** (hora editável); fornecedor
de SMS **a decidir depois** (custos: ~2,5–4,5 cêntimos por SMS + IVA; ver conversa de 2026-12-02).

- [x] Consentimentos por finalidade na ficha do cliente (receção/papel) e na área de cliente (Preferências);
      totais em Definições → Mensagens.
- [x] Lembretes na véspera (hora editável, dias antes, SMS/email, também Pilates se ligado) e avisos de vaga
      do Pilates; SMS sem acentos (1 SMS = 160 caracteres), só entre as 08:00 e as 21:00; sem dados de saúde.
- [x] Escolher especialidades e profissionais **sem lembretes** (Definições → Mensagens; também nas aulas, pelo
      instrutor; verificado outra vez no momento de enviar).
- [x] Fila na BD + tarefa automática de 5 em 5 min (pg_cron + pg_net → `/api/mensagens/enviar`); falhas tentam
      3 vezes; marcações canceladas entretanto não recebem.
- [x] Registo de envios (Definições → Mensagens e ficha do cliente), "Enviar agora" e mensagem de teste.
- [ ] Ligar o fornecedor: conta Brevo (email) e fornecedor de SMS → variáveis na Vercel (`.env.example`).
- [x] Parte 2 (2026-12-02): **avisos de marcação** por email (marcada, alterada, desmarcada) — na agenda com o
      visto "Avisar o cliente" (ligado por omissão; uma repetição = um só email com as datas), no portal sempre.
- [x] **Notificações na app** (push) para clientes (lembretes, avisos, vagas do Pilates) e equipa (marcações
      online na própria agenda, sem nome nem serviço); ligar em "A minha conta" / Preferências.
- [x] **Campanhas** (Definições → Campanhas): email ou SMS, só para quem autorizou promoções, grupos simples
      (todos, vieram nos últimos X meses, não vêm há X meses, alunos de Pilates), link "deixar de receber".
- [ ] Chaves das notificações (VAPID) na Vercel — o Rodrigo gera-as e põe-nas lá.
- [ ] WhatsApp (só se ainda fizer falta depois do SMS e das notificações).

### Agenda — lista de espera e resumo da marcação (2026-12-04)

Pedido do Rodrigo (antes das melhorias do Pilates):

- [x] Linha da hora atual atravessa **todos os dias** da agenda (mais forte no dia de hoje).
- [x] **Resumo ao passar o rato** numa marcação (como no Zappy, só no computador): cliente, contactos (só com
      permissão), serviço, dia e hora, profissional/sala, estado, notas e **estado do lembrete** (SMS/email).
- [x] **Lista de espera das consultas** (`/agenda/espera`): 4 urgências com prazos (Muito urgente 2 dias,
      Urgente 7, Normal 21, Pouco urgente sem prazo; editáveis em Definições → Lista de espera), especialidade
      e/ou serviço, profissionais preferidos (ou qualquer um), "lembrar-me em", nota. O que passou do prazo ou
      tem lembrete sobe para o topo e o número no botão "Lista de espera" da agenda fica vermelho.
- [x] A agenda **sugere quem chamar**: ao clicar numa hora livre (lista na janela da marcação) e ao cancelar
      uma marcação ("Esta hora ficou livre"). Nada é enviado aos clientes; a receção liga e marca. Marcar a
      partir da lista tira a pessoa da lista (fica em "Saíram da lista recentemente", pode voltar).
- [x] Atalho na ficha do cliente ("Pôr na lista de espera" / "Na lista de espera").

### Pilates — agenda própria, preçário e mensalidade a partir do lugar fixo (2026-12-04)

Pedido do Rodrigo ("avança com preços de exemplo"):

- [x] **Agenda do Pilates** (menu Pilates → Aulas): vista **Semana** (colunas = dias), **Dia** (colunas por
      **instrutor** ou por **sala**) e **Lista** (a de antes). Cada aula mostra a hora, o nome e a ocupação
      ("6/8", "8/8 cheia", "Cancelada"); carregar abre a aula. A agenda geral continua só com consultas: quem
      também tem agenda própria (ex.: Sofia) vê um bloco cinzento **"Pilates"** às horas das aulas, sem alunos.
- [x] **Preçário do Pilates** (Definições → Preçário → Pilates): Mensalidade 1×/2×/3× por semana, Aula avulsa,
      Aula experimental e Acerto anual (valor calculado). **Preços de exemplo** (40 €, 60 €, 75 €, 15 €, 10 €) —
      o Rodrigo muda-os. Isentos de IVA (artigo 9.º do CIVA, confirmado pelo contabilista); os campos de IVA por
      artigo chegam com a Moloni.
- [x] Cada pagamento do Pilates fica ligado ao **artigo** (e ao mês, nas mensalidades): a Caixa mostra
      "Mensalidade 2×/semana · dezembro de 2026" e fica **Por faturar** até se registar a fatura-recibo.
- [x] **Mensalidade nasce do lugar fixo**: no 1.º lugar fixo cria-se sozinha (vezes por semana = n.º de lugares,
      preço da tabela). Ao dar ou terminar outro lugar, a plataforma **propõe** a mudança (por omissão a partir do
      dia 1 do mês seguinte; as aulas a mais deste mês entram no acerto anual) e a receção confirma ou mantém.
      Preço diferente da tabela = **preço especial com motivo**. Ao deixar o último lugar fixo, a mensalidade
      **termina no fim do mês** (e uma mudança marcada para depois, ainda por pagar, é anulada).
- [x] **Vários meses** (Pilates → Mensalidades → Vários meses, 2026-12-05): 6 meses de cada vez, cada mês **Pago**,
      **Em dívida** (passou o dia limite, 8 por omissão, Definições → Pilates) ou **Por pagar**; numa mudança a meio do
      mês só conta a mensalidade mais recente. **Pagar vários meses de uma vez** (um recebimento por mês na Caixa).
- [x] **Dívida do Pilates** na ficha do cliente ("Pilates: mensalidades em dívida" + "Pagar mensalidades") e na
      Caixa → Dívidas ("inclui Pilates …").
- [x] **Área de cliente → Pilates → "A minha mensalidade"**: artigo e preço, mudança marcada, meses pagos / por
      pagar / em atraso (paga-se na receção; sem o motivo do preço especial).
- [ ] Depois: pagamentos online (Fase 3B, falta a conta), aviso ao cliente de mensalidade em atraso (decidir
      com o Rodrigo; hoje nada é enviado).

### Fase 1 — Base: "feito" quando

Testes automáticos provam que:

- duas marcações sobrepostas do mesmo profissional são recusadas (exceto serviços
  "permite paralelo", até ao limite configurado — por omissão 2);
- duas marcações sobrepostas no mesmo gabinete são recusadas;
- marcação cancelada liberta a hora;
- não se marca em férias/ausências nem fora do horário;
- dois pedidos simultâneos para a mesma hora → só um passa;
- ginásio (capacidade 4) e sauna (capacidade 3) aceitam até ao limite e recusam o seguinte;
- gabinetes marcados "excluir da atribuição automática" nunca são escolhidos automaticamente;
- horas livres certas na mudança de hora (março e outubro);
- cada perfil vê só o que a matriz de permissões permite; anónimos não veem nada;
- teste Playwright: rececionista entra, cria cliente, marca, tenta conflito (aviso claro), move.

## Decisões a partir das respostas do Rodrigo

| Tema                  | Decisão                                                                                                                                                                                                                                         |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Faturação             | Modelo "como o Zappy": a plataforma liga-se a um programa certificado AT (emite FT, FR, FS, RG, NC, proforma se disponível; IVA e isenções por linha; ATCUD, QR, SAF-T pelo programa). Faturas A4/PDF por email, impressão e portal.            |
| Programa de faturação | Comparar Vendus, InvoiceXpress e Moloni com contas de teste. O Zappy **não dá informação** sobre a conta Vendus (2026-11-26) → por omissão Moloni Flex; ver `docs/FATURACAO.md`.                                                                |
| IVA por artigo        | Como no Zappy: cada artigo (serviço, pack, mensalidade, produto) escolhe **isento + motivo** ou **taxa de IVA**. Hoje todos isentos (saúde); motivo exato a indicar pelo contabilista (dúvida n.º 1).                                           |
| Pagamentos            | Hoje: dinheiro e Multibanco (terminal). Fase 3: fornecedor PT com MB WAY, referência Multibanco e cartão; mensalidades automáticas por cartão ou débito direto.                                                                                 |
| WhatsApp              | API oficial da Meta só para lembretes da véspera e vagas de última hora; verificação do telemóvel por mensagem enviada pelo cliente (gratuita); botão manual "Enviar por WhatsApp" até lá. Nada de ferramentas não oficiais.                    |
| Zappy                 | +3000 fichas, ~500 ativas, exportável. Ver `docs/MIGRACAO.md`.                                                                                                                                                                                  |
| Gabinetes             | Gabinete fixo ou lista de preferências por profissional; opção por gabinete "excluir da atribuição automática"; receção pode sempre trocar. Marquesas fazem parte do gabinete.                                                                  |
| Capacidades           | Ginásio 4, sauna 3 (partilhada), estúdios Pilates 5 e 8 — tudo editável, também aula a aula.                                                                                                                                                    |
| Duração               | Duração por serviço (já inclui registos e limpeza) + intervalo extra opcional (0 por omissão).                                                                                                                                                  |
| Permissões            | Matriz editável pelo administrador, por perfil e por pessoa. Por omissão: receção vê tudo exceto relatórios de faturação; notas clínicas só para quem acompanha o doente (acesso extra só autorizado e registado).                              |
| Paralelo              | Serviços "permite paralelo": um profissional com até 2 utentes ao mesmo tempo (editável), podendo começar a horas diferentes.                                                                                                                   |
| Cancelamentos         | **Só no Pilates**: aviso > 24 h dá reposição válida 1 mês; aviso < 24 h ou falta perde a aula. Restantes serviços sem penalização. Regras configuráveis por serviço.                                                                            |
| Pilates               | Lugares **fixos** (mensalidade 1×/2× semana), **livres** (marcação na hora por quem tem crédito) e **reposições**. Opção "inscrições abrem a [dia/hora]". Vaga libertada → lista de espera e avisos de última hora. Aula experimental gratuita. |
| Dependentes           | Conta própria a partir dos 16 anos; antes, gerida pelo encarregado de educação. Uma criança pode estar em várias contas.                                                                                                                        |
| Convenções            | Nenhuma hoje; o modelo de dados prevê-as (entidades, tabelas de preços, comparticipação). Entram na Fase 5.                                                                                                                                     |

## Pedidos depois das maquetas (2026-11-25)

Maquetas: https://claude.ai/artifact/A8g2oYYj3wbZ6PrsKZzZRQ

- Agenda com vistas **dia / semana / mês** e intervalos **15 min / 30 min / 1 h** (Fase 1).
- **Cor por profissional**, escolhida ao criar a conta ou depois; especialidade como etiqueta (Fase 1).
  → `staff_members.calendar_color`.
- Janela da marcação ao estilo do Zappy: estado (por confirmar, confirmada, chegou, faltou,
  cancelada), sala, serviços com duração/preço/desconto, notas internas, histórico de quem
  criou/alterou, pagamento (Fase 1; pagamento na Fase 3).
- Da marcação: acesso à **ficha do cliente** e à **ficha clínica** (anamnese por modelo de
  especialidade, avaliação, registos de sessão, exercícios, anexos, consentimentos) — só a
  equipa que acompanha (Fase 6, a confirmar se sobe de prioridade).
- **Declarações** de presença (utente ou acompanhante) e de inaptidão temporária, geradas em
  PDF a partir da marcação e guardadas nos documentos do cliente → `issued_documents`
  (tipo, cliente, marcação, emitido por, versão do modelo, ficheiro). Dúvidas legais n.º 14 e 15.
- Ficha do cliente com os campos úteis do Zappy: referência antiga, profissional preferido,
  dívida, telemóvel alternativo, origem, observação visível na agenda, dados de faturação
  (nome na fatura, NIF, morada).

## Arranque (2026-11-25)

- O Rodrigo só deixa o Zappy quando **tudo** estiver a funcionar: agenda, portal, Pilates,
  pagamentos, faturação, mensagens, ficha clínica e migração (incluindo as fichas de
  tratamento do Zappy). A ordem das fases mantém-se; o "arranque" é no fim da Fase 7.
- **Leitura do Cartão de Cidadão** na receção: necessária. Hipóteses técnicas a estudar na
  Fase 1/2 (o navegador não lê o cartão sozinho):
  1. pequeno programa auxiliar no computador da receção que usa o software oficial do CC e
     passa os dados à plataforma;
  2. autenticação com o CC/Chave Móvel Digital via Autenticação.gov (exige adesão formal).
     Dados a guardar e base legal: dúvida legal n.º 16.
     A clínica ainda **não tem leitor**: comprar um leitor USB compatível com o Cartão de Cidadão
     quando a solução estiver escolhida. O programa auxiliar tem de funcionar em Mac e Windows.

## Ficha clínica — decisões (2026-11-25)

Conteúdo aprovado pelo Rodrigo: resumo e alertas; acompanhamentos (episódios) com alta;
anamnese com modelo por especialidade; avaliação e plano (**escala EVA** de base + mapa do
corpo; outras escalas configuráveis); registos de sessão; reavaliações com gráfico de
evolução; exercícios partilhados no portal; anexos; consentimentos; documentos (relatórios,
declarações); assistente de IA opcional (só depois da validação legal); histórico do Zappy.

- **Psicologia:** notas visíveis só aos psicólogos; outros profissionais só com autorização
  do psicólogo (registada).
- **Consentimento informado:** assinado num **tablet** na clínica.
- **Questionário antes da consulta:** sim, preenchido pelo utente no portal e revisto pelo
  profissional.
- **Correções:** registos editáveis durante 24 h; depois ficam fechados e as correções são
  acrescentos com data e autor (o original nunca desaparece).
- O Rodrigo vai enviar os modelos em branco que usa hoje no Zappy.

### Fase 6A — progresso (2026-11-29)

Começada antes das Fases 3B–5 (pedido do Rodrigo). Feito:

- [x] Esquema `clinical` fechado à API; acesso só por funções; cada abertura registada.
- [x] Quem acompanha (marcação/aula/acompanhamento) vê e escreve; outros só leem com motivo (12 h).
- [x] Psicologia (e outras especialidades marcadas "reservada") só com autorização do profissional.
- [x] Alertas; acompanhamentos com equipa e alta; anamnese/avaliação/reavaliação com modelos; registos de
      sessão ligados à marcação (link na agenda); EVA; mapa do corpo (frente/costas).
- [x] Correções: 24 h pelo autor; depois acrescentos. Nada se apaga.
- [x] Modelos propostos por especialidade, editáveis em Definições → Clínica → Modelos da ficha clínica.
- [x] Rascunho da AIPD (`docs/AIPD.md`).

### Fase 6B — progresso (2026-11-29)

- [x] Anexos (PDF/imagens, tipo verificado, abertura registada).
- [x] Consentimento informado assinado no tablet (textos com versão em Definições; revogação com motivo).
- [x] Questionário antes da consulta no portal; o profissional revê e passa para a ficha (anamnese).
- [x] Relatório clínico (rascunho a partir do acompanhamento) e declaração de inaptidão temporária; impressão A4.
- [x] Declaração de presença (utente ou acompanhante) a partir da marcação.
- [x] N.º de cédula profissional na ficha da equipa.
- [x] (2026-12-19) Inaptidão e pedido de sessões a partir da marcação também para o administrador e a receção
      (sempre) e outros profissionais com motivo; assina quem emite; carimbo da empresa em todas as declarações.
- [x] (2026-12-22) Declarações por email (PDF em anexo, para o email da ficha; dúvida 36) e horas da declaração de
      presença editáveis.

### Fase 6C — progresso (2026-11-29)

- [x] Perguntas em número nos modelos (com unidade) e modelo "Reavaliação — Fisioterapia".
- [x] Gráfico de evolução (dor EVA e medidas em número), por acompanhamento, com tabela.
- [x] Biblioteca de exercícios (Definições → Clínica) e planos de exercícios por utente.
- [x] Portal: "Exercícios" com os planos ativos (séries, repetições, como fazer, vídeo).

### Ficha clínica — avaliação estruturada e utente que volta (2026-11-29)

- [x] Avaliação inicial = anamnese + exame + diagnóstico, objetivos, plano e prognóstico; reavaliação começa com o atual.
- [x] Terminar um acompanhamento com motivo (alta / deixou de vir por vontade própria / por faltas) e reabrir.
- [x] "Mesmo problema ou problema novo?" ao escrever; antecedentes e medicação trazidos da anamnese anterior.
- [x] Linha do tempo do utente (desde a 1.ª vez), com lista cronológica.

Por fazer na Fase 6: assistente de IA (só depois da dúvida n.º 9); histórico do Zappy (Fase 7).

Antigas próximas partes: **6C** reavaliações com gráfico de evolução, exercícios no portal,
assistente de IA (só depois da dúvida n.º 9), histórico do Zappy (Fase 7).

## Modelo de dados (resumo)

Princípios: `timestamptz` + Europe/Lisbon; dinheiro em cêntimos; nada se apaga (estados +
histórico); conflitos garantidos pela BD; créditos em livro-razão; dados clínicos num esquema
separado `clinical` (Fase 6).

```
auth.users ─┬─ staff_members ── staff_roles / permissions ── services ── disciplines
            │        │                                           │
            │        └─ working_hours / time_off      service_resource_requirements
            │                                                    │
            └─ accounts ── account_members ── clients       resources (gabinetes, estúdios,
                                 │                           ginásio, sauna)
          ┌──────────────────────┼───────────────────────────────┤
     appointments          class_enrollments ── class_sessions ── class_templates
          │                      │                    │
          └───────────┬──────────┘                    │
                 occupancy  ◄─────────────────────────┘   (+ time_off)
                      │
     credit_ledger ── entitlements ── products ── subscriptions
                           │
                orders ── payments ── invoices (id externo do programa certificado)
```

- **Identidade:** `staff_members`, `roles`, `permissions`, `role_permissions`,
  `staff_permission_overrides`; `clients` (pessoa), `accounts` (login), `account_members`
  (titular/dependente/encarregado); `consent_texts` + `consents` (tipo, versão, data).
- **Catálogo:** `disciplines`, `services` (duração, intervalo, preço, tipo, regra de marcação
  online, permite paralelo + limite), `service_resource_requirements`, `resources` (tipo,
  capacidade, `auto_assign`), `staff_services`, `staff_resource_preferences`,
  `working_hours`, `time_off`, `clinic_hours`, `holidays`.
- **Agenda:** `appointments` (estados: por confirmar, confirmada, presente, concluída,
  cancelada a tempo, cancelada tarde, falta); `class_templates`, `class_sessions`
  (lotação, abertura de inscrições), `class_enrollments` (fixo/livre/reposição);
  **`occupancy`** (quem/que sala está ocupado de que hora a que hora — regras de
  exclusão impedem sobreposições; capacidades > 1 verificadas com bloqueio);
  `waitlist_entries`; `cancellation_policies`.
- **Créditos:** `products`, `product_services`, `entitlements`, **`credit_ledger`**
  (só de acrescentar; saldo = soma), `subscriptions` (mensalidade = pacote que se renova).
- **Dinheiro:** `orders`, `payments`, `invoices` (referência + PDF do programa certificado);
  `payers` + `agreements` (convenções, Fase 5).
- **Transversais:** `notification_outbox` (sem dados de saúde), `audit.log`.

## Riscos (resumo)

Ver também `docs/DUVIDAS-LEGAIS.md`.

1. Erros de RLS (o maior risco de segurança) → testes por perfil + guarda automática.
2. WhatsApp: aprovação e custos → email/notificações primeiro; limite de gasto.
3. Fraude de SMS no registo aberto → limites, só +351 no início, anti-robô, alerta de custos.
4. Ligação a fichas existentes usada para aceder a dados de outros → só após código no
   próprio contacto; casos duvidosos validados pela receção.
5. MB WAY não serve para débito automático → cartão/débito direto nas mensalidades.
6. Faturação: falhas entre pagamento e fatura → fila com novas tentativas; IVA definido
   pelo contabilista.
7. Dados de saúde: AIPD, prazos de conservação, menores, IA → dúvidas legais registadas.
8. Fornecedores dos EUA (Vercel, Meta) → listados em `RGPD.md`; dados ficam no Supabase UE.
9. Mudança de hora nas aulas recorrentes → geração em hora local + testes.
10. Arranque em paralelo com o Zappy → um só sistema aceita cada tipo de marcação.
11. Manutenção por quem não programa → fases pequenas, testes, `CLAUDE.md` sempre atualizado.
12. Custos mensais → estimativa antes de assinar cada serviço.

## Melhorias propostas a 2026-12-19 (aprovadas pelo Rodrigo: «Todas»)

Uma de cada vez, cada uma no seu pedido:

- [x] 1. Confirmar ou desmarcar pelo link do lembrete (consultas; aulas de Pilates a 2026-12-22).
- [x] 2. Controlo de faltas (contador na ficha, aviso na marcação, bloqueio opcional das marcações online).
- [x] 3. Aviso de pack a acabar (2 sessões) ou a expirar (15 dias), para a receção e o cliente.
- [x] 4. Ecrã «Hoje» para a receção (`/hoje`: quem vem, confirmou, dívida, questionário, pack a acabar, faltas, aniversários; «Amanhã» para preparar a véspera).
- [x] 5. Inquérito de satisfação (só com o consentimento «inquéritos»; após a 1.ª consulta e com mais de 3 semanas sem vir e sem nada marcado; resultados em Relatórios; perguntas editáveis; por profissional só o administrador, com o profissional de cada comentário).
- [x] 6. Relatório de ocupação por profissional e taxa de faltas (Relatórios → Ocupação: parte do horário marcada, grelha dia × hora, onde há mais vagas, por semana, faltas e desmarcações tardias; exportar).
- [x] 7. Chamar de volta quem deixou de vir: email automático «Há algum tempo que não nos visita» (Definições → Mensagens; só com autorização de promoções por email, nunca pela ficha clínica, nunca Psicologia, um por ano, desligado por omissão).
- [x] 8. Agenda pessoal no calendário do telemóvel (só «Ocupado», sem nomes) — A minha conta → «Agenda no calendário».
- [x] Extra (2026-12-22): lista «Contactar» no «Hoje» e na marcação — quem faltou ou desmarcou tarde, até a receção registar o contacto (7 dias).

## Preparar o arranque (2026-12-22)

- [x] Página «Pronto para arrancar?» (Definições → Dados, só o administrador): o que já está pronto e o que falta,
      parte verificada sozinha, parte marcada à mão.
- [x] Erros da plataforma registados (servidor e navegador, sem dados de clientes) com notificação ao administrador.
- [ ] Ir fechando a lista (contas Pro, Brevo, 2.º fator, jurista, ensaios, Zappy).

## Marcações em stand-by (2026-12-22)

Pedido do Rodrigo: guardar uma hora para um cliente que ainda não confirmou que vem. A marcação fica às riscas com
«Stand-by», ocupa a hora, **nada é enviado ao cliente** (nem aviso nem lembrete; também não aparece na área de cliente)
e a receção carrega em «Confirmar» quando ele disser que vem (escolha do Rodrigo). Sem resposta, a hora fica guardada
até a receção decidir. Feito.

## Revisão geral (2026-12-22, «Fazer todas, de 1 a 13»)

Em 3 pedidos, um de cada vez (a ficha clínica tem revisão própria):

- [x] Pedido 1 — agenda e telemóvel: horas fora do horário a cinzento, agenda do telemóvel abre no dia com a barra
      em duas linhas, sombra do menu ☰ corrigida.
- [x] Pedido 2 — receção: «Próxima vaga» na nova marcação, botões «Chegou / Caixa / Abrir» no «Hoje», «Nova venda»
      na Caixa, estado primeiro na janela da marcação no telemóvel (declarações em «Documentos ▾»).
- [x] Pedido 3 — aspeto e textos: ficha do cliente com 2 botões e «Mais ▾», telemóveis com espaços, seletores de
      período iguais (Agenda, Pilates, Caixa, Relatórios), «você» em todos os textos para clientes, relatórios comparam
      com o período anterior, horas sempre em 24 h (campo próprio) e o dia por extenso na nova marcação.

## Aviso da mensalidade do Pilates por pagar (2026-12-22)

Pedido do Rodrigo («Sim», estava em stand-by desde o meio-dia): quando a mensalidade passa N dias do dia limite
(Definições → Pilates) sem pagamento, o cliente recebe um email com o mês e o valor e, se os pagamentos online da
mensalidade estiverem ligados, o botão «Pagar agora». Definições → Mensagens: ligar/desligar (desligado por omissão) e
os dias (5 por omissão, 1 a 60). Um aviso por mês em atraso; se pagar antes, não sai. Dúvida 38. Feito.

## Novas melhorias (2026-12-23, «Faz todas menos a 5»)

Um pedido de cada vez:

- [x] 1. Registo de auditoria (Definições → Dados, só o administrador): quem abriu ou mudou fichas, marcações,
      pagamentos e definições, e quando; filtros por pessoa, cliente, datas e tipo; exportar; na ficha do cliente,
      «Mais» → «Quem abriu ou mudou esta ficha». Só nomes de campos, nunca valores.
- [x] 2. Área de cliente: pagamentos feitos e faturas-recibo para descarregar (menu «Pagamentos» sempre à vista).
- [x] 3. Fecho de caixa do dia (contar o dinheiro, comparar com o registado, diferença com motivo): Caixa → «Fecho de caixa»
      (`/caixa/fecho`), contar por notas e moedas, fundo de amanhã, corrigir = fechar outra vez, últimos 30 dias.
- [x] 4. Venda a meio na Caixa: «Guardar para depois» na venda, lista «Vendas a meio» na Caixa (quem e quando),
      «Continuar» volta a montar a venda (o que entretanto foi pago ou desativado fica de fora); uma por cliente.
- [x] 6. Exportar os dados de um cliente: ficha → «Mais» → «Exportar os dados deste cliente» (JSON; sem notas internas
      nem ficha clínica, dúvida 39, respondida: ficha clínica entregue à parte; responder em 1 mês).
- (5, aviso de reposição do Pilates a acabar: recusado.)
