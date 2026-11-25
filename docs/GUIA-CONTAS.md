# Guia: criar e ligar as contas (Fase 0)

Passos para o Rodrigo. Os nomes dos botões podem mudar ligeiramente nos sites;
se algo não bater certo, tira uma captura de ecrã e pergunta.

> **Regra de ouro:** palavras-passe e chaves **nunca** se escrevem no chat nem em ficheiros
> do projeto. Ficam num gestor de palavras-passe e são coladas só nas definições do
> GitHub, Supabase ou Vercel.

## 1. Supabase (base de dados)

Usa a mesma conta do `rclinicapp` (entrar com o GitHub em supabase.com).

### 1.1 Produção (plano Pro)

1. No painel, **New organization** → nome `Rclinic` → plano **Pro** → dados de faturação
   da empresa.
2. Dentro da organização `Rclinic`: **New project**
   - Name: `rclinic-prod`
   - Database password: carrega em **Generate a password** e **guarda-a** no gestor de
     palavras-passe (vais precisar dela no passo 3).
   - Region: **Central EU (Frankfurt)**
3. Em **Organization settings → Legal documents** (ou semelhante), aceita/assina o **DPA**
   (contrato de tratamento de dados). Anota em `docs/RGPD.md`.

### 1.2 Staging (gratuito, só dados fictícios)

1. **New organization** → nome `Rclinic Staging` → plano **Free**.
2. **New project** → `rclinic-staging`, palavra-passe gerada e guardada, região
   **Central EU (Frankfurt)**.
   (Os projetos gratuitos "adormecem" sem uso; acorda-se com um clique. Não faz mal no staging.)

### 1.3 Token de acesso (para o GitHub aplicar as migrações)

1. Clica no teu avatar → **Account preferences → Access Tokens** → **Generate new token**,
   nome `github-rclinic-plataforma`.
2. Copia o token (só aparece uma vez) — vai já para o passo 3.

## 2. Vercel (alojamento do site)

1. Entra em vercel.com com a conta que já tens (a do `rclinicapp`).
2. Se essa conta estiver no plano gratuito (Hobby), passa-a para **Pro** ou cria uma **Team**
   `Rclinic` no plano Pro: o plano gratuito não permite uso comercial (isto também se
   aplica ao `rclinicapp`).
3. **Add New… → Project** → importa `R-clinic/rclinic-plataforma`.
   - Se o repositório não aparecer: **Adjust GitHub App Permissions** e dá acesso a ele.
   - Framework: Next.js (deteta sozinho). Não mexas em mais nada.
4. **Deploy**. No fim aparece um endereço `…vercel.app` — abre-o no telemóvel.
5. Em **Settings → Legal / Data Processing**, aceita o DPA da Vercel e anota em `docs/RGPD.md`.

As variáveis do Supabase só são precisas a partir da Fase 1 — trato disso contigo nessa altura.

## 3. Segredos no GitHub (para as migrações)

No repositório `R-clinic/rclinic-plataforma` no GitHub → **Settings**:

1. **Secrets and variables → Actions → New repository secret**
   - Name: `SUPABASE_ACCESS_TOKEN` — Value: o token do passo 1.3.
2. **Environments → New environment** → `staging`:
   - **Add environment variable**: `SUPABASE_PROJECT_ID` = o _Project ID_ do
     `rclinic-staging` (no Supabase: Project Settings → General).
   - **Add environment secret**: `SUPABASE_DB_PASSWORD` = a palavra-passe do `rclinic-staging`.
3. **Environments → New environment** → `production`: o mesmo, com os valores do `rclinic-prod`.

Depois avisa-me. Eu corro a ação "Base de dados — aplicar migrações" para o staging; para a
produção és tu que carregas no botão (GitHub → **Actions** → essa ação → **Run workflow** →
`production`), para nada chegar à produção sem a tua decisão.

## 4. Experimentar no telemóvel

1. Abre o endereço `…vercel.app` no telemóvel.
2. **Android (Chrome):** menu ⋮ → **Instalar app** / **Adicionar ao ecrã principal**.
   **iPhone (Safari):** botão Partilhar → **Adicionar ao ecrã principal**.
3. Deve aparecer o ícone "R" verde e, ao abrir, a página da Rclinic sem a barra do navegador.

## 5. Cópias de segurança (quando o `rclinic-prod` existir)

No Supabase, projeto `rclinic-prod` → **Database → Backups**: confirmar que há cópias
diárias. Fazemos juntos um teste de restauro antes de haver dados reais.
