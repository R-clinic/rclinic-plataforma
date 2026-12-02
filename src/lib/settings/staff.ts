import { isUsableStaffColor } from "@/lib/color";

export type StaffFormInput = {
  fullName: string;
  displayName: string;
  email: string;
  roleId: string;
  color: string;
  disciplines: string[];
  isActive: boolean;
  /** Tem coluna própria na agenda. */
  hasAgenda: boolean;
  /** Os clientes podem escolhê-lo ao marcar online. */
  onlineBooking: boolean;
  /** Ordem da coluna na agenda (texto do formulário ou número). */
  agendaSort: string;
  /** N.º de cédula profissional (aparece nos documentos clínicos). */
  professionalId: string;
};

export type StaffFormErrors = Partial<Record<keyof StaffFormInput, string>>;

export type StaffRow = {
  full_name: string;
  display_name: string;
  email: string;
  role_id: string;
  calendar_color: string;
  is_active: boolean;
  has_agenda: boolean;
  online_booking: boolean;
  agenda_sort: number;
  professional_id: string | null;
};

export type ParsedStaff =
  | { ok: true; row: StaffRow; disciplines: string[] }
  | { ok: false; errors: StaffFormErrors };

/** Nome curto por omissão: primeiro e último nome ("Ana Maria Costa" → "Ana Costa"). */
export function defaultDisplayName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return parts[0] ?? "";
  return `${parts[0]} ${parts.at(-1)}`.slice(0, 40);
}

export function parseStaffForm(
  input: StaffFormInput,
  known: { roles: string[]; disciplines: string[] },
): ParsedStaff {
  const errors: StaffFormErrors = {};
  const fullName = input.fullName.trim().replace(/\s+/g, " ");
  if (fullName.length < 2) errors.fullName = "Escreve o nome completo.";
  else if (fullName.length > 120) errors.fullName = "No máximo 120 caracteres.";

  const displayName =
    input.displayName.trim().replace(/\s+/g, " ") ||
    defaultDisplayName(fullName);
  if (displayName.length > 40) errors.displayName = "No máximo 40 caracteres.";

  const email = input.email.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
    errors.email = "Email inválido.";

  if (!known.roles.includes(input.roleId)) errors.roleId = "Escolhe um perfil.";

  const color = input.color.trim().toLowerCase();
  if (!isUsableStaffColor(color))
    errors.color = "Escolhe uma cor mais escura (tem de se ler na agenda).";

  const disciplines = [...new Set(input.disciplines)];
  if (disciplines.some((d) => !known.disciplines.includes(d)))
    errors.disciplines = "Especialidade desconhecida.";
  else if (input.hasAgenda && disciplines.length === 0)
    // Sem especialidade não há serviços: aparecia na agenda sem se poder marcar.
    errors.disciplines =
      "Escolhe pelo menos uma especialidade, ou tira o visto “Tem agenda própria” (ex.: receção).";

  const sortText = String(input.agendaSort ?? "").trim();
  const agendaSort = sortText === "" ? 0 : Number(sortText);
  if (!Number.isInteger(agendaSort) || agendaSort < 0 || agendaSort > 999)
    errors.agendaSort = "Um número de 0 a 999.";

  const professionalId = String(input.professionalId ?? "")
    .trim()
    .replace(/\s+/g, " ");
  if (professionalId.length > 40)
    errors.professionalId = "No máximo 40 caracteres.";

  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    disciplines,
    row: {
      full_name: fullName,
      display_name: displayName,
      email,
      role_id: input.roleId,
      calendar_color: color,
      is_active: input.isActive,
      has_agenda: input.hasAgenda,
      // Sem agenda própria não há horas para marcar online.
      online_booking: input.hasAgenda && input.onlineBooking,
      agenda_sort: agendaSort,
      professional_id: professionalId || null,
    },
  };
}

/**
 * O que falta para alguém com agenda poder ser marcado. Sem especialidade não tem
 * serviços; sem serviços aparece na agenda mas não se pode escolher; sem horário todas
 * as marcações ficam "fora do horário" e o portal não mostra horas.
 */
export function setupGaps(s: {
  isActive: boolean;
  hasAgenda: boolean;
  disciplines: number;
  services: number;
  hours: number;
}): string[] {
  if (!s.isActive || !s.hasAgenda) return [];
  const gaps: string[] = [];
  if (!s.disciplines) gaps.push("especialidade");
  if (!s.services) gaps.push("serviços");
  if (!s.hours) gaps.push("horário");
  return gaps;
}
