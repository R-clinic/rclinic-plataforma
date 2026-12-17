/**
 * Seguros e subsistemas (sem convenção direta): a entidade e o n.º de beneficiário
 * do utente, para os documentos que ele entrega para pedir o reembolso.
 */
import { isDateKey } from "@/lib/time/lisbon";

export const INSURER_KINDS = {
  insurer: "Seguro de saúde",
  subsystem: "Subsistema (ex.: ADSE, SAMS)",
  other: "Outra entidade",
} as const;
export type InsurerKind = keyof typeof INSURER_KINDS;

export type InsurerInput = {
  name: string;
  kind: string;
  isActive: boolean;
  sort: string;
};

export type InsurerRow = {
  name: string;
  kind: InsurerKind;
  is_active: boolean;
  sort: number;
};

export function parseInsurer(
  input: InsurerInput,
): { ok: true; row: InsurerRow } | { ok: false; message: string } {
  const name = input.name.trim().replace(/\s+/g, " ");
  if (name.length < 1 || name.length > 80)
    return { ok: false, message: "O nome tem de ter entre 1 e 80 caracteres." };
  if (!(input.kind in INSURER_KINDS))
    return { ok: false, message: "Escolhe o tipo de entidade." };
  const sort = input.sort.trim() === "" ? 0 : Number(input.sort.trim());
  if (!Number.isInteger(sort) || sort < 0 || sort > 999)
    return { ok: false, message: "A ordem é um número de 0 a 999." };
  return {
    ok: true,
    row: {
      name,
      kind: input.kind as InsurerKind,
      is_active: input.isActive,
      sort,
    },
  };
}

export type ClientInsuranceInput = {
  insurerId: string;
  memberNumber: string;
  validUntil: string;
};

export type ClientInsuranceRow = {
  insurer_id: string;
  member_number: string | null;
  valid_until: string | null;
};

export function parseClientInsurance(
  input: ClientInsuranceInput,
  insurerIds: string[],
): { ok: true; row: ClientInsuranceRow } | { ok: false; message: string } {
  if (!insurerIds.includes(input.insurerId))
    return { ok: false, message: "Escolhe o seguro ou subsistema." };
  const member = input.memberNumber.trim().replace(/\s+/g, " ");
  if (member.length > 40)
    return {
      ok: false,
      message: "O n.º de beneficiário tem até 40 caracteres.",
    };
  const until = input.validUntil.trim();
  if (until && !isDateKey(until))
    return { ok: false, message: "A validade não é uma data válida." };
  return {
    ok: true,
    row: {
      insurer_id: input.insurerId,
      member_number: member || null,
      valid_until: until || null,
    },
  };
}

export type ClientInsurance = {
  id: string;
  insurerId: string;
  insurerName: string;
  memberNumber: string | null;
  validUntil: string | null;
  isActive: boolean;
};

/** Seguros em vigor num dia: ativos e sem validade ou com validade até esse dia. */
export function currentInsurances(
  list: ClientInsurance[],
  today: string,
): ClientInsurance[] {
  return list.filter(
    (i) => i.isActive && (i.validUntil === null || i.validUntil >= today),
  );
}

/** Texto curto para avisos («Tem seguro: Médis, ADSE»). */
export function insuranceHint(list: ClientInsurance[], today: string): string {
  const names = [
    ...new Set(currentInsurances(list, today).map((i) => i.insurerName)),
  ];
  return names.length ? `Tem seguro: ${names.join(", ")}` : "";
}
