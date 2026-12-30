# Rclinic — Plataforma de marcações, gestão e Pilates

@AGENTS.md

Plataforma web da **Rclinic** (fisioterapia multidisciplinar, Vagos) e do seu estúdio de Pilates.
Dono: Rodrigo (fisioterapeuta, **não é programador**). Plano completo: `docs/PLANO.md`.

## Como trabalhar neste projeto

- **Explicar ao Rodrigo em português de Portugal**, linguagem simples, sem jargão.
  Código, nomes de tabelas e comentários técnicos podem ser em inglês; comentários
  que explicam regras de negócio podem ser em português.
- **Uma fase de cada vez.** No fim de cada fase: testes a passar, migrações aplicadas,
  passos simples para o Rodrigo experimentar, e lista do que ficou por fazer.
- **Nunca inventar regras legais ou fiscais.** Dúvidas → `docs/DUVIDAS-LEGAIS.md`,
  e seguir a opção mais conservadora até haver resposta.
- **Nunca guardar segredos no código.** Chaves só em variáveis de ambiente;
  manter `.env.example` atualizado. O CI (gitleaks) bloqueia segredos.
- Atualizar **este ficheiro** sempre que se decidir algo (secção "Decisões").
- Fornecedor novo que trate dados pessoais → acrescentar a `docs/RGPD.md`.

## Stack

| Camada             | Escolha                                                                         |
| ------------------ | ------------------------------------------------------------------------------- |
| Frontend           | Next.js 16 (App Router) + TypeScript (strict) + Tailwind 4, PWA instalável      |
| Base de dados/Auth | Supabase (Postgres 17, Auth, Storage, RLS) — **região UE (Irlanda, eu-west-1)** |
| Alojamento         | Vercel (funções em `dub1` Dublin, ao lado da BD, ver `vercel.json`)             |
| Testes             | Vitest (lógica), Playwright (fluxos), pgTAP (base de dados/RLS)                 |
| CI                 | GitHub Actions (`.github/workflows/ci.yml`) + gitleaks; só docs → só gitleaks   |

Node 22 (`.nvmrc`). Gestor de pacotes: **npm**.

## Comandos

```bash
npm run dev            # app em http://localhost:3000
npm run check          # formatação + lint + tipos + testes unitários
npm test               # Vitest (src/**/*.test.ts)
npm run test:e2e       # Playwright (e2e/), arranca o servidor sozinho
npm run build          # build de produção

npm run db:start       # Supabase local completo (Docker)
npx supabase db start  # só o Postgres (mais leve; chega para testes)
npm run db:reset       # recria a BD local e aplica todas as migrações + seed
npm run db:test        # testes pgTAP (supabase/tests/database)
npm run db:test:concurrency  # marcações em simultâneo (precisa da BD local a correr)
npx supabase migration new <nome>   # nova migração
```

Ambiente cloud do Claude Code: o Docker não arranca sozinho (`dockerd &`) e o registo
`public.ecr.aws` está bloqueado — usar `SUPABASE_INTERNAL_IMAGE_REGISTRY=docker.io`
antes dos comandos `supabase`.

## Estrutura

```
src/app/             páginas (App Router), manifest.ts (PWA), ícones
src/lib/             lógica pura e testável (cada ficheiro com o seu *.test.ts)
src/lib/supabase/    cliente Supabase do servidor (server.ts), visitante sem cookies (public.ts) e variáveis (env.ts)
src/lib/auth/        sessão da equipa (staff.ts), rotas seguras, palavra-passe, erros em PT
src/lib/agenda/      leitura da agenda, regras do formulário de marcação, erros da BD em PT, lista de espera (waitlist.ts)
src/lib/clients/     validação da ficha, pesquisa e leitura de clientes
src/lib/settings/    definições: equipa, horários, ausências, serviços, salas, encerramentos
src/lib/portal/      portal do cliente: sessão, regras do registo, leitura de serviços e marcações
src/lib/hr/          RH: presença (localização/rede), horas do ponto, férias/ausências, resumo do mês
src/lib/site/        site público: separação de endereços (hosts.ts), leitura (data.ts), formatos, fotografias (photos.ts)
src/lib/insurance/   seguros/subsistemas: regras (insurance.ts), declaração para reembolso (reimbursement.ts), leituras (queries.ts)
src/lib/reports/     relatórios: período (range.ts), totais e CSV (summary.ts), leitura (data.ts)
src/lib/clinical/    ficha clínica: tipos e nomes (types.ts), validação de registos/modelos (forms.ts), leituras (queries.ts)
src/lib/pilates/     Pilates: nomes/erros em PT (labels.ts), validação (forms.ts), leituras (queries.ts), agenda (agenda.ts), preçário (products.ts), meses (months.ts)
src/lib/messages/    mensagens: textos SMS/email (templates.ts, text.ts), fornecedores (providers.ts), envio (dispatch.ts)
src/lib/payments/    pagamentos online: regras/textos (rules.ts), empresa de pagamentos (providers.ts), começar/confirmar (flow.ts), email do pedido (email.ts)
src/lib/launch/      arranque: lista do que falta (checklist.ts), chaves sim/não (env.ts), limpar erros (errors.ts), registar (log.ts)
src/lib/migration/   migração do Zappy: ler CSV/XLSX no navegador (table.ts), colunas e validação (zappy.ts), leituras (queries.ts)
src/lib/billing/     packs (packs.ts), nomes/erros (labels.ts), totais da caixa e dias úteis (cash.ts), leituras (queries.ts),
                     venda rápida da agenda (sale.ts),
                     Moloni: API (moloni.ts), montar a fatura (invoice-build.ts), emitir (invoice-issue.ts), fila (invoicing.ts)
src/proxy.ts         renova a sessão e fecha a área da equipa a quem não entrou
src/app/entrar/      entrada: palavra-passe → código de segurança (ativar / confirmar)
src/app/(equipa)/    área da equipa (o layout exige 2.º fator e pertencer à equipa)
src/app/cliente/     portal do cliente: entrar, criar conta, recuperar; (area)/ marcações e marcar
src/app/(equipa)/ponto/  picar o ponto (aparelho da clínica) e /ponto/meu (o meu ponto, PIN, férias)
src/app/(equipa)/rh/     RH: ponto de todos, férias e ausências, resumo do mês (+ CSV), comprovativos
src/app/page.tsx, pilates/, contactos/, especialidades/[slug]/   site da clínica (rclinicvagos.pt); componentes em src/components/site/
src/app/(equipa)/definicoes/site/        dados do site e equipa visível; promoções em definicoes/promocoes/ (`site.manage`)
src/app/(equipa)/aulas/   Pilates da equipa (menu "Pilates"; `/pilates` é a página do site): semana, aula,
                         turmas, mensalidades, acerto anual
src/app/(equipa)/clientes/[id]/clinica/  ficha clínica do utente (componentes em src/components/clinical/)
src/app/cliente/(area)/pilates/  Pilates do cliente (funções `portal_pilates_*`)
src/app/(equipa)/caixa/  caixa (recebimentos, por faturar, dívidas) e ações de pagamentos/packs/faturas
e2e/                 testes Playwright
supabase/migrations/ migrações SQL versionadas (nunca editar uma já aplicada no staging ou em prod)
supabase/tests/      testes pgTAP da base de dados
supabase/restore-check.sql  ensaio de restauro: contagens por tabela (só números), antes e depois de restaurar
docs/                plano, dúvidas legais, RGPD, migração, guias
```

## Marca

- Logótipo original: `docs/marca/Rclinic_logomarca.pdf` (8 variantes + paleta).
- Ficheiros para a web em `public/brand/`: `logo-vertical.svg`, `logo-horizontal.svg`,
  `symbol.svg` (só o "R"). Ícones da app gerados a partir do símbolo sobre fundo branco.
- Cores: azul **#083050** (Pantone 2965 C) e dourado **#c89d56** (Pantone 10121 C),
  definidas como tokens em `src/app/globals.css` (`brand`, `accent`).
