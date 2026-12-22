/**
 * Traduz erros do Supabase Auth para mensagens claras em português.
 * Nunca revela se um email existe ou não (evita "adivinhar" contas).
 */
type AuthErrorLike =
  { code?: string; status?: number; message?: string } | null | undefined;

const MESSAGES: Record<string, string> = {
  invalid_credentials: "Email ou palavra-passe incorretos.",
  email_not_confirmed: "Email ou palavra-passe incorretos.",
  user_banned: "Esta conta está suspensa. Fale com o administrador.",
  over_request_rate_limit:
    "Demasiadas tentativas. Espere uns minutos e tente de novo.",
  over_email_send_rate_limit:
    "Demasiados emails pedidos. Espere uns minutos e tente de novo.",
  mfa_verification_failed:
    "Código errado ou expirado. Confirme que o telemóvel tem a hora certa.",
  mfa_challenge_expired: "O código expirou. Tente de novo com o código atual.",
  mfa_factor_not_found: "Configuração do código em falta. Volte a entrar.",
  weak_password: "A palavra-passe é demasiado fraca.",
  same_password: "A nova palavra-passe tem de ser diferente da anterior.",
  reauthentication_needed:
    "Por segurança, volte a entrar antes de mudar a palavra-passe.",
  insufficient_aal:
    "Por segurança, confirme primeiro o código da app de autenticação.",
  otp_expired: "O link expirou ou já foi usado. Peça um novo.",
  // O envio de emails ainda não está ligado (Supabase sem servidor de email próprio).
  email_address_not_authorized:
    "Não conseguimos enviar o email agora. Entre com a palavra-passe ou ligue para a clínica.",
};

export const GENERIC_AUTH_ERROR = "Não foi possível concluir. Tente de novo.";

export function authErrorMessage(error: AuthErrorLike): string {
  if (!error) return GENERIC_AUTH_ERROR;
  if (error.code && MESSAGES[error.code]) return MESSAGES[error.code];
  if (error.status === 429) return MESSAGES.over_request_rate_limit;
  // Falha ao enviar o email (servidor de email em baixo ou mal configurado).
  if (error.status === 500 && /email/i.test(error.message ?? ""))
    return MESSAGES.email_address_not_authorized;
  return GENERIC_AUTH_ERROR;
}
