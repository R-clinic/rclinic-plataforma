/**
 * Regras da palavra-passe da equipa (iguais às do Supabase em
 * supabase/config.jsonc: mínimo 12, minúsculas, maiúsculas e algarismos).
 */
export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 72; // limite do algoritmo usado pelo Supabase

export function passwordProblems(password: string): string[] {
  const problems: string[] = [];
  if (password.length < PASSWORD_MIN)
    problems.push(`Tem de ter pelo menos ${PASSWORD_MIN} caracteres.`);
  if (password.length > PASSWORD_MAX)
    problems.push(`Pode ter no máximo ${PASSWORD_MAX} caracteres.`);
  if (!/[a-z]/.test(password)) problems.push("Falta uma letra minúscula.");
  if (!/[A-Z]/.test(password)) problems.push("Falta uma letra maiúscula.");
  if (!/[0-9]/.test(password)) problems.push("Falta um algarismo.");
  return problems;
}
