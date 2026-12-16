/**
 * Traduz os erros da base de dados da agenda (ver supabase/migrations/*_agenda.sql)
 * para mensagens claras para a receção.
 */
export type DbErrorLike =
  { code?: string; hint?: string | null; message?: string } | null | undefined;

export type AgendaErrorKind =
  "conflict_staff" | "conflict_resource" | "rule" | "forbidden" | "unknown";

const RULES: Record<string, string> = {
  outside_hours: "Fora do horário de trabalho do profissional.",
  outside_hours_forbidden: "Não tens permissão para marcar fora do horário.",
  room_required: "Este serviço precisa de uma sala.",
  room_not_allowed: "Esta sala não serve para este serviço.",
  room_inactive: "Esta sala está desativada.",
  staff_service: "Este profissional não faz este serviço.",
  staff_inactive: "Este profissional está desativado.",
  service_inactive: "Este serviço está desativado.",
  clinic_closed: "A clínica está fechada nesse dia.",
  overlap_not_allowed: "Marcações online não podem sobrepor-se a outras.",
  discount_invalid: "Este desconto não está válido nesse dia.",
  discount_discipline: "Este desconto é de outra especialidade.",
};

export function agendaError(error: DbErrorLike): {
  kind: AgendaErrorKind;
  message: string;
} {
  if (!error)
    return {
      kind: "unknown",
      message: "Não foi possível guardar. Tenta de novo.",
    };
  if (error.code === "23P01") {
    if (error.hint === "conflict_resource") {
      return {
        kind: "conflict_resource",
        message: "A sala já está ocupada (ou cheia) a essa hora.",
      };
    }
    // Só um bloqueio (reunião, tempo pessoal…): a equipa pode marcar na mesma.
    if (error.hint === "conflict_block") {
      return {
        kind: "conflict_staff",
        message:
          "Este horário está bloqueado na agenda do profissional (reunião, tempo pessoal…).",
      };
    }
    return {
      kind: "conflict_staff",
      message: "O profissional já tem uma marcação a essa hora.",
    };
  }
  if (error.code === "42501") {
    if (error.hint && RULES[error.hint])
      return { kind: "forbidden", message: RULES[error.hint] };
    return { kind: "forbidden", message: "Não tens permissão para esta ação." };
  }
  if (error.code === "23514" && error.hint && RULES[error.hint]) {
    return { kind: "rule", message: RULES[error.hint] };
  }
  return {
    kind: "unknown",
    message: "Não foi possível guardar. Tenta de novo.",
  };
}
