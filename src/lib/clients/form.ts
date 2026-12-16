import { normalizePhone } from "@/lib/phone";
import { isValidNif, normalizeNif } from "@/lib/nif";

/** Campos do formulário da ficha administrativa (texto tal como foi escrito). */
export type ClientFormInput = {
  fullName: string;
  phone: string;
  phoneAlt: string;
  email: string;
  nif: string;
  birthDate: string;
  legacyRef: string;
  preferredStaffId: string;
  agendaNote: string;
  billingName: string;
  billingAddress: string;
  postalCode: string;
  city: string;
  source: string;
  /** Desconto habitual (Estudante, Família…). */
  discountId: string;
  /** "female" | "male" | "" (não indicado). */
  sex: string;
  profession: string;
};

export const CLIENT_FIELDS = [
  "fullName",
  "phone",
  "phoneAlt",
  "email",
  "nif",
  "birthDate",
  "legacyRef",
  "preferredStaffId",
  "agendaNote",
  "billingName",
  "billingAddress",
  "postalCode",
  "city",
  "source",
  "discountId",
  "sex",
  "profession",
] as const satisfies readonly (keyof ClientFormInput)[];

/** Valores prontos a gravar (colunas de public.clients). */
export type ClientRow = {
  full_name: string;
  phone_e164: string | null;
  phone_alt_e164: string | null;
  email: string | null;
  nif: string | null;
  birth_date: string | null;
  legacy_ref: string | null;
  preferred_staff_id: string | null;
  agenda_note: string | null;
  billing_name: string | null;
  billing_address: string | null;
  postal_code: string | null;
  city: string | null;
  source: string | null;
  discount_id: string | null;
  sex: ClientSex | null;
  profession: string | null;
};

export type ClientSex = "female" | "male";

export const SEX_LABELS: Record<ClientSex, string> = {
  female: "Feminino",
  male: "Masculino",
};

/** Sugestões para "Como nos conheceu" (pode escrever-se outra coisa). */
export const SOURCE_SUGGESTIONS = [
  "Recomendação de um cliente",
  "Recomendação médica",
  "Internet / Google",
  "Redes sociais",
  "Passou pela clínica",
  "Seguro / convenção",
  "Já era cliente",
] as const;

export type ClientFormErrors = Partial<Record<keyof ClientFormInput, string>>;

export type ParsedClient =
  { ok: true; row: ClientRow } | { ok: false; errors: ClientFormErrors };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function emptyClientForm(): ClientFormInput {
  return Object.fromEntries(
    CLIENT_FIELDS.map((f) => [f, ""]),
  ) as ClientFormInput;
}

/** Código postal português: "3840-123" (aceita "3840123"). */
export function normalizePostalCode(raw: string): string | null {
  const d = raw.replace(/[\s-]/g, "");
  return /^\d{7}$/.test(d) ? `${d.slice(0, 4)}-${d.slice(4)}` : null;
}

/**
 * Valida e normaliza a ficha. `today` é o dia de hoje em Lisboa (AAAA-MM-DD),
 * para não aceitar datas de nascimento no futuro.
 */
export function parseClientForm(
  input: ClientFormInput,
  today: string,
): ParsedClient {
  const errors: ClientFormErrors = {};
  const text = (v: string, max: number, field: keyof ClientFormInput) => {
    const t = v.trim().replace(/\s+/g, " ");
    if (t.length > max) errors[field] = `No máximo ${max} caracteres.`;
    return t || null;
  };

  const fullName = input.fullName.trim().replace(/\s+/g, " ");
  if (fullName.length < 2) errors.fullName = "Escreve o nome completo.";
  else if (fullName.length > 120) errors.fullName = "No máximo 120 caracteres.";

  const phone = (raw: string, field: "phone" | "phoneAlt") => {
    if (!raw.trim()) return null;
    const p = normalizePhone(raw);
    if (!p) errors[field] = "Número inválido (ex.: 912 345 678).";
    return p;
  };
  const phoneE164 = phone(input.phone, "phone");
  const phoneAlt = phone(input.phoneAlt, "phoneAlt");

  const email = input.email.trim().toLowerCase() || null;
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
    errors.email = "Email inválido.";

  let nif: string | null = null;
  if (input.nif.trim()) {
    nif = normalizeNif(input.nif);
    if (!isValidNif(nif))
      errors.nif = "NIF inválido (confirma os 9 algarismos).";
  }

  const birth = input.birthDate.trim() || null;
  if (birth) {
    const valid =
      /^\d{4}-\d{2}-\d{2}$/.test(birth) &&
      !Number.isNaN(Date.parse(`${birth}T00:00:00Z`)) &&
      new Date(`${birth}T00:00:00Z`).toISOString().slice(0, 10) === birth;
    if (!valid) errors.birthDate = "Data inválida.";
    else if (birth < "1900-01-01") errors.birthDate = "Data demasiado antiga.";
    else if (birth > today) errors.birthDate = "A data não pode ser no futuro.";
  }

  let postal: string | null = null;
  if (input.postalCode.trim()) {
    postal = normalizePostalCode(input.postalCode);
    if (!postal) errors.postalCode = "Formato 0000-000.";
  }

  const preferred = input.preferredStaffId.trim() || null;
  if (preferred && !UUID.test(preferred))
    errors.preferredStaffId = "Escolhe um profissional da lista.";

  const discountId = input.discountId.trim() || null;
  if (discountId && !UUID.test(discountId))
    errors.discountId = "Escolhe um desconto da lista.";

  const sexRaw = input.sex.trim();
  const sex: ClientSex | null =
    sexRaw === "female" || sexRaw === "male" ? sexRaw : null;
  if (sexRaw && !sex) errors.sex = "Escolhe uma opção da lista.";

  const row: ClientRow = {
    full_name: fullName,
    phone_e164: phoneE164,
    phone_alt_e164: phoneAlt,
    email,
    nif,
    birth_date: birth,
    legacy_ref: text(input.legacyRef, 40, "legacyRef"),
    preferred_staff_id: preferred,
    agenda_note: text(input.agendaNote, 300, "agendaNote"),
    billing_name: text(input.billingName, 120, "billingName"),
    billing_address: text(input.billingAddress, 200, "billingAddress"),
    postal_code: postal,
    city: text(input.city, 80, "city"),
    source: text(input.source, 60, "source"),
    discount_id: discountId,
    sex,
    profession: text(input.profession, 80, "profession"),
  };

  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, row };
}

/** Converte uma linha da BD de volta para o formulário (para editar). */
export function clientFormFromRow(r: ClientRow): ClientFormInput {
  return {
    fullName: r.full_name,
    phone: r.phone_e164 ?? "",
    phoneAlt: r.phone_alt_e164 ?? "",
    email: r.email ?? "",
    nif: r.nif ?? "",
    birthDate: r.birth_date ?? "",
    legacyRef: r.legacy_ref ?? "",
    preferredStaffId: r.preferred_staff_id ?? "",
    agendaNote: r.agenda_note ?? "",
    billingName: r.billing_name ?? "",
    billingAddress: r.billing_address ?? "",
    postalCode: r.postal_code ?? "",
    city: r.city ?? "",
    source: r.source ?? "",
    discountId: r.discount_id ?? "",
    sex: r.sex ?? "",
    profession: r.profession ?? "",
  };
}

/** Idade em anos completos num dado dia (AAAA-MM-DD). */
export function ageOn(birth: string, today: string): number {
  const [by, bm, bd] = birth.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0);
}
