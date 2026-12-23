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
  /** Aparece no site («Seguros e subsistemas»). */
  siteVisible?: boolean;
};

export type InsurerRow = {
  name: string;
  kind: InsurerKind;
  is_active: boolean;
  sort: number;
  site_visible: boolean;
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
      site_visible: input.siteVisible === true,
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

export type ClientCredential = {
  id: string;
  insuranceId: string;
  insurerName: string;
  number: string | null;
  issuedOn: string | null;
  sessions: number | null;
  codes: { code: string; label: string }[];
  isActive: boolean;
};

export type CredentialInput = {
  insuranceId: string;
  number: string;
  issuedOn: string;
  sessions: string;
  codes: string[];
};

export type CredentialRow = {
  client_insurance_id: string;
  number: string | null;
  issued_on: string | null;
  sessions: number | null;
  codes: string[];
};

export function parseCredential(
  input: CredentialInput,
  insuranceIds: string[],
  validCodes: string[],
): { ok: true; row: CredentialRow } | { ok: false; message: string } {
  if (!insuranceIds.includes(input.insuranceId))
    return { ok: false, message: "Escolhe o seguro da credencial." };
  const number = input.number.trim().replace(/\s+/g, " ");
  if (number.length > 40)
    return { ok: false, message: "O n.º da credencial tem até 40 caracteres." };
  const issued = input.issuedOn.trim();
  if (issued && !isDateKey(issued))
    return { ok: false, message: "A data da credencial não é válida." };
  const s = input.sessions.trim();
  const sessions = s === "" ? null : Number(s);
  if (
    sessions !== null &&
    (!Number.isInteger(sessions) || sessions < 1 || sessions > 200)
  )
    return { ok: false, message: "O n.º de sessões vai de 1 a 200." };
  const codes = [...new Set(input.codes)];
  if (!codes.length || codes.length > 12)
    return { ok: false, message: "Escolhe entre 1 e 12 códigos." };
  if (!codes.every((c) => validCodes.includes(c)))
    return { ok: false, message: "Há um código que não está na lista." };
  return {
    ok: true,
    row: {
      client_insurance_id: input.insuranceId,
      number: number || null,
      issued_on: issued || null,
      sessions,
      codes,
    },
  };
}

export type ActCodeInput = { code: string; label: string; isActive: boolean };

export function parseActCode(
  input: ActCodeInput,
):
  | { ok: true; row: { code: string; label: string; is_active: boolean } }
  | { ok: false; message: string } {
  const code = input.code.trim();
  if (!/^[0-9A-Za-z.-]{1,12}$/.test(code))
    return {
      ok: false,
      message: "O código tem até 12 letras ou algarismos (ex.: 2273).",
    };
  const label = input.label.trim().replace(/\s+/g, " ");
  if (label.length < 1 || label.length > 120)
    return { ok: false, message: "A descrição tem entre 1 e 120 caracteres." };
  return { ok: true, row: { code, label, is_active: input.isActive } };
}
