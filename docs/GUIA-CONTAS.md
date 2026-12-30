# Guia: criar e ligar as contas

Passos para o Rodrigo. Os nomes dos botões podem mudar ligeiramente nos sites;
se algo não bater certo, tira uma captura de ecrã e pergunta.

> **Regra de ouro:** palavras-passe e chaves **nunca** se escrevem no chat nem em ficheiros
> do projeto. Ficam num gestor de palavras-passe e são coladas só nas definições do
> GitHub, Supabase ou Vercel.

> **Planos:** enquanto só houver dados fictícios, usamos os **planos gratuitos** do Supabase e
> da Vercel. Antes de entrar o primeiro dado real de um cliente (arranque em paralelo com o
> Zappy) passa-se para **Pro** (cópias de segurança diárias, uso comercial). Ver secção 6.

## 1. Vercel (alojamento do site)

1. Abre **vercel.com/rclinic** → **"+ Create New" → "Project"**.
2. Em "Import Git Repository", procura `rclinic-plataforma` → **Import**.
   - Se não aparecer: abre **github.com/apps/vercel** → **Configure** → conta **R-clinic** →
     "Only select repositories" → acrescenta `rclinic-plataforma` → **Save**. Volta à Vercel.
   - **Não** mexer no projeto `rclinic_app` (é a app das horas).
3. No ecrã seguinte não mexas em nada (Framework: **Next.js**, sem variáveis) → **Deploy**.
4. No fim, em **Domains**, aparece o endereço `…vercel.app`. Manda-o ao Claude.

## 2. Supabase (base de dados) — por agora, só o projeto de testes

Usa a mesma conta do `rclinicapp` (entrar com o GitHub em supabase.com).

O plano gratuito permite poucos projetos gratuitos ativos (e o `rclinicapp` pode já estar a
usar um). Por isso, agora cria-se **só o projeto de testes**; o de produção cria-se mais
tarde, já em Pro.

1. **New organization** → nome `Rclinic` → plano **Free**.
2. **New project**:
   - Name: `rclinic-staging`
   - Database password: **Generate a password** e **guarda-a** no gestor de palavras-passe.
   - Region: **West EU (Ireland)** (a mesma do staging; qualquer região da UE serve)
3. Projetos gratuitos "adormecem" depois de uma semana sem uso; acordam com um clique.

### 2.1 Token de acesso (para o GitHub aplicar as migrações)

1. Avatar → **Account preferences → Access Tokens** → **Generate new token**,
   nome `github-rclinic-plataforma`.
2. Copia o token (só aparece uma vez) e segue para a secção 3.

## 3. Segredos no GitHub (para as migrações)

No repositório `R-clinic/rclinic-plataforma` no GitHub → **Settings**:

1. **Secrets and variables → Actions → New repository secret**
   - Name: `SUPABASE_ACCESS_TOKEN` — Value: o token do passo 2.1.
2. **Environments → New environment** → `staging`:
   - **Add environment variable**: `SUPABASE_PROJECT_ID` = o _Project ID_ do
     `rclinic-staging` (no Supabase: Project Settings → General).
   - **Add environment secret**: `SUPABASE_DB_PASSWORD` = a palavra-passe do `rclinic-staging`.

