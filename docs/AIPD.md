# AIPD — Avaliação de Impacto sobre a Proteção de Dados (RASCUNHO)

> **Rascunho técnico** preparado para o jurista/DPO completar e validar (dúvida legal n.º 4).
> Não é uma opinião jurídica: descreve o tratamento e as medidas que a plataforma já tem, e deixa
> em aberto (🔴) o que tem de ser decidido por quem tem competência legal. Rever **antes de entrarem
> dados reais** na ficha clínica.

## 1. Descrição do tratamento

| Ponto       | Descrição                                                                                                                                                                                                                                                                                                                                                                                      |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Responsável | Rclinic (Vagos). Dados de contacto do responsável e do DPO: 🔴 a preencher.                                                                                                                                                                                                                                                                                                                    |
| Finalidade  | Registo clínico dos utentes acompanhados (fisioterapia, terapia da fala, psicologia, nutrição, Pilates clínico): anamnese, avaliação, registos de sessão, alertas, alta.                                                                                                                                                                                                                       |
| Titulares   | Utentes da clínica (adultos e menores).                                                                                                                                                                                                                                                                                                                                                        |
| Dados       | Identificação (já na ficha administrativa) e **dados de saúde** (art. 9.º RGPD): queixas, antecedentes, medicação, avaliação, dor (EVA), mapa do corpo, notas de sessão, alertas (alergias, contraindicações), anexos (exames, relatórios), respostas do utente ao questionário antes da consulta, documentos emitidos; consentimentos assinados (texto + assinatura manuscrita digitalizada). |
| Quem acede  | Profissionais de saúde que acompanham o utente; outros profissionais só com motivo registado; a receção **nunca**.                                                                                                                                                                                                                                                                             |
| Onde        | Supabase (UE, Irlanda); aplicação na Vercel (funções em Dublin).                                                                                                                                                                                                                                                                                                                               |
| Conservação | 🔴 Prazo a definir (dúvida n.º 5). Até lá nada se apaga automaticamente; regista-se a data de alta.                                                                                                                                                                                                                                                                                            |
| Base legal  | 🔴 A confirmar pelo jurista (prestação de cuidados de saúde por profissionais sujeitos a sigilo é a hipótese a validar).                                                                                                                                                                                                                                                                       |

## 2. Necessidade e proporcionalidade

- Só se regista o necessário ao acompanhamento; os modelos de perguntas são editáveis pela clínica (rever com o jurista se há perguntas excessivas).
- A ficha clínica é separada da ficha administrativa; a agenda e os relatórios **não** mostram dados clínicos.
- Nada de dados de saúde em URLs, registos técnicos (logs), notificações, SMS ou WhatsApp.
- 🔴 Informação aos utentes (texto de privacidade) e consentimentos: dúvida n.º 10 (consentimento informado assinado no tablet: fase 6B).

## 3. Riscos e medidas

| Risco                                         | Medidas na plataforma                                                                                                                                                                                        | Em aberto                                                                                            |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| Acesso indevido por colegas                   | Acesso só a quem acompanha; outros só leem com motivo (registado, 12 h); Psicologia reservada com autorização explícita do psicólogo; receção sem acesso; tudo verificado na base de dados (não só no ecrã). | 🔴 Dúvidas n.º 8 e 17 (receção; administrador).                                                      |
| Acesso indevido por terceiros (conta roubada) | Palavra-passe forte, bloqueio após 8 tentativas, sessão termina ao fim de 1 h sem uso e ao fechar o navegador.                                                                                               | 🔴 **Segundo fator** desligado por decisão do Rodrigo — dúvida n.º 18 (rever antes dos dados reais). |
| Alteração ou perda do registo                 | Registos fechados após 24 h; correções são acrescentos com autor e data; nada se apaga (bloqueado na base de dados); auditoria de criação/alteração.                                                         | Cópias de segurança diárias (plano Pro) e teste de restauro: 🔴 por fazer.                           |
| Falta de rastreabilidade                      | Cada abertura da ficha fica registada (quem, quando, que utente), sem guardar conteúdo.                                                                                                                      | 🔴 Quem consulta o registo de acessos e com que periodicidade.                                       |
| Subcontratantes                               | Supabase (UE) e Vercel; DPAs a assinar ao passar a plano Pro (`docs/RGPD.md`).                                                                                                                               | 🔴 Assinar os DPAs.                                                                                  |
| Transferências fora da UE                     | Dados na UE; Vercel é empresa dos EUA (pedidos em trânsito).                                                                                                                                                 | 🔴 Avaliar com o jurista.                                                                            |
| Inteligência artificial                       | **Não usada** nesta fase.                                                                                                                                                                                    | Dúvida n.º 9 antes de qualquer uso.                                                                  |

## 4. Conclusão

🔴 A preencher pelo jurista/DPO depois de rever os pontos em aberto. Recomendação técnica: não pôr
dados clínicos reais antes de (1) ligar o 2.º fator para quem tem acesso clínico, (2) assinar os DPAs,
(3) testar o restauro das cópias de segurança e (4) ter o prazo de conservação definido.