- O dourado não tem contraste suficiente sobre branco → só decoração, nunca texto.
- **Visual premium** (2026-12-01, maquetas: https://claude.ai/artifact/35Vech3hsGsmDv8xRkFMyY): fundo creme `#f4f3ef`,
  cartões brancos com sombra suave (`shadow-card`, sem contorno, `rounded-[22px]` nos grandes), separadores e menu
  sublinhados a dourado (2 px), botões secundários `bg-[#f1f4f8] text-[#083050]`, campos `bg-[#f6f5f1]` com contorno
  interior `#e6e2d9`, textos cinzentos pequenos nunca mais claros que `#5b6b7a`. Sem cabeçalhos azuis cheios.
- **Agenda cabe no ecrã** (de 30 em 30 min e de hora a hora, ecrãs ≥ 768 px): o `TimeGrid` mede o espaço e ajusta a
  altura de cada linha (mín. 15 px por meia hora); mais apertado só mostra as horas certas e marcações curtas numa
  linha. De 15 em 15 min, ou em ecrãs pequenos, desliza-se. Os testes leem `data-slot-px` (após `data-ready`).
- **Horas da agenda**: 7:00–21:00 por omissão, alargadas à hora certa ao horário mais cedo/tarde da equipa visível e às
  marcações (`visibleHours`, `src/lib/agenda/visible.ts`; `data-hours` na grelha).
- **Topo da equipa** (`StaffHeader`, menu em `src/lib/nav.ts`): computador (≥ 1024 px) com o menu, **procurar cliente**
  (`ClientSearch` → `quickSearchClients`, nome/telemóvel/NIF, idade e estado; Enter = `/clientes?q=`) e a pessoa;
  telemóvel/tablet com barra fina (logótipo, lupa, ☰) e menu que desliza da direita (nome, páginas, «Sair»). O
  **logótipo leva ao site** (`siteHomeHref`: `https://rclinicvagos.pt/`, ou `/` sem domínio próprio). O **site** no
  telemóvel (< 768 px) também tem barra com logótipo, «Marcar online» e ☰ (`SiteMobileMenu`). Testes:
  `mainNav(page)` (`e2e/helpers/nav.ts`) abre o ☰ quando é preciso (equipa e site).
- **Semana por profissional** (2026-12-22, `?divisao=profissional`, botão «Juntos / Por profissional»): cada dia tem uma
  coluna por pessoa à vista (`weekStaffColumns`, `src/lib/agenda/week-staff.ts`; `GridColumn.staffId/group/groupStart`,
  linha dos dias `week-day-groups` no `TimeGrid`); colunas estreitas (≥ 64 px) mostram só o nome do cliente. No telemóvel
  (< 768 px) um dia de cada vez («Dia da semana», abre em hoje). «Juntos» continua por omissão.
- **Fora do horário a cinzento** (2026-12-22, revisão): `offHours` (`src/lib/agenda/off-hours.ts`) dá as partes do dia em
  que ninguém à vista trabalha (horário semanal `working_hours`; coluna de uma pessoa = só ela); o `TimeGrid` pinta-as
  (`GridColumn.offHours`, `data-testid="off-hours"`, sem bloquear o clique) e a legenda diz «Fora do horário».
- **Agenda no telemóvel** (< 768 px, revisão 2026-12-22): sem `?vista=` abre no **dia** (`viewChosen`); a barra tem duas
  linhas: intervalo e colunas ficam atrás de «Mais opções» (`agenda-more-options`; testes: `agendaOptions(page)` em
  `e2e/helpers/agenda.ts`) e «Colaboradores» mostra só o ícone. O painel ☰ fechado fica `invisible` (a sombra não aparece
  na margem direita).
- **«Próxima vaga»** (revisão 2026-12-22, `20270117090000_agenda_next_slots.sql`): botão na nova marcação (`NextSlots`,
  ação `nextFreeSlots`) → `agenda_next_slots(serviço, profissional?, limite)` (SECURITY DEFINER; `agenda.manage`, ou só
  a própria agenda com `agenda.manage_own`): primeiras horas livres de 15 em 15 min, até 60 dias, pelo horário semanal,
  sem dias fechados, sem ocupação (marcações, aulas, ausências, bloqueios) e com sala livre; com «qualquer um» fica uma
  hora de cada. Só sugere: marcar passa pelas regras de sempre.
- **Receção mais rápida** (revisão 2026-12-22): «Hoje» tem «Chegou» (só no próprio dia), «Caixa» (`payments.manage`) e
  «Abrir» em cada pessoa (`TodayRowActions`); a Caixa tem «Nova venda» (`NewSaleButton`, `cash-new-sale`); na janela da
  marcação no telemóvel o Estado vem primeiro (duas colunas) e as declarações ficam em «Documentos ▾»
  (`appt-docs-toggle`; testes: `appointmentDocs(page)`).
- **Aspeto e textos** (revisão 2026-12-22, pedido 3): seletores de período (Dia/Semana/Mês…) iguais em todo o lado
  (pastilhas `glass-pill` sobre `bg-[#f1efe9]`; setas ‹ › brancas com contorno) na Agenda, Pilates, Caixa e Relatórios;
  ficha do cliente com 2 botões principais e «Mais ▾» (`client-more`: nova marcação, lista de espera, desativar,
  juntar); textos para clientes (portal, privacidade, erros de entrada) sempre por **«você»**; Relatórios → Atividade
  compara com o período anterior (`previousRange`/`changeText`, `src/lib/reports/range.ts`; período a decorrer = os
  mesmos dias; faltas e cancelamentos a descer = verde). **Horas** com o campo próprio `TimeInput`
  (`src/components/ui/TimeInput.tsx`, `parseTimeText`): sempre 24 h em qualquer computador («9», «930», «9:30»);
  nada de `type="time"`. Na nova marcação o dia aparece por extenso por baixo do campo (`booking-date-long`).
- **«+N» na agenda** (`limitLanes`, `src/lib/agenda/layout.ts`): marcações sobrepostas com menos de 90 px cada vão para um
  botão «+N» (`more-appointments`) que abre a lista (`MoreMenu`). Testes da semana: `showOnlyStaff(page, id)`.
- **Linhas da agenda**: a linha de cada hora certa é mais grossa e escura (2 px, `#d9d2c4`) que as de 30/15 min
  (1 px, `#f1eee8`), na agenda geral (`TimeGrid`) e na do Pilates (`PilatesAgendaGrid`).
- **Toque de vidro** (2026-12-21, tipo «Liquid Glass», só acabamento, a estrutura não muda): classes em
  `src/app/globals.css` — `glass-bar` (topos da equipa e do site, presos em cima; o desfoque vai num `::before` para o
  menu ☰ fixo continuar preso ao ecrã), `glass-menu` (menus, resumo ao passar o rato, procurar cliente), `glass-panel`
  (☰), `glass-scrim` (fundo das janelas), `glass-pill` (botão escolhido), `glass-icon`, `glass-fab`; botões
  `bg-[#083050]`/`bg-[#c89d56]` ganham um reflexo sozinhos. Opaco sem desfoque ou com «reduzir transparência».
- Só tema claro por agora: o logótipo azul não se lê em fundo escuro.

## Convenções

- **Dinheiro em cêntimos** (inteiros). Formatar com `formatEuros` (`src/lib/money.ts`).
- **Datas** sempre `timestamptz`; mostrar em `Europe/Lisbon` com os formatos de `src/lib/time/format.ts`
  (`formatDate`, `formatDateTime`, `formatHour`…; datas sem hora com `formatDateKey`) — nada de
  `new Intl.DateTimeFormat` solto nos ecrãs. Aulas recorrentes geram-se a partir da hora local (cuidado com a mudança de hora).
- **Telefones** em E.164 (`+351…`) via `normalizePhone` (`src/lib/phone.ts`) — base da
  deteção de duplicados. Mostrar com `formatPhone` («+351 910 000 001»).
- **RLS em todas as tabelas**, sem exceção. O teste `000_security_baseline` falha se
  alguma tabela ficar sem RLS (`private.tables_without_rls()`).
- Funções novas em `public` **não** são executáveis por `anon` por omissão: dar `GRANT`
  explícito só ao que for preciso.
- Esquemas `private` e `audit` nunca expostos pela API. O esquema `rls` tem as funções das
  políticas (`rls.is_staff()`, `rls.has_permission('…')`, `rls.current_staff_id()`) e é
  executável por `authenticated`, mas também não é exposto.
- **Permissões**: nível de acesso (`roles` + `role_permissions`, ordem em `roles.sort`) com exceções
  por pessoa (`staff_permission_overrides`, `granted` true/false); grupos e nomes simples em
  `src/lib/settings/permissions.ts` (permissão nova → acrescentar lá).
  Níveis: admin, manager (Gerente), reception (completa), reception_basic, clinician,
  clinician_no_contacts, clinician_readonly, pilates_instructor.
- **Contactos dos clientes** (`clients.contacts`): `authenticated` lê `clients` **por colunas** — telefone e
  email só por `client_contacts(ids)`, `client_ids_by_contact` (pesquisa) e `client_duplicates`;
  na app, `loadContacts`/`idsByContact` (`src/lib/clients/contacts.ts`). **Coluna nova em `clients` →
  `GRANT SELECT (coluna)` explícito.** Sem a permissão também não se mudam (trigger).
- **Equipa**: `has_agenda` (coluna na agenda), `online_booking` (portal), `agenda_sort` (ordem).
  **Especialidade → serviços**: dar uma especialidade liga a pessoa a todos os serviços ativos dela e tirá-la
  desliga-os (trigger `staff_disciplines_services`); "Serviços e salas" afina. Quem tem agenda **tem de ter**
  especialidade (`parseStaffForm`). Serviço novo vem com os profissionais da especialidade marcados. O que falta
  para se poder marcar (`setupGaps`: especialidade, serviços, horário) aparece na lista da equipa, na ficha e no
  formulário da marcação (`booking-setup-hint`); serviço sem ninguém aparece em Definições → Serviços.
- 2.º fator (`aal2`) **opcional por interruptor**:
  `private.auth_settings.require_mfa` (hoje `false`); `rls.require_mfa()` / `public.auth_requires_mfa()`.
- **Definições por assuntos** (`src/lib/settings/sections.ts`): `/definicoes` é uma lista compacta (`SettingsIndex`)
  com caixa para procurar (sem acentos), agrupada em Agenda e equipa, Preços e faturação, Pilates, Clientes online,
  Ficha clínica, Mensagens e site, Dados; o que ainda não existe mostra a fase (`soon`).
  Secção nova → acrescentar lá (o menu e o acesso às definições vêm daí).
- Entrada: bloqueio de 15 min após 8 palavras-passe erradas seguidas (`private.login_attempts`,
  email só em SHA-256; funções `login_*` só para o servidor com a chave secreta).
- Anónimos não têm acesso a tabelas novas em `public` (default privileges). O portal público
  recebe `GRANT`s explícitos.
- Erros de agenda: `23P01` = conflito (hint `conflict_staff` / `conflict_resource`);
  `23514` = regra (hint `outside_hours`, `room_required`, `staff_service`, `clinic_closed`…).
  A app traduz o hint numa mensagem para a receção.
- **Auditoria**: `select audit.track('schema.tabela');` em cada tabela de negócio.
  Consultas a fichas: `audit.record_view(...)` (a app usa `public.log_client_view(id)` ao abrir
  a ficha de um cliente). O registo guarda nomes de colunas,
  **nunca valores**.
- Dados de negócio não se apagam: usar estados (`cancelled`, `inactive`) e histórico.
- Créditos: livro-razão só de acrescentar (`credit_ledger`); correções = nova linha.
- **Repetir marcações** (`createAppointmentSeries`, `src/lib/agenda/series.ts`): semanal, quinzenal ou
  mensal até uma data (máx. 52); cada uma é uma marcação normal com o mesmo `series_id`; a primeira tem
  de dar, as que não derem ficam numa lista. "Cancelar esta e as seguintes" (`cancelSeriesFrom`).
  **Copiar/cortar e colar** e **arrastar** (computador) abrem o formulário já preenchido para confirmar.
  **Vários serviços seguidos** (`createAppointmentChain`, horas com `chainStarts`): «+ Outro serviço a seguir» (até 5
  a mais, cada um com o seu profissional; sala sugerida e desconto do cliente se valer), cada um começa quando o
  anterior acaba; a primeira tem de dar, as outras que não derem ficam numa lista; um só aviso ao cliente; não junta
  com "Repetir". **«Guardar e criar nova»** (só marcações novas, não da lista de espera) guarda, limpa o cliente e
  começa à hora em que a última acabou.
- Conflitos de agenda: garantidos na BD (tabela `occupancy` + exclusion constraints),
  nunca só no código da app. Sobreposição forçada pela equipa: `appointments.allow_overlap`
  → `occupancy.overlap_ok` (só com `source = 'staff'`; a app pergunta "marcar na mesma?").
- **Nada de dados de saúde** em logs, URLs, notificações push ou mensagens WhatsApp/SMS.
- A chave secreta do Supabase (`SUPABASE_SECRET_KEY`) só em código de servidor.
- Testes: cada regra de negócio com teste Vitest ou pgTAP; cada perfil com teste de RLS.
- **Sessão (Next 16 com Cache Components)**: páginas que leem a sessão têm
  `export const instant = false`; `createClient()` chama `connection()`. Ler a sessão
  sempre com `getStaffSession()` (estados: anonymous, not_staff, needs_enroll,
  needs_verify, ok). Nunca confiar em `getSession()` no servidor; usar `getClaims()`.
- **Sessões** (`src/lib/auth/session-policy.ts`): equipa termina ao fim de **1 h sem uso** e ao fechar o
  navegador (cookies de sessão); clientes ao fim de **30 dias sem uso**. O `proxy.ts` guarda a última
  atividade em `rc_seen` e o tipo em `rc_kind` (gravados por `markSession()` nas entradas, apagados ao sair);
  `createClient({ kind })` aplica as opções dos cookies. Sessão parada → entrada com `?expirou=1`.
- **Portal: entrar com código por email** (`clientSendCodeAction`/`clientVerifyCodeAction`, OTP do Supabase,
  6–8 algarismos; conta criada na 1.ª vez se o portal estiver aberto); palavra-passe como alternativa.
  Emails da equipa nunca recebem código. Modelos `confirmation.html`/`magic_link.html` (PT, com código e link)
  — no Supabase gratuito sem SMTP chega o email padrão em inglês (só link), **só para emails da equipa do projeto
  Supabase** e só 2 emails/hora (por isso «o código nunca chega»: falta o SMTP da Brevo, `docs/GUIA-EMAIL-E-GOOGLE.md`).
  **Google/Apple** (`clientOAuthAction`, `OAuthButtons`, `src/lib/auth/oauth.ts`): só os de `CLIENT_OAUTH_PROVIDERS` e só
  com o portal aberto; regressam a `/auth/confirm?via=oauth`, que recusa contas da equipa (`?erro=equipa`).
- Links de email (convite/recuperação) passam todos por `/auth/confirm`, que aceita
  `?token_hash=…&type=…` (os nossos modelos, `supabase/templates/`), `?code=…` e, sem nada,
  segue para `/auth/continuar`, que lê `#access_token` no navegador (email padrão do
  Supabase gratuito). Convites: `inviteStaff` (chave secreta só depois de confirmar
  `staff.manage`) + `public.link_staff_account` (só `service_role`).
- Listas de um membro da equipa (horário, serviços/salas, exceções) gravam-se de uma vez
  com `set_working_hours`, `set_staff_services_rooms`, `set_staff_overrides`,
  `set_service_links` (SECURITY INVOKER: o RLS aplica-se).
- Proteções: tem de ficar sempre um administrador ativo com conta (`last_admin`, só para
  quem usa a app); o perfil `admin` não perde permissões; sem exceções para administradores.
- Formulários com `useId()` nos `id`/`htmlFor`: o Next mantém páginas anteriores escondidas
  e ids repetidos dão nomes duplicados aos campos.
- Constantes partilhadas entre servidor e cliente ficam em `src/lib/` (nunca exportadas de
  um ficheiro `"use client"`: no servidor chegam como referência, não como valor).
- **Portal do cliente**: os clientes nunca leem tabelas diretamente (as marcações têm notas
  internas). Tudo por funções `portal_*` (SECURITY DEFINER, só o próprio cliente, nada para
  `anon` exceto `portal_is_open`). Regras em `public.portal_settings` (fechado por omissão).
  O registo liga à ficha existente só se houver **exatamente uma** com o mesmo email confirmado.
  Sessão do cliente: `getPortalSession()` (anonymous, staff, no_client, ok).
- **RH**: registo de ponto (`time_clock_events`) só de acrescentar — correções anulam
  (`voided_at`, motivo) e criam registo novo. `clock_punch` só para `service_role`: o servidor
  verifica rede (`x-forwarded-for`) e localização (só se guarda dentro/fora). PIN em
  `private.staff_pins` (bcrypt). Férias/baixas aprovadas criam `time_off` com `over_existing`
  (bloqueia novas marcações, aceita as existentes). Agenda só mostra "Férias"/"Formação"/"Ausência".
  Comprovativos em `leave_documents` (bytea, ≤5 MB): só `hr.sensitive`, abertura registada.
- **Site público** (`rclinicvagos.pt`): o `proxy.ts` usa `routeByHost` — no endereço do site só
  abrem `SITE_PATHS` (o resto vai para `agenda.`); na agenda, `/` vai para `/cliente`. Os visitantes
  só leem pelas funções `site_*` (anon), nunca tabelas. Só se mostra o que estiver preenchido.
  Promoções: `site_promotions` (Definições → Promoções, datas em hora de Lisboa, ligar/desligar sem apagar, máx. 6 visíveis).
  Publicidade em saúde: só informação factual (dúvidas 24–25).
  **Cache**: `loadSite()` usa `"use cache"` + `cacheTag(SITE_CACHE_TAG)` (1 h) com `createPublicClient()`;
  quem muda dados que o site mostra chama `updateTag(SITE_CACHE_TAG)` (Definições → Site, equipa).
  Testes do site criam dados pela página (escrever na BD por fora não limpa a cache).
- **Páginas das especialidades e «O que nos distingue»** (2026-12-23, `20270201090000_site_specialties.sql`):
  `disciplines.site_slug` (endereço `/especialidades/<slug>`, dado pelo trigger a partir do nome e **não muda** com o
  nome; o Pilates usa `/pilates`), `site_for_whom` («Em que podemos ajudar») e `site_approach` («Como trabalhamos»,
  linha em branco = parágrafo), editáveis em Definições → Serviços → Especialidades; `site_disciplines()` devolve-os.
  `site_highlights` (Definições → Site, `site.manage`; desligar, nunca apagar) → `site_highlights()` (anon) na página
  inicial. Página `src/app/especialidades/[slug]/page.tsx` (endereço desconhecido = «Página não encontrada» com
  `noindex`, código 200 por causa do streaming). **Marcar com a especialidade**: `bookingPath(slug)` →
  `/cliente/marcar?especialidade=` (o `BookingWizard` mostra só os serviços dela, «Ver todos os serviços»); sem sessão
  o `proxy.ts` guarda o endereço no cookie `rc_marcar` (30 min, só o endereço) e a área de cliente mostra
  «Continuar a marcar» (`continue-booking`); apaga-se ao abrir a página de marcar com sessão. **Google/WhatsApp**:
  `pageMetadata` (título, canonical, Open Graph com `/brand/partilha.png` 1200×630) e `ClinicJsonLd` (schema.org
  `MedicalClinic`, só o que está preenchido) em `src/lib/site/seo.ts`; o mapa do site inclui as especialidades.
  Textos só factuais (dúvidas 24–25).
- **Fotografias do site** (2026-12-23, `20270202090000_site_photos.sql`, Definições → Site, `site.manage`): `site_photos`
  (`kind` `space`/`team`, JPEG ≤ 1,5 MB em `bytea`, nenhum fornecedor novo). Reduzidas **no navegador** (`resizePhoto`,
  `src/lib/site/resize-photo.ts`: lado maior 1600 px, sem dados da câmara/GPS); o servidor confirma o JPEG e lê o tamanho
  verdadeiro (`checkPhotoBytes`/`jpegSize`, `src/lib/site/photos.ts`). A imagem **não muda** (trigger, hint
  `site_photo_fixed`: outra fotografia = outra linha), esconder com `is_active` (nunca apagar); até 12 do espaço à vista
  (hint `site_photos_max`); espaço com `discipline_id` vai para a página dessa especialidade (e `/pilates`), sem ela para
  a página inicial (a 1.ª no topo, `HeroPhoto`, as outras em «O nosso espaço»). Equipa: **uma** à vista por pessoa (a
  nova esconde a anterior) e só com a autorização registada (`consent_at`, `consent_by` = quem confirmou; dúvida 40);
  `site_team()` devolve `photo_id`. Visitantes: `site_photos()` e `site_photo_file(id)` (só à vista; pessoa ativa e
  mostrada no site) → rota `/fotos/<id>` (fora do `proxy.ts`, `Cache-Control` imutável); a equipa vê também as
  escondidas em `/definicoes/site/foto/<id>`. Componentes em `src/components/site/SitePhotos.tsx`. Nunca clientes.
- **Perguntas frequentes, turmas e seguros no site** (2026-12-23, `20270213090000_site_faq_classes_insurers.sql`):
  `site_faqs` (Definições → Site, `site.manage`; `discipline_id` vazio = página inicial, senão a página dessa especialidade e
  `/pilates`; desligar, nunca apagar; 4 propostas só factuais) → `site_faqs()` (anon), `<details>` + JSON-LD `FAQPage`
  (`faqJsonLd`). **Horário das turmas** em `/pilates` (`site_pilates_classes()`: turmas ativas, lugares livres = lotação −
  lugares fixos em vigor, instrutor só se estiver no site, `starts_on` só se ainda não começou; nunca alunos), contas em
  `src/lib/site/pilates-classes.ts`; guardar uma turma chama `updateTag(SITE_CACHE_TAG)` (os lugares atualizam com a cache,
  1 h). **Seguros**: `insurers.site_visible` («Mostrar no site» em Definições → Seguros, desligado) → `site_insurers()` e
  secção «Seguros e subsistemas» (só reembolso: sem acordos diretos). Componentes em `src/components/site/SiteExtras.tsx`.
- **Aviso de encerramento no site** (2026-12-23, `20270215090000_site_closures.sql`): faixa no topo de todas as páginas do
  site (`SiteHeader closures`, `closure-notice`) com os dias fechados dos próximos 21 dias (`site_closures()`, anon: só o dia
  e se é feriado, **nunca o motivo**). Texto por extenso em `src/lib/site/closures.ts` (`closureNotice`: dias seguidos
  juntam-se, até 3 períodos; só datas, nada de «hoje»/«amanhã» por causa da cache). Fechar/reabrir um dia e «Fechar já os
  feriados» chamam `updateTag(SITE_CACHE_TAG)`; os feriados fechados pela tarefa diária aparecem com a cache (1 h).
- **Profissionais na página de cada especialidade** (2026-12-23, `20270216090000_site_team_bio.sql`, pedido do Rodrigo: «por
  área, e dentro de cada área apresentamos cada profissional»): `staff_members.site_bio` (≤ 800, «Apresentação» em
  Definições → Site → Equipa no site; `set_staff_site(pessoa, mostrar, função, apresentação)`, `null` mantém, vazio apaga).
  `site_team()` devolve `bio` e `booking_staff` (o id **só** de quem tem agenda e marcações online). A página da
  especialidade mostra «A nossa equipa de …» (`ProfessionalCards`, `professional-card`) com fotografia, função,
  apresentação e «Marcar com …» (`book-with`) → `bookingPath(slug, id)` = `/cliente/marcar?especialidade=&profissional=`;
  o `BookingWizard` (`preferredStaff`) mostra só os serviços dessa pessoa na especialidade e escolhe-a. O cookie
  `rc_marcar` guarda `especialidade~id` (`bookingCookieFor`/`readBookingCookie`). Não há página por pessoa.
- **«Próxima vaga online» no site** (2026-12-23, `20270217090000_site_next_slot.sql`): na página de cada especialidade
  (menos o Pilates) `NextSlot` (`next-slot`, em `Suspense`) chama `site_next_slot(slug)` (anon) **sem a cache do site**:
  primeira hora de `private.portal_slots` (portal aberto, serviços «todos os clientes», profissionais com marcações
  online, antecedência, dias fechados) nos próximos 21 dias. Só a hora, nunca quem nem o serviço; sem vaga = nada.
- **«Ligamos-lhe» no site** (2026-12-23, `20270218090000_callback_requests.sql`): cartão «Prefere que lhe liguemos?»
  (`CallbackCard`, `src/components/site/CallbackForm.tsx`) em `/contactos` e em cada especialidade → `requestCallbackAction`
  (`src/app/contactos/actions.ts`, campo escondido contra robôs) → `site_callback_request(nome, telefone, altura, slug,
autorização)` (anon; **sem texto livre**, para não chegarem dados de saúde; visto obrigatório, hint `callback_consent`;
  mesmo telemóvel em aberto há < 24 h → `callback_duplicate`; ≥ 60 em 24 h → `callback_busy`). `callback_requests` sem
  políticas (só pelas funções). Receção: «Pedem que lhes liguem» no «Hoje» (`CallbackRequests`, `agenda.manage`,
  `callback_requests_open()`/`callback_request_set(id, called|booked|no_answer|discarded)`; «Não atendeu» conta e mantém).
  Tarefa `pedidos-contacto` (pg_cron, diária): fecha os abertos com > 60 dias e **apaga nome e telemóvel** 30 dias depois
  de fechado (fica só o resultado; dúvida 41). Parágrafo na página de privacidade. Regras em `src/lib/site/callback.ts`.
- **«Conselhos e novidades» no site** (2026-12-23, `20270219090000_site_articles.sql`): artigos curtos da equipa em
  `site_articles` (Definições → Site, `site.manage`; `SiteArticlesEditor`, `saveArticle`): título, resumo, texto simples
  (linha em branco = parágrafo, «## » subtítulo, «- » lista; `articleBlocks`, nunca HTML), especialidade opcional, dia de
  publicação (aparece a partir dele; agendar), desligar e **nunca apagar**. Endereço `/conselhos/<slug>` dado pelo título
  ao criar e **não muda** (trigger). Visitantes: `site_articles()` (anon) entra em `loadSite()` (cache do site; guardar
  chama `updateTag`). Páginas `/conselhos` e `/conselhos/[slug]` (em `SITE_PATHS`/`ARTICLE_PREFIX`, mapa do site), secção
  «Conselhos e novidades» na página inicial (3 mais recentes) e os da especialidade na página dela e em `/pilates`; cada
  artigo leva o aviso «Não substitui a avaliação por um profissional de saúde» e «Marcar online». Sem artigos de exemplo:
  textos só da equipa e **só factuais** (dúvidas 24–25). Regras em `src/lib/site/articles.ts`, componentes em
  `src/components/site/SiteArticles.tsx`.
- **Visitas ao site sem cookies** (2026-12-23, `20270220090000_site_visits.sql`, sem fornecedor): `SiteBeacon` (no
  `SiteHeader`) envia a página vista e os cliques em «Marcar» (links `/cliente`) e no telefone para `/api/visita` (só a mesma
  origem, robôs não contam: `isBot`, também o «HeadlessChrome» dos testes) → `site_visit_add` (anon, ≤ 100 000/dia).
  `site_visits` guarda **só contagens** por dia × página × tipo × origem × aparelho, sem IP, cookies nem hora; sem auditoria.
  Relatórios → **Site** (`/relatorios/site`, `site_visit_stats(de, até)`, `reports.view`, ≤ 366 dias). São páginas vistas,
  não pessoas. Regras em `src/lib/site/visits.ts`; parágrafo na página de privacidade; dúvida 42.
- **Avaliações do Google no site** (2026-12-22, `20270113090000_google_reviews.sql`): `site_settings.google_place_id` +
  `google_reviews_enabled` (desligado; ligar exige o Place ID; Definições → Site, `GoogleReviewsForm`). A página inicial
  mostra «O que dizem de nós» (`GoogleReviews`) só com `site_google_reviews()` (anon); as avaliações pedem-se a
  `/api/avaliacoes` quando a secção se aproxima do ecrã → Places API (New) com `GOOGLE_PLACES_API_KEY` (só servidor),
  **sem cache nem cópia** (regras do Google: só o Place ID se guarda). Responde sempre 200 (`ok: false` → a secção
  desaparece). Até 5 pela ordem do Google, **nunca filtradas**, com autor (link do perfil), «Google Maps» (`translate="no"`),
  «Ver todas» e «Deixar uma avaliação»; texto original (`parsePlaceReviews`, `src/lib/site/reviews.ts`). Dúvida 37.
- **Pilates**: turmas (`class_templates`) geram aulas (`class_sessions`, 8 semanas à frente) ao
  abrir o Pilates (equipa ou cliente) com `generate_sessions`; cada aula ocupa o instrutor e bloqueia
  o estúdio em `occupancy`. Lugares fixos = `class_memberships` (inscrevem nas aulas futuras).
  Inscrições `class_enrollments` (fixed/single/makeup/trial; lotação garantida na BD). Reposições no
  `credit_ledger` (grant/use/return/void, só de acrescentar). Lista de espera `waitlist_entries`
  (aula: 2 h; lugar fixo: 24 h; ofertas expiram sozinhas). Escritas só por funções `pilates_*`
  (equipa) e `portal_pilates_*` (cliente). Pagamentos `manual_payments` (só anular com motivo).
  Permissões: `pilates.attendance` (instrutor), `pilates.manage` e `payments.manage` (receção);
  regras em `pilates_settings` só com `catalog.manage`. Dia fechado → aulas canceladas com reposição.
  Tarefa automática `pilates-manutencao` (pg_cron, de 15 em 15 min): cria aulas e avança a lista de espera.
- **Pilates: agenda, preçário e mensalidade** (2026-12-04): `/aulas` é a agenda das aulas (`vista` semana/dia/lista,
  `por` instrutor/sala; `buildColumns`, `src/lib/pilates/agenda.ts`, `PilatesAgendaGrid`); a agenda geral recebe as
  aulas de quem tem coluna como bloco `kind: "pilates"` (sem alunos). Artigos `pilates_products` (monthly com
  `classes_per_week`, single, trial, adjustment sem preço; um ativo por frequência/tipo; Definições → Preçário →
  Pilates, `catalog.manage`). `manual_payments.pilates_product_id` + `item_name` (cópia do nome, escrita **só** pelo
  trigger `payments_pilates_item`, que também confirma que a mensalidade é do cliente); a Caixa mostra
  `paymentItemLabel`. Mensalidade: `pilates_plans.product_id`, `price_reason` (preço ≠ tabela exige motivo, trigger),
  `cancelled_at` (mudança futura que não chegou a começar). Trigger `class_memberships_plan`: 1.º lugar sem mensalidade
  → cria-a; sem lugares → termina no fim do mês e anula as futuras sem pagamento. Mudanças com confirmação:
  `pilates_plan_check(cliente)` (proposta: create/change/end, por omissão no dia 1 do mês seguinte) e
  `pilates_plan_set(cliente, artigo, preço, motivo, desde)`; `PlanSuggestionBox` nos lugares fixos e na ficha.
- **Pilates: hora livre na agenda** (2026-12-22, `20270111090000_pilates_single_session.sql`, só `pilates.manage`):
  carregar numa hora livre de `/aulas` (semana ou dia; a grelha aparece mesmo sem aulas) abre `PilatesSlotMenu` com
  «Criar turma aqui» (`/aulas/turmas?nova=1&dia=&hora=&instrutor=|sala=`, formulário já preenchido por
  `templateFromSlot`) e «Aula só neste dia» (`/aulas/nova`, `SingleSessionForm` → `pilates_session_create`: aula com
  `template_id` vazio, nome do serviço, sem lugares fixos; mesmas regras das outras aulas pelos triggers). Contas em
  `src/lib/pilates/slot.ts` (minuto arredondado aos 15). Testes: colunas `pilates-column` com `data-day`,
  `data-start-min`, `data-px-per-min`.
- **Pilates: vários meses e dívida** (2026-12-05): `private.pilates_months(cliente|null, de, até)` dá uma linha por
  cliente × mês (vale a mensalidade em vigor mais recente desse mês → mudança a meio do mês não cobra duas vezes);
  mês pago = há pagamento `pilates_monthly` não anulado desse mês (o valor registado é o combinado). Por pagar passa a
  **dívida** no dia limite `pilates_settings.monthly_due_day` (8 por omissão, Definições → Pilates; nunca antes do
  início da mensalidade). `private.pilates_due` entra em `client_debt`, `client_account.pilates_due` e nos devedores do
  `cash_summary` (`pilates_cents`). Grelha `pilates_months_grid(de, até)` (≤ 12 meses; `/aulas/mensalidades?vista=meses`,
  `src/lib/pilates/months.ts`); pagar vários meses `pilates_pay_months(cliente, meses[], forma, data, nota)` = um
  pagamento por mês com o preço da mensalidade (`PayMonthsForm`, também na ficha). Portal: `portal_pilates_plan()`
  (mensalidade, mudança marcada, meses ±; sem o motivo do preço especial).
- **Relatórios** (`/relatorios`, permissão `reports.view`, só o administrador por omissão): uma função
  `report_activity(de, até)` devolve números agregados (marcações por profissional × especialidade × estado ×
  origem, Pilates, pagamentos, clientes novos, por dia). **Nunca** nomes de clientes nem dados clínicos.
  Valor = preçário (preço − desconto) das realizadas (`arrived`/`completed`). CSV com `;` e vírgula decimal.
- **Ocupação da agenda** (2026-12-21, `20270104090000_occupancy.sql`, `/relatorios/ocupacao`, `reports.view`):
  `report_occupancy(de, até, profissional?)` (≤ 366 dias) conta **meias horas do horário** (`working_hours`) sem os dias
  fechados, as ausências (`time_off`) e os bloqueios (`agenda_blocks`); ocupada = marcação não cancelada (as faltas
  contam: a hora esteve reservada) ou aula de Pilates do instrutor; o que fica fora do horário não conta. Devolve por
  profissional (horário, ocupado, ausências/bloqueios, marcações passadas, faltas, desmarcações tardias), grelha dia da
  semana × hora e por semana. Período a decorrer conta só até hoje («até hoje»). Contas e CSV em
  `src/lib/reports/occupancy.ts`. Só números, nada de clientes.
- **Agenda no calendário do telemóvel** (2026-12-21, `20270107090000_calendar_feed.sql`, 8.ª das 8 melhorias): em «A minha
  conta» (`CalendarFeedCard`) cada pessoa da equipa liga um link iCal pessoal (`calendar_feed_token(reset)`,
  `calendar_feed_status`, `calendar_feed_off`; código aleatório de 32 hex em `private.calendar_feeds`). O link
  `/api/calendario/<código>.ics` (sem sessão, anon `calendar_feed(código)`: link errado/trocado/desligado ou pessoa inativa →
  P0002 → 404) dá **só** id, início e fim das marcações não canceladas, aulas de Pilates do instrutor e bloqueios, de 30 dias
  atrás a 180 à frente; o ficheiro (`buildIcs`, `src/lib/agenda/ical.ts`) diz sempre «Ocupado»: **nunca** clientes, serviços,
  salas, tipo ou nota do bloqueio (os calendários do Google/Apple guardam cópias). «Criar link novo» invalida o antigo.
- **Convite para voltar** (2026-12-21, `20270106090000_winback_kind.sql` + `20270106090100_winback.sql`): email automático
  (`message_kind` `winback`, na tarefa `mensagens`) com `message_settings.winback_enabled` (desligado por omissão) a quem
  está `winback_months` (6) meses sem vir (`private.last_visit`: consulta «Chegou»/«Concluída» ou aula com presença) e sem
  nada marcado (consultas, aulas, lugar fixo), só até 30 dias depois dessa data (`private.winback_candidates`). Só com o
  consentimento `marketing_email` (dúvida 30), **nunca** pela alta nem pela ficha clínica, **nunca** a quem teve consultas
  de especialidades `clinical_restricted`, no máximo um por cliente a cada 12 meses. Texto só com factos (sem serviço,
  profissional, promessas nem preços, dúvida 24), link «Marcar» se o portal estiver aberto e «deixar de receber»
  (`unsub_code` → `marketing_email`). `winback_stats()` (`messages.manage`): quantos sairiam hoje, enviados e quantos
  voltaram a marcar (só números). Para clientes antigos há as Campanhas («Não vêm há X meses»), à mão.
- **Aviso da mensalidade por pagar** (2026-12-22, `20270119090000_pilates_overdue_kind.sql` +
  `20270119090100_pilates_overdue.sql`): email automático (`message_kind` `pilates_overdue`, na tarefa `mensagens`) com
  `message_settings.pilates_overdue_enabled` (desligado por omissão) quando uma mensalidade passa
  `pilates_overdue_days` (5) dias do dia limite (`due_on` de `private.pilates_months`) sem pagamento; só até 14 dias
  depois desse dia (ligar não escreve a todas as dívidas antigas). Só a quem não recusou `reminders`, com email, ativo;
  **um por cliente × mês** (índice único em `details->>'month'`). `details` = mês, meses em dívida, total, `online`
  (pagamentos online da mensalidade + portal aberto → link `/cliente/pagamentos`); refeitos antes de enviar
  (`pilates_overdue_outbox_skip`: pago, sem autorização ou desligado → não sai). Texto (`templates.ts`,
  `parseOverdueDetails`) só com o mês e o valor, **nunca «Pilates»** nem saúde. `pilates_overdue_stats()`
  (`messages.manage`). Dúvida 38.
- **Despesas e financeiro** (2026-12-21, `20270102090000_finance.sql`, permissão `finance.manage`, só o administrador):
  `/relatorios` tem separadores (`ReportsTabs`): Atividade, **Financeiro** (`/relatorios/financeiro`) e **Despesas**
  (`/relatorios/despesas`). `expenses` (data, categoria, descrição, valor pago **com IVA**; só de acrescentar, anular com
  motivo `expense_void`; fonte manual/recurring/import), despesas fixas `expense_recurring` (`expense_add(…, repetir)`,
  `expense_recurring_change`/`_stop`; `expenses_sync()` cria a linha de cada mês **uma só vez** até ao mês atual) e
  importações do contabilista `expense_imports` (`expenses_import(linhas, substituir)`: o ficheiro lê-se no navegador,
  `src/lib/reports/expense-import.ts`, categoria pelo n.º da conta SNC ou palavras; substituir anula o que havia nesses
  meses). `report_finance(de, até)`: receita = pagamentos recebidos por mês, despesas por mês × categoria, consultas
  realizadas e packs pagos por gastar. Contas em `src/lib/reports/finance.ts` (categorias `EXPENSE_CATEGORIES`;
  amortizações, juros e imposto ficam **abaixo do EBITDA**; ponto de equilíbrio com prestadores, material e comissões
  bancárias como variáveis). Salários entram como **um total do mês** com o **custo total para a empresa** (bruto + Segurança Social + seguro
  de acidentes de trabalho), nunca por pessoa; despesas com o **IVA pago** (é custo, serviços isentos). Valores de gestão,
  não são as contas oficiais (dúvida 34, respondida). Testes e2e no projeto `global` (as despesas fixas preenchem todos os meses).
- **Margens** (2026-12-21, `20270105090000_staff_costs.sql`, `finance.manage`, separador «Margens» em
  `/relatorios/margens`): custo de cada profissional em `staff_costs` (`monthly` = custo total para a empresa por mês,
  `per_session` = prestador; histórico: `staff_cost_set(pessoa, tipo, valor, desde, nota)` termina o anterior no mês
  antes ou anula-o se começava no mesmo mês, `staff_cost_stop`; um só em aberto por pessoa; nada se apaga; só o
  administrador lê). `report_margins(de, até)` dá o trabalho por profissional × especialidade × mês (consultas
  realizadas com o valor do preçário, aulas dadas), o Pilates recebido, os custos e as despesas; as contas estão em
  `src/lib/reports/margins.ts` (`computeMargins`: Pilates repartido pelos minutos de aula; custo de quem faz várias
  especialidades repartido pelos minutos; sem atividade → linha própria; «Depois das outras despesas» = margem −
  despesas sem pessoal/prestadores e sem amortizações/juros/imposto). Custos por pessoa **só** aqui, nunca nas despesas.
  **Comissões** (2026-12-22, `20270114090000_staff_commissions.sql`): 3.º tipo `percent` em `staff_costs`
  (`amount_cents` = percentagem em centésimas, 4000 = 40 %, ≤ 10000, hint `cost_percent`) = percentagem do valor do
  preçário de **todas as consultas realizadas** («Chegou»/«Concluída»), **mesmo por pagar** (decisão do Rodrigo); aulas de
  Pilates não contam. Entra no custo das margens (repartido pelo valor de cada especialidade) e na secção «Comissões»
  (`computeCommissions`, mês a mês; quem não teve consultas não aparece; CSV com uma linha por pessoa × mês).
- **Descontos** (`discounts`, Definições → Marketing): percentagem ou valor fixo, datas opcionais (promoção) e
  especialidade opcional. `appointments.discount_id` → o trigger `appointments_apply_discount` calcula
  `discount_cents` **na BD** (erro `discount_invalid`/`discount_discipline`). Desconto habitual do cliente em
  `clients.discount_id` (a agenda sugere-o). O portal marca sempre ao preço normal.
- **Simulador** (`/definicoes/simulador`, `catalog.manage`): `portal_preview_services`/`portal_preview_slots`
  mostram o que o portal mostraria; o `BookingWizard` com `simulate` não marca nada.
- **Ficha clínica (Fase 6A)**: tabelas no esquema `clinical` (fechado à API, sem GRANTs, RLS sem políticas);
  **tudo** pelas funções `public.clinical_*` (SECURITY DEFINER). Acompanha (vê e escreve) quem tem/teve
  marcação ou aula com o utente, ou está num acompanhamento aberto (`private.clinical_follows`); precisa de
  `clinical.access`. Quem não acompanha só **lê** com motivo (`clinical_open_with_reason`, 12 h). Especialidades
  com `disciplines.clinical_restricted` (Psicologia) só para quem é dessa especialidade e acompanha, ou colegas
  autorizados (`clinical_authorize`); o motivo não as abre. Escrever exige ser da especialidade do registo.
  Registo editável pelo autor 24 h, depois só acrescentos (`clinical.addenda`). Nada se apaga (trigger).
  Cada abertura → `audit.record_view('clinical','record', cliente)`. Modelos em `public.clinical_templates`
  (o registo guarda uma cópia das perguntas). Testes e2e **não apagam** dados clínicos (desligam).
- **Ficha clínica 6B**: anexos `clinical.attachments` (PDF/JPEG/PNG ≤5 MB, tipo verificado pelos primeiros bytes
  com `sniffMime`; abrir por `/clientes/[id]/clinica/anexo/[id]`, registado). Documentos `clinical.documents`
  (relatório, inaptidão com período) **não mudam depois de emitidos**; impressão A4 com `Letterhead` (dados de
  `site_info`) e cédula (`staff_members.professional_id`). Consentimentos: textos `public.consent_templates`
  (versão sobe ao mudar o texto), assinaturas `clinical.consents` (texto+versão+PNG da assinatura; recolhe quem
  tem `clients.manage` ou acompanha; revogar com motivo; ver = `clients.view`, registado). Questionário antes
  da consulta: modelos com `for_portal`; `portal_questionnaire*` (só o próprio cliente, só respostas a perguntas
  do modelo, muda até ser revisto); `clinical_questionnaire_review` cria a anamnese. Declaração de presença
  (`/agenda/declaracao/[id]`): só com "Chegou"/"Concluída", **sem especialidade por omissão** (dúvida 27).
  **Janela da marcação**: botão azul «Ficha clínica» (`appt-clinical-link`, só `clinical.access`) e «Abrir ficha do cliente»
  logo por baixo do cliente; grupo "Declarações": "Declaração de presença" (apagada até "Chegou"/"Concluída") e
  "Declaração de inaptidão" (quem tem `clinical.access`) → `/clientes/[id]/clinica?documento=inaptidao&data=…`, que abre
  o documento já escolhido; duração rápida 1/2 semanas, 1/3 meses (`unfitnessUntil`, conta o 1.º dia) e texto
  automático até ser mudado à mão.
  **Quem emite a partir da marcação** (2026-12-19, decisão do Rodrigo): `appointment_document_access(marcação)` →
  `documentRoute` (`src/lib/clinical/document-access.ts`): quem acompanha e é da especialidade vai para a ficha
  clínica (como antes); o administrador e a receção (permissão `clinical.documents`) e outros profissionais com
  `clinical.access` **com motivo** usam `/agenda/documento/[id]?tipo=inaptidao|pedido-sessoes`
  (`AppointmentDocumentForm`, sem nada da ficha clínica) → `appointment_document_create` (especialidade da marcação,
  pedido só em marcações de Fisioterapia; guarda `appointment_id`, `access_basis` follows/permission/reason e
  `access_reason`). **Assina quem emite**; quem não é da especialidade sai «Pela …» (`author_in_discipline`). Quem
  emitiu reabre o próprio documento (`clinical_document_get`) sem ver a ficha. **Carimbo da empresa**
  (`CompanyStamp`, dados de `site_info`) no fim da presença, documentos clínicos e declaração para reembolso.
  **Pedido de sessões** (`session_request`, só Fisioterapia — BD `documents_session_request_physio`): n.º de sessões
  (plano atual ou 20) + "sintomatologia referente a" (diagnóstico atual) + os 5 códigos fixos `SESSION_REQUEST_CODES`
  (2380, 2340, 2345, 2338, 2343); botão "Pedido de sessões" na marcação (`?documento=pedido-sessoes`). Todos os
  documentos impressos levam o logótipo vertical da Rclinic (`Letterhead`).
  **Declarações por email** (2026-12-22, `20270112090000_document_emails.sql`): «Enviar por email» na declaração de
  presença e nos documentos emitidos (`SendEmailButton`, ações em `src/app/(equipa)/agenda/declaracao/actions.ts`):
  `document_email_start(tipo, marcação, documento, …)` (quem pode ver o documento; presença só com «Chegou»/«Concluída»;
  sem email na ficha → hint `doc_email_no_email`) → o servidor faz o **PDF** (`buildDeclarationPdf`,
  `src/lib/print/pdf.ts`, pdf-lib; logótipo e símbolo vetoriais em `brand-paths.ts`) e lê o email da ficha só com a
  chave secreta (`document_email_target`/`document_email_mark`); envia pela Brevo (modo de teste sem ela). Só o email
  da ficha; assunto «Documento da Rclinic», texto e anexo `Rclinic-documento-<dia>.pdf` **sem dizer que documento é**
  (`documentEmail`, dúvida 36). `document_emails` guarda quem/quando/estado (e as horas da presença), nunca o texto
  nem o email; `document_emails_list` mostra «Enviado por email» na página. **Horas da presença editáveis** («Das»/«às»,
  `?inicio=&fim=` em hora de Lisboa, sempre no dia da marcação; `presenceTimes`/`presenceSegments` em
  `src/lib/agenda/presence.ts`, partilhados pelo ecrã e pelo PDF).
- **Avaliação estruturada**: "Avaliação inicial" (`assessment`) = anamnese (`data.anamnesis`, modelo de anamnese) +
  exame (`data.fields/answers`, modelo de exame) + `data.clinical` (diagnóstico primário/secundários em texto
  livre, objetivos curto/longo prazo, plano + frequência + n.º de sessões, prognóstico favorável/reservado/
  desfavorável + notas). A reavaliação traz `data.clinical` atual já preenchido (`currentSections`). O 1.º registo
  numa especialidade/acompanhamento abre em "Avaliação inicial", os seguintes em "Registo de sessão"
  (`defaultEntryKind`); com um só acompanhamento aberto, fica escolhido. O acompanhamento mostra o diagnóstico
  atual e o histórico (`diagnosisHistory`). Sem mudança automática para reavaliação (decisão do Rodrigo).
- **Utente que volta** (acompanhamentos = problemas): terminar exige motivo `close_reason` (`discharge` "Alta",
  `self_discontinued`, `no_shows`; `clinical_close_episode(id, motivo, nota)`), reabrir com `clinical_reopen_episode`;
  cada mudança fica em `clinical.episode_events`. **Nada de prazos** (decisão do Rodrigo). "Novo registo" sem nenhum
  acompanhamento aberto mas com histórico pergunta "mesmo problema (reabrir → reavaliação) ou problema novo (novo
  acompanhamento → avaliação inicial)"; o formulário tem sempre "Problema novo?". Diagnóstico e plano nunca passam
  entre acompanhamentos. Perguntas de anamnese com `carry: true` (antecedentes, medicação, atividade) vêm preenchidas
  da anamnese anterior com o mesmo modelo, para confirmar (`carriedAnswers`). **Linha do tempo** no topo da ficha
  (`buildTimeline`, `Timeline.tsx`): 1.ª vez → hoje, um acompanhamento por linha, avaliações/reavaliações, lista.
- **Ficha clínica 6C**: perguntas em **número** nos modelos (`type: "number"`, `unit`); gráfico de evolução
  (`EvolutionChart`, `evolutionMeasures`) da dor (EVA) e das medidas em número, uma de cada vez, com tabela.
  Biblioteca `public.exercises` (equipa clínica cria; nomes únicos). Planos `clinical.exercise_plans` + itens
  (cópia do exercício; atualizar marca os antigos como retirados; terminar tira do portal); funções
  `clinical_exercise_plan*` e `portal_exercise_plans` (só planos ativos do próprio). Portal: `/cliente/exercicios`.
- **Recebimentos e packs (Fase 3B)**: pagamentos em `manual_payments` (também `kind` `appointment`/`pack`, com
  `appointment_id`/`client_pack_id` do mesmo cliente); só se anulam. **Estado da fatura** por pagamento em
  `payment_invoices` (sem linha ativa = **Por faturar**; com `nif` = com NIF; sem = consumidor final; corrigir = anular
  e registar outra). **Não existe "sem fatura"** (dúvida 28). Aviso a partir de 5 dias úteis por faturar. Packs:
  `pack_types` (+ `pack_type_services`, prazo `validity_days` ou sem prazo) → vendidos `client_packs` (cópia de nome,
  sessões, preço; `pack_sell`, `pack_extend` com motivo em `client_pack_changes`, `pack_cancel`). Sessão gasta =
  marcação não cancelada com `appointments.client_pack_id` (trigger `appointments_check_pack`: cliente, serviço,
  prazo, sessões, com bloqueio). **Dívida** = marcações "Chegou"/"Concluída" sem pack − pagamentos + packs por pagar.
  Leituras: `client_account`, `appointment_billing`, `cash_summary` (só `payments.manage`/`reports.billing`),
  `portal_packs` (cliente). Ecrãs: Definições → Packs, janela da marcação ("Pagamento"), ficha do cliente ("Conta do
  cliente"), menu **Caixa** (`/caixa`). Pagamentos online e Moloni ficam para depois (contas por criar).
- **Faturação no Moloni** (2026-12-06): definições `invoicing_settings` (`billing.manage`, Definições → Faturação):
  ligar, emitir sozinho ao registar (`auto_issue`, trigger `manual_payments_invoice_auto`, junta os pagamentos do mesmo
  cliente na mesma transação), empresa/série/prazo, isenção (código AT, **M07** = Art. 9.º), formas de pagamento →
  ids do Moloni, artigos por referência (consultas/packs/Pilates/outros; a linha leva o nome do que se pagou), email,
  limite do consumidor final (1000 €, dúvida 31). Fila `invoice_jobs` + `invoice_job_payments` (um pagamento só numa
  emissão ativa, índice único `active`): `invoice_request(pagamentos, nif)` (Caixa "Emitir no Moloni"), servidor com a
  chave secreta `invoice_jobs_claim`/`invoice_jobs_mark`/`invoice_job_emailed` (só `service_role`); falha passageira
  repete até 5× (cada vez mais espaçado), recusa/configuração não; ao repetir procura primeiro pela `our_reference`
  (`RC-…`) para não emitir duas vezes. Emitida → `payment_invoices` com `source = 'moloni'` e `provider_document_id`
  (corrigir = **nota de crédito no Moloni**, depois "Já fiz a nota de crédito"). `processInvoiceJobs`
  (`src/lib/billing/invoicing.ts`) corre logo a seguir ao pedido/registo e na rota `/api/faturas/processar` (pg_cron
  `faturas`, 5 min, URL em `private.app_config`). **Sem `MOLONI_*` = modo de teste** (estado `test`, fica "Por
  faturar"). PDF: `/caixa/fatura/[id]` (link temporário do Moloni) e anexo no email (Brevo). Botão "Registar fatura"
  (à mão) continua sempre disponível.
- **Venda rápida — "Caixa" na agenda** (2026-12-07, como no Zappy): `SaleDialog` abre-se na janela da marcação
  ("Caixa — pagar e faturar", só com valor por pagar) ou no botão redondo da agenda (`sale-fab`, escolhe o cliente).
  Linhas: marcações por pagar (até hoje, 180 dias, + a aberta, mesmo futura), serviço sem marcação (fica "Outro" com o
  nome do serviço), pack (vende-o) e "+ Outro" (descrição). Forma de pagamento obrigatória ou «Fica em dívida» (só
  marcações e packs). Tudo numa transação: `sale_context(cliente, marcação)` e `sale_checkout(cliente, linhas, forma,
data, faturar, nif)` (`payments.manage`; regras na BD, hints `sale_*`); com o Moloni ligado, um só pedido de
  fatura-recibo para a venda toda e link para o PDF. Secção **"Fatura"** sempre à vista: «Emitir fatura-recibo agora»
  (por omissão com o Moloni ligado) ou «Só registar o pagamento (faturar mais tarde)» (fica «Por faturar»); a escolha
  manda sempre — os pagamentos da venda não passam pela emissão automática (flag de transação `rclinic.sale_checkout`).
  **NIF sempre da ficha** (`private.client_invoice_nif`; sem NIF = consumidor final, só abaixo do limite) e **entrega**
  «Imprimir» / «Enviar por email» (`invoice_jobs.delivery`; email só com email na ficha, por omissão quando existe;
  imprimir abre o PDF num separador aberto no clique; `null` = segue `send_email`; `sendByEmail`). Ao registar, marcações de hoje/antes ainda "Pendente"/"Confirmada"
  passam a "Concluída". Produtos com stock: ver abaixo.
- **Produtos e stock** (2026-12-22, `20270110090000_product_kind.sql` + `20270110090100_products.sql`, permissão
  `stock.manage`: administrador e gerente; a receção vende na Caixa e recebe-a só por pessoa): `products` (nome único, referência, preço de venda **com IVA**,
  **taxa 6/13/23 ou código de isenção `Mxx`**, um dos dois obrigatório — dúvida 35, nada assumido; `min_stock`; desativar,
  nunca apagar) e movimentos `product_stock_moves` (só de acrescentar: `in` entrada com custo opcional, `adjust` acerto
  com motivo, `sale`/`sale_void` só pelo trigger `manual_payments_product_stock`). Stock = soma (`products_stock()`).
  Venda: linha `product` no `sale_checkout` (quantidade 1–99, `manual_payments.kind = 'product'` + `product_id` +
  `quantity`, nunca em dívida); anular o pagamento devolve o stock. **Sem stock vende-se na mesma** (decisão do Rodrigo)
  com aviso na Caixa (`stockWarning`) e «Conferir stock» na lista quando fica negativo; `stock_settings.block_without_stock`
  (desligado) recusa a venda (hint `sale_no_stock`). Fatura: produto isento leva o seu código; **produto com IVA não sai
  pela plataforma** (`InvoiceConfigError`, emite-se no Moloni e «Registar fatura») até à resposta do contabilista. Artigo
  `PRODUTO` no Moloni (`product_refs.product`). Ecrã `/definicoes/produtos` (`ProductsEditor`), regras em
  `src/lib/billing/products.ts`.
- **Pagamentos online, parte A** (2026-12-19; `20261222090100_online_payments.sql`): MB WAY ou referência Multibanco
  (`payment_method` `mb_reference`, só online). Interruptores em `online_payment_settings` (Definições → Pagamentos
  online, `billing.manage`; **todos desligados por omissão**): `allow_pilates`, `allow_packs`, `allow_debts`,
  `allow_requests` (as 7 opções em `ONLINE_OPTIONS`; «antes da consulta», «aula avulsa/experimental» e «ao marcar
  online» chegam nas partes B e C). A BD decide o que se paga: `private.client_payables` (chaves `m:plano:mês` até ao
  mês seguinte, `p:pack`, `a:marcação`); uma tentativa `online_payments` em curso guarda as suas linhas. Portal
  `/cliente/pagamentos` (`portal_payables`, `portal_payment_start`); pedido da receção na ficha (Conta →
  «Pedir pagamento por email», `payment_request_create`; email só com o valor e o link) → `/pagar/<código>` sem entrar
  (`payment_request_view/start/payment`, anon; **nunca** mostra nome nem o que se paga; o código não se lê pela
  tabela). Confirmar **só o servidor** (`online_payment_confirm`, idempotente): cria os `manual_payments`
  (`online_payment_id`, «Online · …» na Caixa) e pede a fatura-recibo (NIF da ficha, por email); linha já paga
  entretanto → «Outro» + `needs_review` (Caixa → «Pagamentos online» → «Já revi»). Telemóvel MB WAY não se guarda
  (só 3 algarismos). Empresa por escolher: sem `PAYMENTS_PROVIDER` = **modo de teste** («Simular pagamento
  recebido»); avisos da empresa em `/api/pagamentos/confirmar`.
- **Pagamentos online, parte B** (2026-12-19; `20261224090000_online_payments_part_b.sql`): interruptores
  `allow_upcoming` («Pagar antes da consulta»: marcações «Pendente»/«Confirmada» por vir, sem pack, tipo `upcoming`,
  chave `a:` como as dívidas; `private.appointment_open_due`) e `allow_classes` (inscrições `single`/`trial` inscrito ou
  veio, sem pagamento, ao preço do artigo ativo do preçário; tipo `class`, chave `e:inscrição` → `manual_payments`
  `pilates_single` com `enrollment_id` e artigo). A receção pode pedir tudo por email (`private.all_payable_kinds()`).
  Portal: «Pagar já · X €» nas próximas marcações (`pay-before`), «Aulas por pagar» no Pilates (`PayNowList`), links
  `payHref` → `/cliente/pagamentos?pagar=…` (`initialPicked`). Chaves validadas por `PAYABLE_KEY`. Consulta/aula paga
  online e depois desmarcada → trigger `online_paid_cancelled` põe o pagamento online «para rever» (a receção decide).
- **Pagamentos online, parte C** (2026-12-19; `20261226090000_online_payments_part_c.sql`): `allow_booking` («Pagar ao
  marcar online», precisa do MB WAY) e `booking_hold_minutes` (15 por omissão, 5–60). Trigger
  `appointments_payment_hold` (só ao inserir): marcação do portal (`source = 'portal'`), «Confirmada», sem pack, com
  valor → `appointments.payment_hold_until` = agora + minutos (não muda depois; mudar de hora no portal mantém-na).
  Serviços que pedem confirmação e grátis não ficam à espera. Linha `upcoming` com `hold_until` (tipo `held` em
  `online_kinds`, mesmo com «Pagar antes da consulta» desligado); `portal_payment_start` recusa referência MB com hold
  (hint `online_hold_mbway`). `private.booking_holds_expire()` (pg_cron `reservas-por-pagar`, cada minuto) desmarca
  (`cancelled_on_time`, motivo «Marcação online não paga a tempo») as que passaram o prazo sem pagamento e sem MB WAY
  em curso, e manda o aviso de desmarcação. Pago depois de desmarcada → «Outro» + «para rever». App:
  `portal_booking_pay_info` (aviso e botão «Marcar e pagar» no `BookingWizard`), `bookAction` devolve
  `portal_booking_payment` e abre `/cliente/pagamentos?pagar=a:…`; «Pague até às…» no `PayablesPicker` e nas marcações.
- **Mensagens (Fase 4)**: fila `message_outbox` (escrita só por funções). A BD decide o quê/quando:
  `private.enqueue_reminders` (véspera depois de `message_settings.reminder_send_time`, SMS e/ou email, Pilates se
  `reminder_pilates`; sem lembretes para as especialidades/profissionais em `reminder_skip_disciplines`/`reminder_skip_staff`,
  verificado também ao enviar — `private.reminder_excluded`) e o trigger da lista de espera (`waitlist_offer`). A tarefa `mensagens` (pg_cron, 5 min) chama
  `private.messages_tick()` → pg_net → `/api/mensagens/enviar` (URL em `private.app_config`; o seed apaga-a localmente).
  A rota usa `messages_claim`/`messages_mark` (só `service_role`) e `dispatchMessages`; sem fornecedor = **modo de
  teste** (estado `test`, nada sai). Fornecedores por variáveis (`SMS_PROVIDER`, `EMAIL_PROVIDER`, `BREVO_API_KEY`,
  `EMAIL_FROM`). SMS: `toSmsText` (sem acentos, ≤160), só 08:00–21:00. Textos **sem serviço/especialidade/profissional**.
  **Consentimentos** `client_consents` (só de acrescentar; lembretes = sim por omissão, o resto não, dúvida 29):
  `client_consent_state`, `portal_message_prefs`/`portal_set_message_pref`, `consent_summary`. Permissão `messages.manage`.
- **Mensagens (Fase 4, parte 2)**: **avisos de marcação** (`booking_created/changed/cancelled`, só email + push) —
  a equipa chama `messages_notify_booking(ids, kind, old)` quando o visto "Avisar o cliente" está ligado (série = um
  aviso com a lista); o portal avisa sempre (trigger `appointments_notice`, que também manda push à equipa,
  `staff_booking`, sem nome nem serviço). Seguem o consentimento dos lembretes e as exclusões. **Push**:
  `push_subscriptions` (`push_subscribe`/`push_unsubscribe`), `public/sw.js`, `PushToggle` em `/conta` (equipa) e
  Preferências (cliente); chaves `VAPID_*` (sem elas = modo de teste); aparelho que desaparece (404/410) é apagado.
  **Campanhas** `campaigns` (`messages.manage`; rascunho → `campaign_send`, não se desfaz): só para quem autorizou
  `marketing_sms`/`marketing_email`, grupos `campaign_recipients`; cada mensagem tem `unsub_code` → `/sair/[código]`
  (botão) e `/api/sair/[código]` (um clique, `List-Unsubscribe`); recusa = nova linha com origem `link`.
- **Confirmar ou desmarcar pelo lembrete** (2026-12-19, `20261225090000_reminder_reply.sql`): cada lembrete de consulta
  (SMS/email) tem `message_outbox.reply_code` (trigger) → link `/r/<código>` (sem entrar; `reminder_reply_info`,
  `reminder_reply`, anon; só dia e hora, nunca serviço/profissional/nome; o link caduca à hora da marcação). «Confirmo
  que vou» grava `appointments.client_confirmed_at` (só pela função, flag de transação `rclinic.reminder_reply`; mudar a
  hora apaga; o estado não muda) → etiqueta «OK» na agenda, linha no resumo e na janela da marcação. «Não posso ir»
  **desmarca sempre** (decisão do Rodrigo): a tempo `cancelled_on_time`, a menos de `cancel_cutoff_hours`
  `cancelled_late`; aviso de desmarcação ao cliente e notificação ao profissional (`what: declined`).
  **Aulas de Pilates** (2026-12-22, `20270108090000_class_reminder_reply.sql`): o lembrete da aula (`class_reminder`) também
  tem link; `reminder_reply_info` devolve `what` (`appointment`/`class`) e `makeup`. «Confirmo» grava
  `class_enrollments.client_confirmed_at` (etiqueta «Confirmou» na aula, `enrollment-confirmed`); «Não posso ir» usa
  `private.cancel_enrollment` (regras do portal: com ≥ `pilates_settings.cancel_notice_hours` fica com reposição, com menos
  perde a aula; a lista de espera avança) e avisa o instrutor. Textos em `src/lib/messages/reply.ts`.
- **Controlo de faltas** (2026-12-19, `20261228090000_no_shows.sql`): `client_attendance(ids)` (só a equipa, só números)
  conta `no_show` e `cancelled_late` dos últimos `portal_settings.no_show_months` meses (6). Aviso na janela da marcação
  (`appt-attendance`, vermelho a partir de 2 faltas), no resumo ao passar o rato e na ficha (`client-attendance`); textos
  em `src/lib/clients/attendance.ts`. Bloqueio online **opcional** `portal_settings.no_show_block` (vazio = desligado,
  por omissão; Definições → Portal): com N faltas o portal recusa marcações novas (trigger, hint `no_show_blocked`); a
  equipa marca sempre. Desmarcações tardias só avisam, não bloqueiam.
- **Lista «Contactar»** (2026-12-22, `20270115090000_no_show_contacts.sql`, só `agenda.manage`): quem ficou «Faltou» ou
  «Desmarcou tarde» nos últimos 7 dias (`private.no_show_contact_days`) aparece no ecrã «Hoje» (`FollowupList`,
  `today-contact`) e na janela da marcação (`NoShowContactBox`, `appt-contact`/`appt-contact-done`) até alguém registar
  «Liguei», «Mandei mensagem» ou «Remarcou» (`no_show_contact_add`; «Não atendeu» fica registado e mantém-no na lista).
  `no_show_followups()` (tentativas, quem tentou, próxima marcação), `no_show_contact_state(ids)`; `no_show_contacts` só
  de acrescentar, **sem notas** (nada de saúde). **Nada é enviado ao cliente.** Textos em `src/lib/agenda/no-show-contacts.ts`.
- **Aviso de pack a acabar** (2026-12-19, `20261229090000_pack_alerts.sql`): `client_pack_alerts(ids)` (só a equipa)
  dá os packs em vigor com ≤ 2 sessões por marcar ou prazo a ≤ 15 dias (todo usado só enquanto a última sessão tem
  ≤ 30 dias). Textos em `src/lib/billing/pack-alerts.ts` (`packAlertText`, `portalPackNotice`; limites
  `PACK_ALERT_SESSIONS`/`PACK_ALERT_DAYS`). Janela da marcação (`appt-pack-alert`), resumo ao passar o rato, ficha
  (`client-pack-alert`, «Vender outro pack» → Conta) e área de cliente (`pack-notice`, sobre `portal_packs`).
- **Ecrã «Hoje»** (2026-12-21, `20261230090000_today_screen.sql`, `/hoje`, menu «Hoje» com `agenda.manage`): marcações do
  dia (ou `?dia=amanha`) lidas pela tabela (RLS), com «Confirmou», dívida (`client_debts(ids)`, só `payments.manage`),
  questionário por preencher (`appointment_questionnaire_pending(ids)`), packs a acabar e faltas; totais no topo e
  «Fazem anos» (`clients_birthdays(dia)`, só `clients.view`). Lógica em `src/lib/agenda/today.ts`, leitura em
  `today-data.ts`. Nada clínico.
- **Inquérito de satisfação** (2026-12-21, `20270103090000_survey_kind.sql` + `20270103090100_surveys.sql`): só **email**,
  só com o consentimento `surveys` e com `message_settings.survey_enabled` (desligado por omissão). `private.enqueue_surveys`
  (na tarefa `mensagens`): no dia a seguir à **1.ª consulta** (`survey_after_first`) e quando o cliente está
  `survey_idle_days` (21) dias sem vir e **sem nada marcado** (consultas ou aulas), só até 2 semanas depois dessa data;
  um inquérito por consulta (`survey_responses.appointment_id` único); nunca especialidades `clinical_restricted`. Email
  sem serviço nem profissional, link `/inquerito/<código>` (`message_outbox.reply_code`, `survey_info`/`survey_answer`,
  anon, uma resposta, caduca em 30 dias) e «deixar de receber» (`unsub_code` → finalidade `surveys`). Resultados
  `/relatorios/inquerito` (`survey_results`, `reports.view`): média, índice de recomendação, por pergunta, por
  especialidade e comentários **sem nomes**. **Perguntas editáveis** `survey_questions` (Definições → Inquérito de
  satisfação, `messages.manage`; `SurveyQuestionsForm`): a principal 0–10 (`is_core`) fica sempre e não muda de tipo;
  as outras estrelas 1–5/sim-não/texto, mudam de ordem e desligam-se (nunca se apagam; tipo fixo depois de ter
  respostas, hint `survey_question_kind`); cada resposta guarda a cópia (`survey_responses.answers`). **Por
  profissional** (`survey_responses.staff_id`, do profissional da consulta por trigger): só com `surveys.staff`
  (só o administrador): médias de cada profissional **sempre** e o profissional de cada comentário (pedido do Rodrigo;
  abaixo de 5 respostas, `SURVEY_MIN_STAFF`, só avisa «poucas respostas»); a tabela só se lê com essa permissão.
  Nada de perguntas sobre o estado de saúde (dúvida 33). Textos em `src/lib/messages/survey.ts`.
- **Lista de espera das consultas** (`booking_waitlist`, `/agenda/espera`; regras em `src/lib/agenda/waitlist.ts`):
  4 urgências com prazo em dias (`booking_waitlist_settings`, Definições → Lista de espera, `catalog.manage`;
  pouco urgente sem prazo por omissão). Especialidade vem do serviço (trigger, hint `waitlist_discipline`);
  `staff_ids` vazio = qualquer um. Estados `open`/`booked` (com `appointment_id` do mesmo cliente,
  `waitlist_client`)/`removed` (com motivo); nada se apaga. Só quem pode marcar (`agenda.manage`/`manage_own`).
  A agenda sugere quem chamar (`slotCandidates`: profissional faz o serviço/especialidade, sem marcação nesse dia)
  na janela da marcação e depois de cancelar; marcar com `waitlistId` fecha a entrada (`closeWaitlist`).
  **Nada é enviado aos clientes** (decisão do Rodrigo). Nota da lista: disponibilidade, nada clínico.
- **«Abrir marcação» na ficha** (2026-12-22, pedido do Rodrigo): a ficha do cliente (`client-open-appointment`) e a
  ficha clínica (`clinical-open-appointment`) têm um botão dourado que leva à agenda no dia da marcação com a janela
  dela aberta (`/agenda?marcacao=<id>`; a agenda tira o parâmetro do endereço depois de abrir). Escolha em
  `pickCurrentAppointment` (`src/lib/agenda/open-link.ts`): a de hoje a decorrer ou a seguinte, senão a última de
  hoje, senão a próxima; canceladas nunca; sem nenhuma fica só «Nova marcação». Na ficha clínica vinda da marcação
  (`?marcacao=`) o botão é «Voltar à marcação». Cada linha das listas de marcações da ficha também abre a sua.
- **Ficha do cliente em separadores** (`/clientes/[id]?separador=`): `resumo` (dados + 5 próximas marcações),
  `marcacoes` (até 100), `conta` (`payments.manage`), `pilates`, `comunicacoes` (consentimentos, comunicações,
  mensagens); cada separador só carrega o que mostra. Campos `clients.sex` (`female`/`male`, só para os textos dos
  documentos: o pedido de sessões diz «da utente»/«do utente») e `clients.profession`; "Como nos conheceu" com
  sugestões (`SOURCE_SUGGESTIONS`). **N.º do Cartão de Cidadão não se guarda** até o jurista confirmar (dúvida 16).
- **Lista de clientes** (`/clientes`, `src/lib/clients/list.ts`): `clients_overview(q, ids, letra, estado, anos, inativos,
limite, início)` (SECURITY INVOKER: quem só vê a própria agenda só conta as suas marcações) dá última vinda
  (consulta "Chegou"/"Concluída" ou aula com presença), próxima marcação e estado: **Potencial** nunca veio, **Ativo**
  veio nos últimos 6 meses ou tem algo marcado, **Perdido** o resto. Filtros no endereço (`estado=ativos|perdidos|
potenciais|inativos`, `letra=A`, `anos=1` = fazem anos este mês). Exportar (`/clientes/exportar`, CSV com `;`) só com
  `clients.export` (administrador e gerente), contactos só com `clients.contacts`, cada exportação registada
  (`log_clients_export`).
- **Juntar fichas** (`/clientes/[id]/juntar`, `src/lib/clients/merge.ts`, permissão `clients.merge`: administrador e
  gerente): `client_merge(fica, repetida)` muda `client_id` em todas as tabelas de `private.client_merge_tables()`
  (marcações, pagamentos, packs, faturas, Pilates, listas de espera, consentimentos, mensagens, ficha clínica),
  preenche os campos vazios da que fica (o outro telemóvel vai para o alternativo; a conta da área de cliente passa) e
  desativa a repetida com `clients.merged_into`; fica em `client_merges` (ids e colunas, nunca valores). As regras
  "só de acrescentar"/"não muda" deixam passar **só a mudança de cliente** durante a junção (flag de transação
  `rclinic.client_merge` + `private.client_merge_move`). Tabela nova com `client_id` → acrescentar a
  `client_merge_tables`. Recusa (hint) `merge_two_accounts` (duas contas do portal) e `merge_pilates` (Pilates em
  simultâneo); `client_merge_preview` mostra só números. Fichas juntas não contam como duplicadas.
- **Seguros e subsistemas** (Fase 5, partes 1–2; **sem convenção**: o utente paga tudo e pede o reembolso):
  `public.insurers` (Definições → Seguros e subsistemas, `catalog.manage`; nome único sem maiúsculas/espaços; não se
  apagam, desativam-se) e `public.client_insurances` (entidade, n.º de beneficiário, validade; lê `clients.view`, muda
  `clients.manage`; terminar = `is_active false`, nada se apaga; entra em `client_merge_tables`, grupo `insurances`).
  `services.insurance_code` (opcional, ≤ 20) = código do serviço na declaração. Bloco na ficha (resumo), aviso «Tem
  seguro: …» na janela da marcação (`appt-insurance`) e na Caixa (`sale-insurance`) com `insuranceHint`. O pedido de
  sessões pode levar a entidade e o n.º (linha no fim, `sessionRequestDraft({ insurance })`). **Declaração para
  reembolso** `/clientes/[id]/reembolso?de=&ate=&seguro=` (`payments.manage`): sessões «Chegou»/«Concluída» do período
  com código, valor pago e n.º da fatura-recibo (`buildReimbursement`; sessões de pack mostram o pack e o pagamento do
  pack à parte); nada clínico; «não substitui as faturas-recibo». Convenção direta (preço partilhado, autorizações,
  cobrança à entidade) só quando houver acordo assinado; a faturação à entidade é dúvida para o contabilista.
  **Credenciais e fatura com códigos** (o seguro só reembolsa a fatura com os códigos da credencial): códigos dos atos
  `public.insurance_act_codes` (Definições → Seguros, `catalog.manage`; já vêm 2273, 2292, 2338, 2340, 2343, 2345, 2348, 2380) e `public.client_credentials` (do seguro do mesmo cliente, n.º, data, sessões, 1–12 códigos; trigger
  `client_credentials_check`, hints `credential_insurance`/`credential_codes`; entra na junção de fichas). Na Caixa,
  «Com os códigos do seguro» (pagamentos de um só cliente): `invoice_request_codes(pagamentos, nif, credencial, sessões)`
  guarda `invoice_jobs.code_lines` = uma linha por código, quantidade = sessões, valor da sessão **dividido em partes
  iguais** pelos códigos (o 1.º leva os cêntimos que sobram; total que não se divide certo pelas sessões é recusado,
  `private.invoice_code_lines`, pré-visualização `splitByCodes`). Emite-se **caso a caso** (todas no fim, no início com
  o compromisso, ou só as feitas). `buildInvoiceReceipt` usa essas linhas (artigo das consultas, nome «código - ato»).
- **Marcações em stand-by** (2026-12-22, `20270116090000_appointment_standby.sql`, pedido do Rodrigo): visto «Em stand-by
  (à espera que o cliente confirme)» na nova marcação → `appointments.standby_at` (só `source = 'staff'` e «Por confirmar», check;
  a BD põe a hora; mudar de estado tira-o, trigger `appointments_standby`). Ocupa a hora como as outras (conflitos iguais) e
  **não se desmarca sozinha**. **Nada é enviado ao cliente** (escolha do Rodrigo: só a receção confirma à mão):
  `messages_notify_booking` ignora-as, `enqueue_reminders` salta-as, `portal_my_appointments` esconde-as e
  `appointment_open_due` = 0 (não se paga antes). Agenda às riscas com «Stand-by» (`data-standby`, `standby-badge`); a janela
  mostra «Em stand-by desde…» e «Confirmar (o cliente vem)» (`confirmStandby`, com «Avisar o cliente por email ao confirmar»),
  o menu rápido «Confirmar (sai do stand-by)» (avisa o cliente). Também no «Hoje» e na ficha. Textos em
  `src/lib/agenda/standby.ts`.
- **Menu rápido da marcação** (`AppointmentQuickMenu`, como no Zappy): carregar numa marcação abre um menu junto dela
  (Abrir marcação, Chegou/Concluída/Faltou, **Caixa** — só com `payments.manage` e marcação não cancelada, abre o
  `SaleDialog` com a marcação já lá —, Ficha clínica — só com `clinical.access`, abre
  `/clientes/[id]/clinica?marcacao=…` —, Ver ficha do cliente, Copiar, Cortar, Cancelar marcação…); só mostra o que a
  pessoa pode fazer. "Cancelar…" abre a janela já na confirmação (foco em «Não»). Testes: `openAppointment(page)`
  (`e2e/helpers/agenda.ts`) depois de carregar no cartão.
  **Espaço vazio** (`SlotMenu`, `useFloatingMenu` partilhado): carregar numa hora livre abre um menu com «Colar aqui»
  (só com uma marcação copiada/cortada), «Nova marcação» e «Pôr na lista de espera» (`/agenda/espera?novo=1&quando=…
&profissional=…`, nota «Pode vir …»). A escolher hora para alguém da lista de espera, marca logo. Testes:
  `slotAction(page, …)` depois de carregar na grelha.
  **Bloquear tempo** (`agenda_blocks`, `BlockDialog`, `block-actions.ts`, regras em `src/lib/agenda/blocks.ts`): tipo
  (reunião, tempo pessoal, almoço, formação, outro), horas no mesmo dia, nota opcional e repetir (como as marcações,
  `series_id`). Ocupa o profissional em `occupancy` (`source_type = 'block'`, `overlap_ok`, sem `blocks_all`): o portal
  nunca usa essas horas, a equipa marca por cima só com «Marcar na mesma» (hint `conflict_block`), e o bloqueio pode
  ficar por cima de marcações. Todos veem o tipo; a **nota** só o próprio e o administrador (`staff.manage`), por
  `agenda_block_notes(ids)` (a coluna `note` não se lê pela tabela). Cria/muda/apaga quem tem `agenda.manage` ou o
  próprio (`agenda.manage_own`). Na agenda é um bloco cinzento (`time-block`); carregar nele abre o menu («Nova
  marcação por cima», «Mudar ou apagar bloqueio»); as marcações por cima deixam uma faixa à direita para o alcançar. Na **semana** com várias pessoas à vista mostra os bloqueios de todas («Tempo pessoal · nome», lado a lado se
  coincidirem) e o bloqueio novo vai para a pessoa à vista (ou a própria; `blockStaffFor`).
  **Nova marcação** é um botão redondo dourado no canto (`new-booking-fab`, por cima do da Caixa) para não ocupar
  uma linha da barra; no telemóvel a "Lista de espera" mostra só o ícone.
- **Feriados nacionais** (`20261218090000_national_holidays.sql`): `pt_national_holidays(ano)` dá os 13 obrigatórios
  (Páscoa por `private.easter_sunday`); com `closure_settings.auto_national_holidays` (ligado por omissão) a tarefa
  `feriados` (pg_cron, diária) fecha-os em `clinic_closures` (`holiday = true`) para o ano atual e o seguinte, **uma vez
  por ano** (`private.holiday_years`: reabrir um à mão não o volta a fechar). «Fechar já os feriados nacionais»
  (`closures_add_national_holidays`, `catalog.manage`) volta a fechar todos. Carnaval e feriado municipal: à mão.
  Localmente o seed desliga-o (os testes marcam para "hoje"); o teste e2e corre no projeto `global`.
- **Resumo ao passar o rato** (`AppointmentHoverCard`, só com rato): cliente, contactos (só com `clients.contacts`),
  serviço, hora, estado, notas e estado do lembrete por `appointment_reminders(ids)` (a fila de mensagens continua
  fechada a quem não tem `messages.manage`).
- **Migração do Zappy, parte 1** (`/definicoes/importar`, permissão `clients.import`, só o administrador): o ficheiro
  (.xlsx 1.ª folha ou .csv com `;`/`,`/tab) é lido **no navegador** (`parseXlsx`/`parseCsv`, sem bibliotecas; nunca é
  enviado nem guardado). `guessMapping` adivinha as colunas pelos nomes do Zappy (corrigíveis), `buildImport` valida
  com `parseClientForm` (campo inválido → vazio + problema; sem nome → não entra; «Aniv.» só dia/mês → fica vazio;
  datas do Excel em n.º de série). Duplicados só se mostram. `client_import_start(total)` + `clients_import(id, linhas)`
  (≤ 500, SECURITY INVOKER; salta `legacy_ref` que já exista ou repetido) → `clients.import_id`; `client_imports` só
  números. `clients.legacy_last_visit` (dia da exportação − «Última Marcação (dias)») entra na última vinda de
  `clients_overview`; ao juntar fichas fica a mais recente (trigger `clients_merged_last_visit`). **Dados reais só em
  produção**, nunca no staging.
- **Pronto para arrancar?** (2026-12-22, `20270109090000_staff_alert_kind.sql` + `20270109090100_launch.sql`,
  `/definicoes/arranque`, permissão `system.status`, só o administrador): lista do que falta para trocar o Zappy
  (`buildChecklist`, `src/lib/launch/checklist.ts`). Verifica-se sozinho: chaves na Vercel (`envFlagsFrom`, só sim/não,
  as mesmas regras dos envios) e a BD (`launch_status()`: 2.º fator, Moloni, dados do site, tarefas pg_cron, equipa
  com conta, clientes importados, erros por ver). Passos à mão (contas Pro, SMTP, DPAs, jurista, ensaios) em
  `launch_tasks` (`launch_task_set`; chaves em `MANUAL_TASKS`). **Erros da plataforma** `app_errors`: servidor por
  `src/instrumentation.ts` (`onRequestError`, sítio = ficheiro da rota, ex. `GET /(equipa)/clientes/[id]`) e navegador
  por `ErrorReporter` (layout raiz) → `/api/erros` (só a mesma origem, ≤ 4 KB, ≤ 5 por página). Guarda-se a mensagem
  **limpa** (`scrubMessage`: sem aspas/parênteses, números, emails, endereços, ids) e o código `digest` (liga aos
  registos da Vercel); repetidos juntam-se por dia (`hits`), máx. 300 tipos/dia. `app_error_log` só `service_role`;
  tipo novo no dia → notificação na app (`staff_alert`, sem detalhes, máx. 1/hora) a quem tem `system.status`;
  «Já vi todos» (`app_errors_seen`). Nenhum fornecedor novo.
- **Registo de auditoria à vista** (2026-12-23, `20270121090000_audit_view.sql`, `/definicoes/auditoria`, permissão
  `audit.view`, só o administrador): `audit_log_list(de, até, pessoa?, cliente?, tipo?, limite, início)` (≤ 366 dias,
  hints `audit_range`/`audit_kind`) lê `audit.log` com quem (equipa, a própria cliente pela área de cliente, «Conta já
  apagada» ou plataforma) e o cliente de cada linha descoberto pela tabela (`private.audit_record_client`: coluna
  `client_id` das tabelas com auditoria, consultas guardadas com o id do cliente, acrescentos e exercícios pelo pai);
  filtro por cliente com `private.audit_client_keys`. Cada consulta ao registo também fica registada (`audit.log`).
  Nomes em PT, filtros do endereço (`?de=&ate=&pessoa=&cliente=&tipo=consultas|mudancas&pagina=`) e CSV em
  `src/lib/audit/labels.ts` (tabela nova com auditoria → acrescentar o nome em `TABLE_LABELS`). Ficha do cliente:
  «Mais» → «Quem abriu ou mudou esta ficha» (`client-audit`). Só nomes de campos, nunca valores.
- **Pagamentos feitos na área de cliente** (2026-12-23, `20270122090000_portal_payment_history.sql`): `/cliente/pagamentos`
  mostra sempre «Pagamentos feitos» (o menu «Pagamentos» aparece sempre, mesmo com os pagamentos online desligados):
  `portal_payment_history(limite)` (só o próprio, sem anulados) dá o que se pagou (serviço e dia da consulta, pack,
  mensalidade com o mês, produto; **«Outro pagamento»** nos outros, para nunca mostrar notas internas), forma, valor e a
  fatura-recibo (`historyItem`/`invoiceText`, `src/lib/payments/history.ts`): do Moloni → «Descarregar fatura (PDF)»
  (`/cliente/pagamentos/fatura/[id]` → `portal_invoice_pdf(fatura)` confirma que é do próprio → link temporário do
  Moloni; sem Moloni volta com `?fatura=indisponivel`); registada à mão → número e «peça uma cópia na receção»; sem
  fatura → «ainda por emitir». Os pagamentos online em curso ficam em «Pagamentos online».
- **Fecho de caixa** (2026-12-23, `20270123090000_cash_closings.sql`, `/caixa/fecho?data=`, botão «Fecho de caixa» na Caixa):
  `cash_close(dia, fundo, contado, fica, motivo)` (`payments.manage`; hoje ou dias passados) guarda em `cash_closings` o
  dinheiro registado nesse momento (`manual_payments` em dinheiro não anulados com `paid_on` = dia), a diferença = contado −
  (fundo + registado) e os totais por forma; **diferença ≠ 0 exige motivo** (hint `cash_close_reason`); fica ≤ contado
  (`cash_close_kept`). Só de acrescentar (`private.append_only`): corrigir = fechar outra vez (vale o mais recente).
  `cash_closing_info(dia)` (também `reports.billing`): totais do dia, fundo sugerido (o que ficou no último fecho), fechos do
  dia e dos últimos 30 dias com «Mudou depois do fecho» (pagamentos em dinheiro registados/anulados depois). Contas e
  textos em `src/lib/billing/cash-closing.ts` (`sumDenominations` para contar notas e moedas no `CashClosingForm`).
- **Venda a meio** (2026-12-23, `20270211090000_sale_drafts.sql`, `payments.manage`): «Guardar para depois» no `SaleDialog`
  → `sale_draft_save(cliente, linhas, forma)` (uma aberta por cliente: guardar outra vez substitui; linhas como estavam
  escritas, `draftLines`, ≤ 20) em `sale_drafts`; nada de dinheiro muda. A Caixa mostra «Vendas a meio» (`SaleDrafts`,
  `sale_drafts_open()`), «Continuar» abre a venda já montada (`resumeDraft`, `restoreDraft` em `src/lib/billing/sale.ts`:
  o que já foi pago ou desativado fica de fora e avisa); abrir a Caixa desse cliente noutro sítio oferece «Continuar essa
  venda» ou «Descartar». Registar fecha-a (`sale_draft_close(id, 'done')`), descartar = `discarded` (nada se apaga).
  Fichas juntas: a venda guardada passa para a que fica (trigger `clients_merged_sale_drafts`).
- **Exportar os dados de um cliente** (2026-12-23, `20270214090000_client_data_export.sql`, `clients.export`: administrador
  e gerente): ficha → «Mais» → «Exportar os dados deste cliente» (`client-data-export`) → `/clientes/[id]/dados` (ficheiro
  `Rclinic-dados-cliente-<dia>.json`) → `client_data_export(cliente)`: ficha e as tabelas com `client_id` (marcações,
  pagamentos, faturas, packs, Pilates, listas de espera, consentimentos, mensagens, seguros, credenciais, pagamentos
  online, inquéritos), **sem** notas internas, códigos dos links, dados dos fornecedores nem ficha clínica (dúvida 39, respondida: notas internas não se entregam, ficha clínica à parte, responder no máximo em 1 mês — art. 12.º, n.º 3, RGPD);
  cada exportação → `audit.record_view('public','client_data_export', cliente)`. Tabela nova com `client_id` que o
  cliente deva receber → acrescentar às secções da função (numa migração nova).
- **Segurança**: Content-Security-Policy em produção (`next.config.ts`; só código do próprio site).
  O teste `110_function_exposure` fixa as funções chamáveis por anónimos e confirma que um cliente
  não consegue usar funções da equipa — função nova para anónimos ou para a equipa → atualizar o teste.
  **Rotas das tarefas automáticas** (`/api/mensagens/enviar`, `/api/faturas/processar`): só com o cabeçalho
  `x-cron-secret` = `private.app_config.cron_secret` (gerada na BD, uma por base de dados; `private.cron_headers()`
  nos `*_tick`), confirmado por `cronAuthorized` (`src/lib/cron.ts`, `cron_secret_valid` só `service_role`).
  Site: `robots.ts`/`sitemap.ts` só com as páginas do site (`INDEXABLE_PATHS`, `publicSiteUrl`).
- Permissões na app: `getMyPermissions()` (`src/lib/auth/permissions.ts`); o RLS decide
  sempre, a app só esconde botões.
- Duplicados de clientes (telemóvel/email/NIF) **só avisam**: familiares podem partilhar
  contactos. Ao editar, só se avisa sobre o que mudou.
- **Auditoria de páginas** (`e2e/pages-audit.spec.ts`): abre todas as páginas da equipa (administrador; com
  `AUDIT_ROLES=admin,reception,…` todos os níveis), a área de cliente e o site, e falha com resposta 500, erro no
  navegador, ecrã de erro, página vazia ou sem exatamente um `<main>`. Página nova → acrescentar lá.
  Páginas inexistentes/sem acesso: `src/app/not-found.tsx` (em português).
- Testes Playwright: procurar elementos por papel visível (`getByRole`) ou `data-testid`;
  o Next mantém páginas anteriores escondidas em memória e `getByLabel` pode apanhá-las.
  Os testes de entrada criam e apagam utilizadores no Supabase local (`e2e/helpers`).

## Decisões

| Data       | Decisão                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-11-25 | Stack: Next.js + Supabase (UE, Frankfurt) + Vercel (`fra1`), igual ao `rclinicapp`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 2026-11-25 | Supabase de produção em plano Pro; **staging num projeto gratuito só com dados fictícios**.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 2026-11-25 | `rclinicapp` (horas) fica num projeto Supabase **separado**; ligação futura por API. **Substituído a 2026-11-26** pela Fase 2B (picagem aqui).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 2026-11-25 | Faturação **não** é construída: integração com programa certificado AT. Candidatos: Vendus, InvoiceXpress, Moloni (decidir no fim da Fase 0).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 2026-11-25 | Faturação básica passa para a **Fase 3** (com os pagamentos). Convenções e relatórios ficam na Fase 5.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 2026-11-25 | Faturas em **A4/PDF** (sem impressora térmica).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 2026-11-25 | Mensagens: email + notificação da app (grátis) primeiro; WhatsApp Cloud API só para lembretes e vagas de última hora (Fase 4).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 2026-11-25 | Entrada da equipa: email + palavra-passe (≥12 caracteres) + 2.º fator (TOTP) — **desligado a 2026-11-26** (ver abaixo).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 2026-11-25 | Registo aberto de clientes desligado até à Fase 2 (`enable_signup: false`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 2026-11-25 | Fontes do sistema (sem Google Fonts): mais rápido e sem pedidos a terceiros.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 2026-11-25 | Identidade visual: logótipo e cores oficiais da Rclinic; só tema claro.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 2026-11-25 | Agenda: vistas **dia, semana e mês**; intervalos de **15 min, 30 min e 1 h**; mostrar/esconder profissionais.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 2026-11-25 | **Cor por profissional** (escolhida ao criar a conta e editável); a especialidade aparece como etiqueta curta (FISIO, PIL…).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 2026-11-25 | Janela da marcação completa (estado, sala, serviços, notas internas, pagamento) com acesso à ficha do cliente e à ficha clínica (só equipa que acompanha).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 2026-11-25 | Declarações geradas da marcação: **presença** (utente ou acompanhante) e **inaptidão temporária**; especialidade omitida por omissão.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 2026-11-25 | Maquetas aprovadas como base visual: https://claude.ai/artifact/A8g2oYYj3wbZ6PrsKZzZRQ                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 2026-11-25 | **Só se troca o Zappy quando a plataforma estiver 100% funcional** (todas as fases, incluindo ficha clínica e migração das fichas de tratamento). A ordem das fases mantém-se.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 2026-11-25 | Leitura do **Cartão de Cidadão** na receção é necessária (usada hoje no Zappy). Abordagem técnica e base legal a estudar (dúvida n.º 16).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 2026-11-25 | Tudo tem de funcionar em **Mac e Windows** (navegador e, se existir, o programa auxiliar do Cartão de Cidadão).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 2026-11-25 | Agenda: escolha de colaboradores num menu **"Colaboradores ▾"** (fechado por omissão), não em botões sempre visíveis.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 2026-11-26 | A **equipa** (o próprio, colegas ou receção) pode marcar o mesmo profissional **em sobreposição** (`allow_overlap`, fica na auditoria). **Nunca** pelo portal/online; ausências e salas continuam a bloquear (gabinete = 1 pessoa; só no **ginásio** podem estar juntos).                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 2026-11-26 | O **administrador vê tudo** (agenda, clientes, equipa, relatórios, auditoria). Acesso a fichas clínicas de todos: ver dúvida legal n.º 17.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 2026-11-26 | **Planos gratuitos** (Supabase e Vercel) enquanto só há dados fictícios; **Pro antes do primeiro dado real** (arranque em paralelo).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 2026-11-26 | Endereço público (Vercel, ramo `main`): https://rclinic-plataforma.vercel.app — cada ramo tem a sua pré-visualização.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 2026-11-26 | Entrada da equipa: email + palavra-passe → app de autenticação (TOTP, código QR) na 1.ª vez → código em cada sessão. Recuperação por email.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 2026-11-25 | Supabase de testes `rclinic-staging` (Irlanda eu-west-1, gratuito) ligado ao GitHub; migrações aplicadas pela ação "Base de dados — aplicar migrações" (`supabase db push --remote --yes`). Migrações já aplicadas no staging ficam congeladas.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 2026-11-25 | Supabase gratuito **não deixa mudar os modelos de email** sem SMTP próprio: emails em PT ficam para quando houver domínio + fornecedor de email (antes da Fase 2). Até lá, os links do email padrão (`?code=` / `#access_token`) têm de ser tratados pela app. Regras de entrada do staging aplicadas pela API de gestão.                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 2026-11-26 | **2.º fator desligado por agora** (decisão do Rodrigo): entrada com email + palavra-passe forte + bloqueio após 8 tentativas. Volta a ligar-se com `update private.auth_settings set require_mfa = true` (dúvida legal n.º 18).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 2026-11-26 | Supabase ficou na **Irlanda (eu-west-1)**, não em Frankfurt (continua na UE). Funções da Vercel passam para **Dublin (`dub1`)**, ao lado da base de dados. Produção: escolher a mesma região.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 2026-11-26 | Atualizações do Dependabot **juntam-se sozinhas** quando o CI passa e não há salto de versão principal (`.github/workflows/dependabot-auto.yml`). Saltos grandes (TypeScript, ESLint, @types/node, Next…) ficam para revisão.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 2026-11-26 | Zappy não dá informação sobre a conta Vendus. Faturação por omissão: **Moloni Flex** (InvoiceXpress excluído: 700+ faturas/mês). Decisão final com o contabilista antes da Fase 3.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 2026-11-26 | Faturação: **sempre fatura-recibo**, com envio por email; **todos os serviços isentos de IVA** (saúde, incluindo Pilates) mas IVA configurável por serviço; mudança de programa só em **janeiro**. Packs/mensalidades: proposta "FR no dia do pagamento" à espera do contabilista (dúvida n.º 20).                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 2026-11-26 | **IVA escolhido por artigo, como no Zappy**: cada serviço/pack/mensalidade/produto tem "isento + motivo" ou "taxa de IVA" (lista vinda do programa de faturação). Fase 3.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 2026-11-26 | Portal (Fase 2): cancelar/reagendar online até **12 h antes**; cliente escolhe profissional ou "qualquer um"; marcar online com **≥ 2 h** e **≤ 60 dias** de antecedência. Valores editáveis.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 2026-11-26 | Nova **Fase 2B — Equipa (RH)**, logo a seguir à Fase 2: picagem de ponto num aparelho da clínica com PIN (sem GPS/biometria), férias com aprovação ligadas à agenda, faltas e baixas com comprovativo (só o administrador vê), resumo mensal para o contabilista. **Substitui a picagem da `rclinicapp`** (deixa de ser preciso ligá-la por API).                                                                                                                                                                                                                                                                                                                                                                                                    |
| 2026-11-26 | Ponto: verificação de **localização no momento de picar** (só se guarda "dentro/fora") e/ou **rede da clínica**, ligáveis nas Definições; PIN por pessoa. Comprovativos de baixa: administrador + quem ele autorizar. Registo de ponto: sem apagamento automático (prazo: dúvida n.º 21).                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 2026-11-26 | Registo de ponto guardado **5 anos** (decisão do Rodrigo).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 2026-11-26 | Domínio **rclinicvagos.pt** (Dominios.pt). A plataforma fica em **agenda.rclinicvagos.pt**; o domínio principal fica livre para o site da clínica. Emails: Brevo (a criar).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 2026-11-26 | Fases 2 e 2B juntas ao site principal; registo de clientes ligado no staging (portal continua **fechado** até o abrir em Definições → Portal).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 2026-11-26 | **agenda.rclinicvagos.pt** ligado (CNAME na Dominios.pt → Vercel); `NEXT_PUBLIC_SITE_URL` e `site_url` do Supabase apontam para lá.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 2026-11-26 | **Site da clínica** em **rclinicvagos.pt**, no mesmo projeto: várias páginas (Início, Especialidades, Pilates, Equipa, Contactos), botão "Marcar online" → agenda.rclinicvagos.pt. Textos propostos por nós e aprovados pelo Rodrigo; sem fotografias por agora. Antes do Pilates. Maqueta: https://claude.ai/artifact/6rVgSMhx9t1zQ3eDJwG86S (dúvidas 24–25).                                                                                                                                                                                                                                                                                                                                                                                       |
| 2026-11-26 | **Promoções e novidades** no site (pedido do Rodrigo): título, texto, datas de início/fim, ligar/desligar; geridas em **Definições → Site** junto com os contactos, dados legais e equipa visível (o Rodrigo preenche os dados reais).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 2026-11-27 | **Site rclinicvagos.pt no ar** (A + CNAME do www na Dominios.pt → Vercel; `www` redireciona para o domínio principal).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 2026-11-27 | **Pilates (Fase 3A)**: mensalidade sempre igual (4 aulas/mês × vezes por semana), **sem packs**, **acerto anual** pago pelo cliente (dúvida n.º 26); lista de espera **2 h** (vaga de uma aula; perto da aula, todos) e **24 h** (lugar fixo); a **receção regista os pagamentos** até haver pagamentos online (Fase 3B). Aula experimental só para quem ainda não faz Pilates.                                                                                                                                                                                                                                                                                                                                                                      |
| 2026-11-28 | **Revisão** antes da fase seguinte: site em cache (rápido; atualiza ao guardar), tarefas automáticas do Pilates na BD, índices, guarda das funções da API, Content-Security-Policy, contraste na agenda. Lighthouse: 97–100 em velocidade e 100 em acessibilidade.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 2026-11-27 | **Sessões**: equipa 1 h sem uso + fechar o navegador; clientes 30 dias sem uso. **Clientes entram com código por email** (palavra-passe como alternativa). **"Área da equipa" no topo do site.**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 2026-11-27 | **Fichas de tratamento dentro da plataforma** (Fase 6), não no Google Drive como no Zappy (decisão do Rodrigo).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 2026-11-27 | Agenda como no Zappy: **Repetir** (frequência + "até") no formulário e, à parte, **copiar/cortar e colar** e **arrastar**. Lista de serviços do Zappy criada no staging.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 2026-11-28 | **Contabilista confirmou**: faturação no **Moloni Flex** a partir de janeiro; todos os serviços (incl. Pilates) **isentos pelo Artigo 9.º do CIVA**; packs/mensalidades e acerto anual com **fatura-recibo no dia do pagamento** (dúvidas 1, 20 e 26 respondidas).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 2026-11-28 | **Níveis de acesso como no Zappy** (Gerente, Receção completa / só agenda e clientes, Profissional / sem contactos / só consulta, Instrutor) e acessos por pessoa em caixas por área. Lista da equipa com **agenda própria, marcações online e ordem** editáveis na hora. "Não vê contactos" garantido na BD.                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 2026-11-28 | **Definições arrumadas por áreas** (Clínica, Preçário, Clientes online, Marketing, Faturação; o que ainda vem mostra a fase) e **Relatórios só para o administrador**: dia/semana/mês/ano/intervalo, por especialidade, por profissional e total, Pilates, pagamentos registados e clientes novos; exportação para Excel.                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 2026-11-28 | **Descontos** (percentagem/valor, com datas = promoção, só numa especialidade se preciso; desconto habitual na ficha; aplicar/mudar na marcação) e **simulador da área de cliente** (horas verdadeiras, nada fica marcado). Portal continua ao preço normal.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 2026-11-29 | **Ficha clínica antes das Fases 3B–5** (pedido do Rodrigo). 6A: alertas, acompanhamentos com alta, anamnese/avaliação com **modelos propostos e editáveis**, registos de sessão ligados à marcação, **EVA** e **mapa do corpo**. Acompanha quem tem/teve marcação + quem está no acompanhamento; outros só com motivo registado; Psicologia reservada. Rascunho da AIPD em `docs/AIPD.md`. **Sem dados clínicos reais** antes do 2.º fator, DPAs e teste de restauro.                                                                                                                                                                                                                                                                                |
| 2026-11-29 | **Ficha clínica 6B**: anexos, consentimento informado assinado no tablet (textos com versão, a validar — dúvida 10), questionário antes da consulta no portal (revisto pelo profissional), relatórios e declarações de inaptidão (guardados tal como emitidos), declaração de presença sem especialidade por omissão (dúvida 27).                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 2026-11-29 | **Ficha clínica 6C**: gráfico de evolução (EVA e medidas em número das reavaliações), planos de exercícios com biblioteca, visíveis no portal do utente enquanto ativos. Assistente de IA fica para depois da dúvida n.º 9.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 2026-12-01 | **Novo visual "premium"** (escolhas do Rodrigo nas maquetas): **agenda abre na semana**, barra discreta, marcações em cartão com a cor do profissional, linha dourada da hora atual; **entradas** da equipa e dos clientes em ecrã dividido; **Caixa** em livro de caixa (totais, separadores, faturar vários, **Desfazer** e **Corrigir**: desfazer fatura, trocar NIF/consumidor final, anular recebimento); **ficha clínica** com problemas em separadores, plano atual com a dor, registos numa linha que abrem ao carregar, anexos/documentos/exercícios à direita.                                                                                                                                                                             |
| 2026-11-30 | **Fase 3B (parte 1) — recebimentos na receção**: packs com **prazo por pack** (prolongar com motivo), consulta feita sem pagamento **fica em dívida**, pagamentos **só na clínica** por agora. Cada recebimento fica **Por faturar** até se registar a fatura-recibo (com NIF ou consumidor final), com totais na Caixa; **sem** opção "sem fatura" (dúvida 28).                                                                                                                                                                                                                                                                                                                                                                                     |
| 2026-11-29 | **Utente que volta com outro problema**: novo acompanhamento (avaliação inicial) ou reabrir o mesmo (reavaliação), a plataforma pergunta; fim do acompanhamento com motivo (**alta**, **deixou de vir por vontade própria**, **por faltas**), sem prazos; antecedentes/medicação trazidos para confirmar; **linha do tempo** desde a 1.ª vez.                                                                                                                                                                                                                                                                                                                                                                                                        |
| 2026-11-29 | **Avaliação inicial estruturada** (pedido do Rodrigo): anamnese + exame + diagnóstico (só texto) + objetivos + plano de intervenção + prognóstico; reavaliação começa com o atual; 1.º registo abre em avaliação inicial, os seguintes em sessão; **sem** mudança automática para reavaliação.                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 2026-12-02 | **Fase 4 — mensagens (parte 1)**: lembretes por **SMS + email na véspera, até às 12:00** (hora editável em Definições → Mensagens), avisos de vaga do Pilates, consentimentos por finalidade (ficha e área de cliente). Fornecedor de SMS **a decidir depois** (~2,5–4,5 cênt./SMS + IVA); até lá **modo de teste**. SMS sem acentos para caber num só.                                                                                                                                                                                                                                                                                                                                                                                              |
| 2026-12-02 | **Lembretes por especialidade e por profissional** (pedido do Rodrigo): em Definições → Mensagens tira-se o visto às especialidades ou aos profissionais cujos utentes não recebem lembretes (todos ligados por omissão; também nas aulas de Pilates, pelo instrutor). Os avisos de vaga do Pilates não mudam.                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 2026-12-02 | **Fase 4 — mensagens (parte 2)**: **avisos por email** quando se marca, altera ou desmarca (na agenda com o visto "Avisar o cliente", ligado por omissão; repetição = um só email; portal sempre); **notificações na app** para clientes (lembretes, avisos, vagas) e equipa (marcações online, sem nome nem serviço); **campanhas** só para quem autorizou, com grupos simples e "deixar de receber" (dúvida 30).                                                                                                                                                                                                                                                                                                                                   |
| 2026-12-02 | **Colaborador novo pronto a marcar** (bug do Rodrigo: aparecia na agenda sem se poder escolher): a especialidade dá logo os serviços dela, é obrigatória para quem tem agenda, e a plataforma avisa o que falta (especialidade, serviços, horário). Auditoria de todas as páginas com todos os níveis de acesso.                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 2026-12-04 | **Agenda**: linha da hora em todos os dias; **resumo ao passar o rato** (cliente, serviço, hora, estado, notas, lembrete, contactos com permissão); **lista de espera das consultas** com 4 urgências e prazos (2/7/21 dias/sem prazo, editáveis), preferências (serviço/especialidade, profissional, "lembrar-me em"); a agenda **sugere quem chamar** quando há uma vaga, sem avisos automáticos aos clientes; marcar tira da lista.                                                                                                                                                                                                                                                                                                               |
| 2026-12-04 | **Pilates**: agenda própria no menu Pilates (semana; dia por instrutor ou sala; ocupação "6/8"), agenda geral só com um bloco cinzento "Pilates" para quem também dá consultas; **preçário do Pilates** com preços de exemplo (1× 40 €, 2× 60 €, 3× 75 €, avulsa 15 €, experimental 10 €, acerto calculado); pagamentos ligados ao artigo e ao mês (Caixa: por faturar); **mensalidade criada a partir do lugar fixo**, mudanças propostas e confirmadas pela receção (dia 1 do mês seguinte), preço especial com motivo, termina no fim do mês ao sair.                                                                                                                                                                                             |
| 2026-12-05 | **Pilates — mensalidades por vários meses** ("avança"): grelha de 6 meses (pago / em dívida / por pagar), **pagar vários meses de uma vez** (um recebimento por mês na Caixa, podem ir na mesma fatura-recibo), dívida do Pilates na ficha do cliente e na Caixa (a partir do **dia 8** do mês, editável), e a **mensalidade na área de cliente** (o que tem, mudança marcada, meses pagos/por pagar; paga-se na receção).                                                                                                                                                                                                                                                                                                                           |
| 2026-12-06 | **Faturação no Moloni** (pedido do Rodrigo, "as duas": primeiro Moloni, depois pagamentos online): fatura-recibo emitida a partir da Caixa ("Emitir no Moloni", vários pagamentos numa só) ou **sozinha ao registar o pagamento** (opcional), com o NIF da ficha ou consumidor final (só abaixo de 1000 €, por precaução — dúvida 31), isenta M07 (Art. 9.º), PDF enviado por email; corrigir = nota de crédito no Moloni. **Modo de teste** até o Rodrigo criar a conta e pôr as chaves na Vercel.                                                                                                                                                                                                                                                  |
| 2026-12-07 | **"Caixa" na agenda, como no Zappy** (pedido do Rodrigo): na janela da marcação e num botão redondo na agenda abre-se uma venda com a consulta já lá, onde se juntam outros serviços, packs ou outra coisa; escolhe-se Dinheiro / MB WAY / Multibanco / Transferência ou "Fica em dívida", com NIF ou consumidor final, e com o Moloni ligado sai logo a fatura-recibo (PDF para imprimir). Rascunhos e produtos com stock ficam para depois.                                                                                                                                                                                                                                                                                                        |
| 2026-12-11 | **Caixa da agenda: escolher a fatura na própria janela** (pedido do Rodrigo): «Emitir fatura-recibo agora» (sai logo, sem ir à Caixa) ou «Só registar o pagamento (faturar mais tarde)», quando o cliente prefere a fatura depois. A emissão verdadeira precisa da conta Moloni; até lá, modo de teste.                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 2026-12-16 | **Feriados nacionais fechados sozinhos** (pedido do Rodrigo): os 13 obrigatórios, este ano e o próximo, com interruptor em Definições → Encerramentos; um feriado reaberto não volta a fechar; Carnaval e feriado municipal à mão.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 2026-12-16 | **Vários serviços seguidos e «Guardar e criar nova»** (falha do Zappy n.º 5): na mesma marcação juntam-se mais serviços, cada um logo a seguir ao anterior e com o profissional escolhido; «Guardar e criar nova» deixa a janela aberta para a marcação seguinte, a começar quando a anterior acaba.                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 2026-12-16 | **Entrada dos clientes** (o código não chegava): o envio precisa do SMTP da Brevo no Supabase (guia `docs/GUIA-EMAIL-E-GOOGLE.md`); a app passa a explicar quando o email não sai. **«Continuar com Google»** (e Apple, que exige conta Apple Developer paga) preparado, ligado por variável quando o Rodrigo configurar.                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 2026-12-16 | **Emails da equipa no Google Workspace** (Business Starter, `@rclinicvagos.pt`, começando do zero): caixas por pessoa e endereços partilhados por grupos; convive com a Brevo (um só SPF/DMARC). Guia: `docs/GUIA-EMAIL-EQUIPA.md`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 2026-12-16 | **Definições em lista compacta** (o Rodrigo achava os cartões confusos): uma página com linhas curtas agrupadas por assunto (o Pilates junto, os preços juntos) e uma caixa para procurar.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 2026-12-16 | **Menu no espaço vazio da agenda** (pedido do Rodrigo: copiava e não encontrava onde colar): carregar numa hora livre mostra «Colar aqui», «Nova marcação», «Pôr na lista de espera» e «Bloquear tempo» (reunião, tempo pessoal, almoço, formação, outro; repetir; nota só para o próprio e o administrador; o portal não usa essas horas e a equipa marca por cima depois de confirmar).                                                                                                                                                                                                                                                                                                                                                            |
| 2026-12-16 | **Falhas do Zappy, por partes** (escolha do Rodrigo antes dos pagamentos online): 1) menu rápido ao carregar numa marcação; 2) ficha do cliente mais completa; 3) lista de clientes e juntar duplicados; 4) feriados nacionais; 5) vários serviços seguidos e «Guardar e criar nova».                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 2026-12-17 | **Seguros sem convenção** (pedido do Rodrigo, partes 1 e 2): lista de seguros e subsistemas nas Definições, seguro e n.º de beneficiário na ficha do cliente, aviso na agenda e na Caixa, código por serviço, entidade no pedido de sessões e **declaração para reembolso** (sessões, código, valor pago e fatura-recibo; sem diagnóstico). Convenção direta só quando houver acordo.                                                                                                                                                                                                                                                                                                                                                                |
| 2026-12-17 | **Fatura com os códigos da credencial** (pedido do Rodrigo, com uma fatura de exemplo): credenciais na ficha (n.º, data, sessões, códigos) e, na Caixa, fatura-recibo com uma linha por código e o preço da sessão dividido em partes iguais pelos códigos; emite-se caso a caso (no fim das sessões, no início ou só as feitas).                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 2026-12-18 | **Check-up geral** (pedido do Rodrigo): todos os testes revistos; tarefas automáticas passam a exigir uma chave gerada na base de dados, mapa do site para o Google, Next 16.5, ferramentas de programação sem falhas conhecidas, índices para quando houver anos de dados.                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 2026-12-17 | **Migração do Zappy, parte 1 — clientes** (pedido do Rodrigo): Definições → Importar do Zappy lê o ficheiro exportado (Excel ou CSV) no próprio computador, mostra o que vai entrar e os problemas, e cria as fichas; repetir não cria fichas a dobrar; repetidos juntam-se depois com «Juntar fichas». Marcações, packs e fichas de tratamento a seguir.                                                                                                                                                                                                                                                                                                                                                                                            |
| 2026-12-12 | **Declarações a partir da marcação** (pedido do Rodrigo): botões "Declaração de presença" e "Declaração de inaptidão" na janela da marcação; a inaptidão abre já preenchida, com duração rápida (1 ou 2 semanas, 1 ou 3 meses) e texto automático. Linha de cada hora mais grossa na agenda. **Pedido de sessões de fisioterapia** com os códigos 2380, 2340, 2345, 2338 e 2343 (sempre os mesmos), n.º de sessões e motivo; **logótipo em todas as declarações**.                                                                                                                                                                                                                                                                                   |
| 2026-12-11 | **Fatura da Caixa mais simples** (pedido do Rodrigo): leva sempre o NIF da ficha (sem NIF, consumidor final) e escolhe-se só **imprimir** (o PDF abre logo) ou **enviar por email** (segue sozinha para o email da ficha).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 2026-12-18 | **Melhorias das maquetas** (pedido do Rodrigo, «Faz todas»): barra fina com ☰ no telemóvel, procurar cliente no topo de todas as páginas, ficha do cliente com estado/idade/telemóvel ao lado do nome, «Nova marcação» (abre a agenda com o cliente escolhido, `/agenda?cliente=`), «Mais ▾» e só os campos preenchidos; janela da marcação sem o estado repetido nem campos vazios; «+N» quando as marcações não cabem.                                                                                                                                                                                                                                                                                                                            |
| 2026-12-19 | **Logótipo da área da equipa volta ao site** e **menu ☰ no site no telemóvel** (pedido do Rodrigo): no telemóvel o site mostra o logótipo, «Marcar online» e o ☰, que abre as páginas, «Marcar online» e «Área da equipa»; no computador fica igual.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 2026-12-19 | **Pagamentos online — as 7 opções** (escolha do Rodrigo, «quero todas, com opção de depois selecionar»): mensalidade do Pilates, packs, consultas em dívida, pedido por email da receção (parte A, feita em modo de teste), pagar antes da consulta e aula avulsa/experimental (parte B), pagar ao marcar online (parte C). Cada uma com interruptor, todas desligadas por omissão. MB WAY e referência Multibanco; empresa a escolher (ifthenpay, Eupago ou easypay).                                                                                                                                                                                                                                                                               |
| 2026-12-19 | **Pagamentos online, parte B** (pedido do Rodrigo): o cliente pode **pagar antes da consulta** (opcional, botão «Pagar já» nas próximas marcações) e pagar as **aulas avulsas e experimentais** do Pilates («Aulas por pagar» → «Pagar agora»), cada opção com interruptor; se desmarcar depois de pagar, a Caixa mostra o pagamento «para rever» e a receção decide (fica a favor ou devolve).                                                                                                                                                                                                                                                                                                                                                      |
| 2026-12-19 | **Pagar ao marcar online** (parte C, escolha do Rodrigo): a hora fica guardada **15 minutos** (editável) e só se paga por **MB WAY** (a referência Multibanco demora dias); sem pagamento a tempo a marcação é desmarcada sozinha e o cliente recebe o aviso. Serviços que pedem confirmação e serviços grátis não mudam; interruptor desligado por omissão.                                                                                                                                                                                                                                                                                                                                                                                         |
| 2026-12-19 | **Declarações a partir da marcação para todos os que precisam** (bug do Rodrigo: só a presença funcionava fora da própria agenda): inaptidão e pedido de sessões emitidos pelo **administrador e a receção sempre**, por quem acompanha, e por outros profissionais **com motivo**; tudo registado; **assina quem emite** e todas as declarações levam o **carimbo da empresa** (dúvida 32: o jurista confirmou que não há problema).                                                                                                                                                                                                                                                                                                                |
| 2026-12-19 | **Confirmar ou desmarcar pelo lembrete** (1.ª das 8 melhorias aprovadas): o SMS/email da véspera traz um link; o cliente confirma (etiqueta «OK» na agenda) ou desmarca. «Não posso ir» desmarca sempre; a menos de 12 h fica como «cancelada tarde». A página do link só mostra o dia e a hora.                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 2026-12-19 | **Controlo de faltas** (2.ª das 8 melhorias): a marcação e a ficha avisam quantas vezes o cliente faltou ou desmarcou tarde nos últimos 6 meses; em Definições → Portal pode ligar-se o bloqueio das marcações online a partir de N faltas (desligado por omissão; a receção marca sempre).                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 2026-12-21 | **EBITDA e indicadores nos relatórios** (pedido do Rodrigo): despesas registadas à mão (as fixas repetem-se sozinhas) **e** importadas do Excel do contabilista, que substitui o que havia nesse mês; separador Financeiro com receita, despesas, EBITDA, margem, gráfico de 12 meses, contas simplificadas e indicadores (valor médio por consulta, valor por hora, ponto de equilíbrio, peso do pessoal, packs por gastar). Só o administrador. Margem por especialidade fica para uma 2.ª parte (precisa do custo de cada profissional).                                                                                                                                                                                                          |
| 2026-12-21 | **Ecrã «Hoje» para a receção** (4.ª das 8 melhorias): uma página com quem vem hoje (ou amanhã), quem já confirmou, quem deve, questionários por preencher, packs a acabar, faltas e quem faz anos, com os totais no topo.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 2026-12-21 | **Toque de vidro, tipo «Liquid Glass»** (pedido do Rodrigo; um redesenho completo foi recusado: «o design geral já está bem pensado»): barras do topo de vidro presas em cima, menus e resumos foscos, fundo das janelas desfocado, botão escolhido em pastilha com brilho, botões azuis/dourados e redondos com reflexo. Cores, tamanhos e sítios iguais.                                                                                                                                                                                                                                                                                                                                                                                           |
| 2026-12-21 | **Inquérito de satisfação** (5.ª das 8 melhorias; regra do Rodrigo): um email com 9 perguntas curtas (recomendaria de 0 a 10, o profissional, o tratamento, pontualidade, receção, instalações, voltaria, comentário), **editáveis** em Definições → Inquérito de satisfação, no dia a seguir à **1.ª consulta** e quando o cliente está **mais de 3 semanas sem vir e sem nada marcado**; só a quem autorizou inquéritos, nunca depois de Psicologia; desligado até o Rodrigo o ligar em Definições → Mensagens; resultados em Relatórios, sem nomes; **por profissional só o administrador, que vê sempre a que profissional diz respeito cada resposta e comentário**; «sente-se melhor?» trocado por «correspondeu às expectativas» (dúvida 33). |
| 2026-12-21 | **Relatório de ocupação** (6.ª das 8 melhorias): em Relatórios → Ocupação, que parte do horário de cada profissional ficou marcada, as horas livres, uma grelha dia × hora (mais escuro = mais cheio), onde há mais vagas, a evolução por semana e a taxa de faltas; pode ver-se um profissional de cada vez e exportar para Excel. Só o administrador.                                                                                                                                                                                                                                                                                                                                                                                              |
| 2026-12-21 | **Chamar de volta quem deixou de vir** (7.ª das 8 melhorias): email automático «Há algum tempo que não nos visita» ao fim de 6 meses sem vir e sem nada marcado (editável em Definições → Mensagens), só a quem autorizou promoções por email, no máximo uma vez por ano; nunca escolhido pela ficha clínica (nem pela alta) e nunca para quem foi a Psicologia; desligado por omissão; mostra quantos voltaram a marcar.                                                                                                                                                                                                                                                                                                                            |
| 2026-12-21 | **Agenda pessoal no calendário do telemóvel** (8.ª das 8 melhorias): em «A minha conta» cada pessoa liga um link para o Google Calendar ou o calendário do iPhone, que mostra as suas horas marcadas só como «Ocupado» (sem nomes, serviços nem notas); pode criar um link novo (o antigo deixa de funcionar) ou desligar.                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 2026-12-19 | **Aviso de pack a acabar** (3.ª das 8 melhorias): quando restam 2 sessões ou menos por marcar, ou o prazo acaba em 15 dias, a marcação, a ficha (com «Vender outro pack») e a área de cliente avisam.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 2026-12-21 | **Despesas: IVA e salários** (respostas do Rodrigo à dúvida 34): as despesas registam-se com o **IVA pago** (os serviços são isentos, o IVA é custo); os salários com o **custo total para a empresa**; o contabilista envia **todos os meses um Excel** com os gastos para importar.                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 2026-11-28 | **Fora do horário**: todos os que marcam (incluindo profissionais, só na própria agenda) podem marcar fora do horário do colaborador **depois de confirmar o aviso**; o formulário avisa logo. Online nunca. **Especialidades** criadas/editadas em Definições → Serviços (com texto para o site).                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 2026-12-21 | **«Caixa» no menu rápido da marcação** (pedido do Rodrigo): carregar numa marcação mostra «Caixa», que abre logo a venda com a consulta para pagar e faturar, sem abrir a janela toda. Só para quem regista pagamentos.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 2026-12-22 | **Confirmar ou desmarcar a aula de Pilates pelo lembrete** (pedido do Rodrigo): o lembrete da aula traz o mesmo link das consultas; «Confirmo» aparece como «Confirmou» na aula; «Não posso ir» segue as regras de sempre do Pilates (com 24 h ou mais fica com reposição, com menos perde a aula) e o lugar passa para a lista de espera.                                                                                                                                                                                                                                                                                                                                                                                                           |
| 2026-12-21 | **Margens por especialidade e por profissional** (opção C do Rodrigo): o administrador regista o custo de cada profissional (por mês, com encargos, ou por sessão para prestadores; mudar a partir de um mês guarda o histórico) e vê, em Relatórios → Margens, a receita, o custo e a margem de cada especialidade e de cada pessoa, e quanto sobra depois das outras despesas.                                                                                                                                                                                                                                                                                                                                                                     |
| 2026-12-22 | **Preparar o arranque** (recomendação aceite pelo Rodrigo, «Podes avançar»): página «Pronto para arrancar?» em Definições → Dados com tudo o que falta para trocar o Zappy (o que se verifica sozinho e o que se marca à mão: contas Pro, emails, DPAs, perguntas ao jurista, ensaios) e **registo dos erros da plataforma** com notificação ao administrador, sem fornecedor novo e sem dados de clientes.                                                                                                                                                                                                                                                                                                                                          |
| 2026-12-22 | **Produtos com stock na Caixa** (2.º da lista «E além disso?»): Definições → Produtos e stock (preço, IVA escolhido em cada produto, stock mínimo, entradas e acertos com motivo) e «+ Produto» com quantidade na Caixa; **sem stock vende-se na mesma**, com aviso e «Conferir stock» (escolha do Rodrigo; pode ligar-se «Não vender sem stock»). Produtos com IVA só faturados no Moloni à mão até o contabilista responder (dúvida 35).                                                                                                                                                                                                                                                                                                           |
| 2026-12-22 | **Semana com uma coluna por profissional** (3.º da lista «E além disso?», maqueta aprovada): botão «Juntos / Por profissional» na semana; no telemóvel um dia de cada vez. O intervalo de 5 minutos ficou de fora (decisão do Rodrigo: «não vale a pena»).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 2026-12-22 | **Declarações por email e horas da presença** (pedido do Rodrigo): «Enviar por email» manda a declaração em **PDF anexado** (escolha do Rodrigo) para o email da ficha; o email não diz que documento é e cada envio fica registado (dúvida 36). Na declaração de presença mudam-se as horas («Das … às …»), sempre no dia da marcação.                                                                                                                                                                                                                                                                                                                                                                                                              |
| 2026-12-22 | **Férias marcadas no calendário** (pedido do Rodrigo): em «O meu ponto e férias» escolhe-se o primeiro e o último dia a tocar num calendário (dois meses no computador, um no telemóvel, com os pedidos que já existem); as datas escritas continuam por baixo, ligadas ao calendário (`LeaveRangePicker`, `pickDay` em `src/lib/hr/year.ts`).                                                                                                                                                                                                                                                                                                                                                                                                       |
| 2026-12-22 | **Criar turma ou aula a partir da agenda do Pilates** (pedido do Rodrigo, opção escolhida no cartão): carregar numa hora livre mostra «Criar turma aqui» (repete todas as semanas, já com dia, hora e instrutor/estúdio) e «Aula só neste dia» (aula extra, sem lugares fixos). Só para quem gere o Pilates.                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 2026-12-22 | **«Abrir marcação» na ficha do cliente e na ficha clínica** (pedido do Rodrigo, com a imagem da janela da marcação): um botão leva logo à janela da marcação de hoje (ou da próxima); sem marcação fica «Nova marcação». As marcações da lista da ficha também abrem ao carregar.                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 2026-12-22 | **Avaliações do Google no site** (pedido do Rodrigo, maqueta aprovada): secção «O que dizem de nós» com a nota média, as avaliações tal como o Google as dá (também as menos positivas), «Ver todas no Google» e «Deixar uma avaliação»; ligada em Definições → Site, **desligada até o jurista responder** (dúvida 37) e até haver a chave do Google.                                                                                                                                                                                                                                                                                                                                                                                               |
| 2026-12-22 | **Avaliação inicial da Fisioterapia com a estrutura do Rodrigo**: sem «texto livre» (o modelo já vem escolhido); modelo «Avaliação inicial — Fisioterapia» com queixas atuais/motivo, início da dor, alterações presentes, antecedentes e **alterações viscerais em destaque** (órgãos a escolher, vários); depois diagnóstico, objetivos, plano, prognóstico e EVA. O resto (mecanismo, agrava/alivia, medicação, exames, sinais de alerta, profissão, exame físico) num **separador «Mais detalhes»** ao lado (modelo de exame «Mais detalhes — Fisioterapia»). A anamnese e o exame antigos ficam desativados (não se apagam). Perguntas «em destaque» (`highlight`) nos modelos.                                                                 |
| 2026-12-22 | **Revisão geral (13 melhorias, «Fazer todas»)**, em 3 pedidos. Pedido 1: horas fora do horário a cinzento na agenda, agenda do telemóvel abre no dia com a barra em duas linhas, sombra do menu ☰ corrigida. Pedido 2: «Próxima vaga» na nova marcação, botões no «Hoje», «Nova venda» na Caixa, estado primeiro na janela da marcação no telemóvel. Pedido 3: seletores iguais, ficha com «Mais ▾», telemóveis com espaços, «você» para os clientes, relatórios comparam com o período anterior, horas sempre em 24 h.                                                                                                                                                                                                                             |
| 2026-12-22 | **Comissões por profissional** (pedido do Rodrigo): em Relatórios → Margens, «Custo de cada profissional» tem um 3.º tipo, **Comissão (% das consultas)**; conta sobre **todas as consultas feitas, mesmo as que ainda estão por pagar** (escolha do Rodrigo), sem as aulas de Pilates; secção «Comissões» com o total de cada pessoa e do mês, também no Excel.                                                                                                                                                                                                                                                                                                                                                                                     |
| 2026-12-22 | **Lembrete para contactar quem faltou** (pedido do Rodrigo, opção escolhida no cartão): lista «Contactar» no ecrã «Hoje» e na janela da marcação com quem faltou ou desmarcou tarde; a receção carrega em «Liguei», «Mandei mensagem» ou «Remarcou» (sai da lista) ou «Não atendeu» (fica); sai sozinho ao fim de 7 dias; nada automático para o cliente.                                                                                                                                                                                                                                                                                                                                                                                            |
| 2026-12-22 | **Marcações em stand-by** (pedido do Rodrigo): a receção guarda a hora de um cliente que ainda não confirmou; aparece às riscas com «Stand-by», **nada é enviado ao cliente** (nem aviso nem lembrete) e a receção carrega em «Confirmar» quando ele disser que vem (escolha do Rodrigo). Sem resposta, a hora fica guardada até a receção decidir.                                                                                                                                                                                                                                                                                                                                                                                                  |
| 2026-12-22 | **Aviso ao cliente da mensalidade do Pilates por pagar** (pedido do Rodrigo, «Sim»): email automático N dias depois do dia limite (5 por omissão, editável em Definições → Mensagens), um por mês em atraso, só com o mês e o valor e o link para pagar online se estiver ligado; **desligado até o Rodrigo o ligar**; dúvida 38.                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 2026-12-23 | **Registo de auditoria à vista** (1.ª das novas melhorias, «Faz todas menos a 5»): em Definições → Dados o administrador vê quem abriu ou mudou fichas, marcações, pagamentos e definições, e quando (só o nome dos campos, nunca o que lá está), filtra por pessoa, cliente, datas e tipo e exporta para Excel; na ficha do cliente, «Mais» → «Quem abriu ou mudou esta ficha».                                                                                                                                                                                                                                                                                                                                                                     |
| 2026-12-23 | **Pagamentos feitos na área de cliente** (2.ª das novas melhorias): o cliente vê o que pagou (na clínica e online), quando, como e quanto, e descarrega as faturas-recibo emitidas no Moloni; as registadas à mão mostram o número («peça uma cópia na receção»). Notas internas nunca aparecem.                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 2026-12-23 | **Fecho de caixa do dia** (3.ª das novas melhorias): na Caixa, «Fecho de caixa» mostra o recebido no dia por forma de pagamento; a receção escreve o fundo, conta o dinheiro (pode contar nota a nota) e vê se está certo, se sobra ou falta; uma diferença pede sempre o motivo. Corrigir = fechar outra vez (o anterior fica guardado); avisa quando os pagamentos mudam depois do fecho.                                                                                                                                                                                                                                                                                                                                                          |
| 2026-12-23 | **Venda a meio na Caixa** (4.ª das novas melhorias): «Guardar para depois» na venda deixa-a guardada (noutro computador também); a Caixa mostra «Vendas a meio» com quem guardou e quando, e «Continuar» volta a abri-la com as mesmas linhas. Uma por cliente; descartar não apaga.                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 2026-12-23 | **Melhorar o site** (pedido do Rodrigo, «sim quero» às 7 ideias + uma secção sobre o que nos distingue), em 3 pedidos. 1.º: uma página por especialidade com «Em que podemos ajudar» e «Como trabalhamos», «O que nos distingue» na página inicial (editáveis nas Definições; textos propostos à espera das notas do Rodrigo), «Marcar» já com a especialidade e aparecer melhor no Google e no WhatsApp. 2.º: fotografias. 3.º: perguntas frequentes, turmas de Pilates com lugares, seguros.                                                                                                                                                                                                                                                       |
| 2026-12-23 | **Fotografias no site** (2.º pedido do site): em Definições → Site carregam-se fotografias do espaço (página inicial ou página de uma especialidade; a primeira fica no topo do site) e da equipa (cartões com a fotografia, só depois de confirmar que a pessoa autorizou — dúvida 40); ficam reduzidas e sem os dados da câmara; esconder sem apagar; nunca clientes.                                                                                                                                                                                                                                                                                                                                                                              |
| 2026-12-23 | **Exportar os dados de um cliente** (5.ª das novas melhorias): na ficha, «Mais» → «Exportar os dados deste cliente» dá um ficheiro com tudo o que a plataforma guarda dele, para entregar quando o pedir (direito de acesso). Só administrador e gerente; fica registado; sem notas internas nem ficha clínica até o jurista responder (dúvida 39).                                                                                                                                                                                                                                                                                                                                                                                                  |
| 2026-12-23 | **Perguntas frequentes, horário do Pilates e seguros no site** (3.º pedido do site): perguntas editáveis em Definições → Site (página inicial ou de uma especialidade, 4 propostas factuais); em `/pilates` o horário das turmas com os lugares livres para lugar fixo (sem nomes de alunos); seguros e subsistemas escolhidos em Definições → Seguros («Mostrar no site»), com a explicação do reembolso (não há acordos diretos).                                                                                                                                                                                                                                                                                                                  |
| 2026-12-23 | **Aviso de encerramento no site** (1.ª das novas ideias do site): faixa no topo de todas as páginas com os dias em que a clínica está fechada nas próximas 3 semanas (feriados, férias), tirada dos encerramentos da agenda; nunca mostra o motivo escrito pela equipa.                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 2026-12-23 | **Profissionais dentro de cada especialidade** (2.ª das novas ideias do site; o Rodrigo quis «por área», não uma página por pessoa): na página de cada especialidade, cada profissional com fotografia, função, uma apresentação curta (só factos) e «Marcar com …», que abre a marcação online já com essa pessoa.                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 2026-12-23 | **Próxima vaga online no site** (3.ª das novas ideias do site): a página de cada especialidade mostra a primeira hora livre que um cliente novo pode marcar online, sempre atualizada, com «Ver horas livres»; com o portal fechado ou sem vagas não aparece.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 2026-12-23 | **«Ligamos-lhe» no site** (4.ª das novas ideias do site): quem não quer marcar online deixa nome, telemóvel e a melhor altura; o pedido aparece à receção no ecrã «Hoje» com «Liguei», «Marcou», «Não atendeu» e «Descartar». Sem texto livre; nome e telemóvel apagam-se 30 dias depois (dúvida 41).                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 2026-12-23 | **«Conselhos e novidades» no site** (7.ª das novas ideias do site): a equipa escreve artigos curtos em Definições → Site (com dia de publicação e especialidade); aparecem em /conselhos, na página inicial e na página da especialidade, sempre com o aviso «não substitui uma consulta». Só informação geral e factual; não vêm artigos escritos por nós.                                                                                                                                                                                                                                                                                                                                                                                          |
| 2026-12-23 | **Visitas ao site** (6.ª das novas ideias do site; escolha do Rodrigo: «Contador nosso, sem fornecedor»): em Relatórios → Site, páginas vistas e cliques em «Marcar» e no telefone, por dia, página, origem e aparelho; sem cookies e sem guardar IP (dúvida 42).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 2026-12-30 | **Antes dos dados reais** (opinião de um amigo programador, «faz isso tudo»): repositório do GitHub passa a **privado** (o Vercel gratuito aceita repositórios privados de conta pessoal; os minutos do GitHub Actions passam a contar, 2 000/mês grátis); no `main`, se o conteúdo for igual a um ramo que já passou, os testes no navegador e da base de dados não se repetem; 2FA e códigos de recuperação nas três contas, segundo dono na Supabase; ensaio de restauro com `supabase/restore-check.sql` logo ao criar a produção.                                                                                                                                                                                                               |