A partir daí, cada migração nova no ramo `main` é aplicada sozinha ao staging.
O ambiente `production` cria-se mais tarde, igual, quando houver o projeto Pro; a produção
só recebe migrações quando tu carregares no botão (GitHub → **Actions** → "Base de dados —
aplicar migrações" → **Run workflow** → `production`).

## 4. Definições de entrada no Supabase (o Claude guia-te)

No projeto `rclinic-staging` → **Authentication**:

- **Sign In / Providers → Email**: ligado; **"Allow new users to sign up": desligado**
  (a equipa entra por convite; o registo de clientes abre na Fase 2).
- **URL Configuration**: _Site URL_ = o endereço `…vercel.app`; em _Redirect URLs_
  acrescentar o mesmo endereço.
- **Multi-Factor**: **TOTP (app de autenticação)** ligado.
- **Passwords**: mínimo **12** caracteres; exigir minúsculas, maiúsculas e algarismos.
- **Email Templates**: "Invite user" e "Reset password" → copiar os textos de
  `supabase/templates/invite.html` e `recovery.html` (o Claude dá-te o texto pronto a colar).

Na **Vercel** → projeto → **Settings → Environment Variables** (o Claude diz-te os valores
exatos, tirados de Supabase → Project Settings → API Keys):

| Nome                                   | Onde se vê no Supabase                    |
| -------------------------------------- | ----------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`             | Project URL                               |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key (`sb_publishable_…`)      |
| `SUPABASE_SECRET_KEY`                  | Secret key (`sb_secret_…`) — **secreta**  |
| `NEXT_PUBLIC_SITE_URL`                 | o endereço `…vercel.app` (sem `/` no fim) |

## 5. Primeiro administrador (tu)

1. Supabase → **Authentication → Users → "Add user" → "Create new user"** → o teu email, uma
   palavra-passe forte (12+, maiúsculas, minúsculas, algarismos) e **"Auto Confirm User"**.
   (Enquanto o Supabase for gratuito e sem email próprio, os convites saem em inglês.)
2. Supabase → **SQL Editor** → colar e correr (mudando o nome e o email):

   ```sql
   insert into public.staff_members (user_id, full_name, display_name, email, role_id)
   select id, '[o teu nome completo]', 'Rodrigo', email, 'admin'
     from auth.users
    where email = '[o teu email]';
   ```

3. Abre https://rclinic-plataforma.vercel.app/entrar → email e palavra-passe → lê o código QR
   com uma app de autenticação no telemóvel (Google Authenticator, Microsoft Authenticator…)
   → escreve o código. Estás dentro.

Os restantes membros da equipa vais convidá-los tu, a partir da app (Fase 1, parte 3).

## 6. Mais tarde: passar a Pro (antes de dados reais)

- **Supabase:** organização `Rclinic` → plano **Pro** → novo projeto `rclinic-prod`
  (Irlanda); assinar o **DPA**; confirmar **Database → Backups** (cópias diárias) e fazer
  um teste de restauro com o Claude; ambiente `production` no GitHub (secção 3).
- **Ensaio de restauro** (logo a seguir a criar o `rclinic-prod`, **antes** de lá entrar qualquer
  dado real, para que restaurar por cima não estrague nada):
  1. Aplicar as migrações e criar um ou dois dados fictícios (um cliente, uma marcação).
  2. Esperar pela primeira cópia diária (Database → Backups mostra a data).
  3. No SQL Editor correr `supabase/restore-check.sql` e exportar o resultado (CSV).
  4. Criar mais um dado fictício (para se ver que desaparece) e restaurar a cópia
     (Database → Backups → Restore; se houver «Restore to a new project», usar esse).
  5. Correr outra vez `supabase/restore-check.sql`: as linhas têm de bater com o passo 3, o dado do
     passo 4 tem de ter desaparecido e «Tabelas sem proteção» tem de dar 0. Abrir a app e entrar.
  6. Anotar a data e quanto tempo demorou em Definições → «Pronto para arrancar?» (Ensaio: recuperar
     uma cópia de segurança) e no `docs/PLANO.md` (Fase 0).
- **Cópia fora da Supabase** (recomendado depois do arranque): uma vez por mês, descarregar a cópia
  (Database → Backups → Download) para um disco cifrado guardado na clínica.
- **Vercel:** passar a **Pro** (uso comercial) e aceitar o **DPA**.
- Anotar tudo em `docs/RGPD.md`.

## 7. Experimentar no telemóvel

1. Abre o endereço `…vercel.app` no telemóvel.
2. **Android (Chrome):** menu ⋮ → **Instalar app**.
   **iPhone (Safari):** botão Partilhar → **Adicionar ao ecrã principal**.
3. Aparece o ícone com o "R" da Rclinic e, ao abrir, a página sem a barra do navegador.
