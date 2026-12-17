# Guia — emails da equipa com o Google Workspace (`@rclinicvagos.pt`)

Caixas de correio da equipa (ler e responder a emails). Não confundir com a **Brevo**, que só serve para a
plataforma enviar emails automáticos (códigos, lembretes, faturas) — ver `GUIA-EMAIL-E-GOOGLE.md`. As duas
funcionam ao mesmo tempo no mesmo domínio.

Decisão (2026-12-16): **Google Workspace, Business Starter**, começando do zero (não havia emails no domínio).

## Antes de começar

- Ter à mão a entrada na **Dominios.pt** (zona de DNS de `rclinicvagos.pt`).
- Decidir quem tem **caixa própria** (paga por pessoa) e que endereços são **partilhados**
  (`geral@`, `marcacoes@`, `faturas@`…), que não pagam (ver passo 5).

## 1. Criar a conta

1. Em workspace.google.com → **Começar**. Empresa: Rclinic; país: Portugal.
2. «Tem um domínio?» → **Sim** → `rclinicvagos.pt`.
3. A primeira conta é o **administrador** (ex.: `rodrigo@rclinicvagos.pt`), com palavra-passe forte.
4. Plano **Business Starter**. Anual é mais barato; mensal pode cancelar-se a qualquer altura.

## 2. Provar que o domínio é nosso

O Google mostra um registo **TXT** (`google-site-verification=…`). Na Dominios.pt → DNS:

| Tipo | Nome           | Valor                        |
| ---- | -------------- | ---------------------------- |
| TXT  | `@` (ou vazio) | o texto que o Google mostrar |

**Nunca mexer** nos registos `A` (site), `CNAME www` e `CNAME agenda` (plataforma).

## 3. Fazer chegar os emails (MX)

| Tipo | Nome           | Valor             | Prioridade |
| ---- | -------------- | ----------------- | ---------- |
| MX   | `@` (ou vazio) | `smtp.google.com` | 1          |

Se a Dominios.pt já tiver registos **MX** (vêm por omissão), apagar **só esses MX**. Depois, no painel do
Google, carregar em **Ativar Gmail**. Pode demorar de minutos a algumas horas.

## 4. Contra o spam (SPF, DKIM, DMARC)

- **SPF** — um **único** registo TXT em `@`:
  - só Google: `v=spf1 include:_spf.google.com ~all`
  - depois de ligar a Brevo: `v=spf1 include:_spf.google.com include:spf.brevo.com ~all`
    (juntar no mesmo registo; dois registos SPF fazem os emails ir para o spam).
- **DKIM** — Consola de administração → Apps → Google Workspace → Gmail → **Autenticar email** → Gerar novo
  registo (2048 bits). Criar o TXT com o nome `google._domainkey` e o valor dado; voltar e carregar em
  **Iniciar autenticação**. (A Brevo terá o seu próprio DKIM, com outro nome; os dois convivem.)
- **DMARC** — um único TXT com o nome `_dmarc`: `v=DMARC1; p=none; rua=mailto:geral@rclinicvagos.pt`.
  Se a Brevo pedir DMARC, usa-se este mesmo (não criar outro).

## 5. Contas e endereços partilhados

- **Pessoas**: Consola → Utilizadores → **Adicionar novo utilizador** (cada uma paga).
- **Nome extra de uma pessoa** (grátis): Utilizador → Informações → **Endereços de email alternativos**.
- **Endereço partilhado por várias pessoas** (grátis): Consola → **Grupos** → criar `geral@rclinicvagos.pt`
  (ex.: entrega ao Rodrigo e à receção). Em «Definições de acesso» permitir que **pessoas de fora** enviem
  para o grupo.

## 6. Segurança e proteção de dados (antes de haver emails com dados de clientes)

1. Consola → Segurança → **Verificação em 2 passos**: permitir e **impor** a todos.
2. Consola → Conta → Definições da conta → **Legal e conformidade** → **Cloud Data Processing Addendum**
   → rever e aceitar (é o contrato de dados — DPA). Preencher os contactos de privacidade.
3. Regra da clínica: **nada de dados de saúde** em emails para os clientes; relatórios e documentos clínicos
   entregam-se pela plataforma ou em mão.

## 7. Ligar à plataforma

- Quando se criar a Brevo, o remetente dos emails automáticos pode ser `geral@rclinicvagos.pt`: as respostas
  dos clientes chegam ao Gmail da clínica.
- A conta de cada pessoa na plataforma pode passar a usar o email novo (pedir ao Claude quando as contas
  existirem).