## Pendentes (precisam do Rodrigo)

- Emails da equipa: criar o **Google Workspace** seguindo `docs/GUIA-EMAIL-EQUIPA.md` (DNS na Dominios.pt,
  verificação em 2 passos imposta, aceitar o DPA na consola).

- Mensagens: escolher o **fornecedor de SMS** e criar a conta **Brevo**; pôr as chaves na Vercel (nunca no chat).
- Emails em PT (**sem isto os clientes não recebem o código nem a confirmação**): criar conta **Brevo**, juntar os
  registos do domínio na Dominios.pt e pôr o SMTP no Supabase (o Rodrigo, no painel; a chave nunca passa pelo chat).
  Passo a passo: `docs/GUIA-EMAIL-E-GOOGLE.md`.
- Google (e, se quiser, Apple): criar as credenciais, ligá-las no Supabase e pôr `CLIENT_OAUTH_PROVIDERS` na Vercel.
- Faturação (Fase 3B): **Moloni Flex** decidido e a ligação está feita (modo de teste). Falta: criar a conta Moloni
  (o Rodrigo), pôr `MOLONI_CLIENT_ID/SECRET/USERNAME/PASSWORD` na Vercel (nunca no chat), criar os artigos
  CONSULTA/PACK/PILATES/OUTRO e o cliente "Consumidor final" (999999990) no Moloni, escolher série e formas de
  pagamento em Definições → Faturação, acompanhar a 1.ª emissão verdadeira; dúvidas n.º 19 e 31 com o contabilista.
- Pagamentos online: pedir propostas à **ifthenpay, Eupago e easypay** (MB WAY + Multibanco), escolher e abrir conta;
  depois ligar a empresa (`PAYMENTS_PROVIDER` e chaves na Vercel, nunca no chat) e o Moloni com o id da forma
  «Referência Multibanco».
- Migração do Zappy: ver se o Zappy exporta também as **marcações**, os **packs/saldos** e as **fichas de tratamento**
  (e mandar só os **cabeçalhos**, sem dados de clientes). A importação real faz-se só em produção (Pro).
- Avaliações do Google: mandar o link da Rclinic no Google Maps, criar a chave da Places API (New) na Google Cloud
  (restrita a essa API, com limite diário) e pô-la na Vercel (`GOOGLE_PLACES_API_KEY`); ligar só depois do jurista (dúvida 37).
- Contas Supabase e Vercel (guia: `docs/GUIA-CONTAS.md`) — planos gratuitos por agora. Ao passar a **Pro**:
  ligar a proteção contra palavras-passe divulgadas (Auth → "leaked password protection"), confirmar as cópias de segurança diárias
  e copiar os modelos de email (`supabase/templates/`) para Authentication → Email Templates.
