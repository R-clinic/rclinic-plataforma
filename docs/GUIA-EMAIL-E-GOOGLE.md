# Guia — emails dos clientes e «Continuar com Google/Apple»

Para o Rodrigo. As chaves e palavras-passe **nunca** passam pelo chat: escreve-as só nos painéis.

## Porque é que os emails não chegam

Hoje o Supabase envia os emails (código para entrar, confirmar conta) pelo **serviço de testes dele**.
Esse serviço:

- só entrega a emails **da equipa do projeto Supabase** (os outros recebem «não autorizado» ou nada);
- envia no máximo **2 emails por hora** para todo o projeto;
- manda o texto em inglês.

A solução é ligar um servidor de email próprio (SMTP). Escolhemos a **Brevo** (UE, gratuita até 300 emails/dia).

## 1. Criar a conta Brevo e validar o domínio

1. Criar conta em brevo.com (aceitar o contrato de dados — DPA).
2. **Senders, Domains & Dedicated IPs → Domains → Add a domain**: `rclinicvagos.pt`.
3. A Brevo mostra 3–4 registos (TXT/CNAME: código Brevo, DKIM, DMARC). Copiá-los para a
   **Dominios.pt → Gestão de DNS** de `rclinicvagos.pt`. Esperar até a Brevo dizer «Authenticated».
   Com o Google Workspace já ligado: **um só** registo SPF com os dois
   (`v=spf1 include:_spf.google.com include:spf.brevo.com ~all`) e **um só** DMARC — ver `GUIA-EMAIL-EQUIPA.md`.
4. **Senders → Add a sender**: `geral@rclinicvagos.pt` (ou outro do domínio), nome «Rclinic».

## 2. Ligar a Brevo ao Supabase (emails de entrada)

1. Brevo → **SMTP & API → SMTP**: anotar _SMTP server_ (`smtp-relay.brevo.com`), _Port_ (`587`),
   _Login_ e gerar uma **SMTP key**.
2. Supabase (projeto) → **Authentication → Emails → SMTP Settings** → ligar «Enable custom SMTP»:
   - Sender email: `geral@rclinicvagos.pt`; Sender name: `Rclinic`
   - Host `smtp-relay.brevo.com`, Port `587`, Username = _Login_ da Brevo, Password = _SMTP key_.
3. **Authentication → Rate Limits**: subir «Emails sent per hour» (ex.: 100).
4. **Authentication → Emails → Templates**: copiar os textos em português de `supabase/templates/`
   («Confirm signup» = `confirmation.html`, «Magic Link» = `magic_link.html`, convite e recuperação).
5. Experimentar: área de cliente → «Receber código» com um email que não seja da equipa.

## 3. Emails da plataforma (lembretes, avisos, faturas)

Na Vercel → projeto → **Settings → Environment Variables** (Production e Preview):
`BREVO_API_KEY` (Brevo → SMTP & API → API Keys), `EMAIL_PROVIDER=brevo`, `EMAIL_FROM=geral@rclinicvagos.pt`,
`EMAIL_FROM_NAME=Rclinic`. Depois: **Deployments → Redeploy**.

## 4. «Continuar com Google» (gratuito)

1. console.cloud.google.com → criar projeto «Rclinic».
2. **APIs e serviços → Ecrã de consentimento OAuth**: externo; nome «Rclinic», email de apoio,
   logótipo opcional, domínio `rclinicvagos.pt`, link da política de privacidade do site. Publicar.
3. **Credenciais → Criar credenciais → ID do cliente OAuth → Aplicação Web**:
   - Origens JavaScript autorizadas: `https://agenda.rclinicvagos.pt`
   - URIs de redirecionamento autorizados: `https://<projeto>.supabase.co/auth/v1/callback`
     (o endereço exato aparece no Supabase, no passo seguinte).
4. Supabase → **Authentication → Sign In / Providers → Google**: ligar e colar o _Client ID_ e o
   _Client Secret_.
5. Supabase → **Authentication → URL Configuration → Redirect URLs**: confirmar que existe
   `https://agenda.rclinicvagos.pt/**`.
6. Vercel → variável `CLIENT_OAUTH_PROVIDERS=google` → Redeploy. O botão aparece em
   «Entrar» e «Criar conta» (só com o portal aberto).

## 5. «Continuar com Apple» (precisa de conta paga)

Exige o **Apple Developer Program (99 USD/ano)**. Com a conta: criar um _Services ID_ com o domínio
`agenda.rclinicvagos.pt` e o retorno `https://<projeto>.supabase.co/auth/v1/callback`, uma _Key_ de
«Sign in with Apple», e preencher no Supabase → Providers → Apple. Depois
`CLIENT_OAUTH_PROVIDERS=google,apple` na Vercel.

## Regras que a plataforma aplica

- Google/Apple só para **clientes**: uma conta da equipa que tente entrar assim é recusada
  (a equipa entra sempre com palavra-passe).
- Na 1.ª vez, a pessoa confirma nome, telemóvel e data de nascimento (como no registo normal), e só
  liga a uma ficha existente se houver **exatamente uma** com o mesmo email.
- Google e Apple recebem apenas o pedido de entrada (não veem marcações nem dados de saúde).
