/**
 * Regras da importação da lista de clientes do Zappy (Fase 7, parte 1).
 *
 * 1. Adivinhar o que é cada coluna pelo nome do cabeçalho (`guessMapping`); quem importa
 *    pode corrigir.
 * 2. Validar cada linha com as mesmas regras da ficha (`parseClientForm`): um campo
 *    inválido fica vazio e aparece na lista de problemas; sem nome a linha não entra.
 * 3. Duplicados (telemóvel/email/NIF) só se mostram: familiares partilham contactos e a
 *    receção junta-os depois com «Juntar fichas».
 */
import {
  emptyClientForm,
  parseClientForm,
  type ClientFormInput,
} from "@/lib/clients/form";
import type { Table } from "./table";

export const IMPORT_FIELDS = {
  ignore: "Não importar",
  legacyRef: "N.º no Zappy",
  fullName: "Nome",
  phone: "Telemóvel",
  phoneAlt: "Outro telefone",
  email: "Email",
  nif: "NIF",
  birthDate: "Data de nascimento",
  billingAddress: "Morada",
  postalCode: "Código postal",
  city: "Localidade",
  sex: "Sexo",
  profession: "Profissão",
  source: "Como nos conheceu",
  lastVisitDays: "Última marcação (há quantos dias)",
  lastVisitDate: "Última marcação (data)",
} as const;

export type ImportField = keyof typeof IMPORT_FIELDS;

/** Uma ficha pronta a enviar para `clients_import` (colunas de public.clients). */
export type ImportRow = {
  full_name: string;
  phone_e164: string | null;
  phone_alt_e164: string | null;
  email: string | null;
  nif: string | null;
  birth_date: string | null;
  legacy_ref: string | null;
  billing_address: string | null;
  postal_code: string | null;
  city: string | null;
  source: string | null;
  sex: "female" | "male" | null;
  profession: string | null;
  legacy_last_visit: string | null;
};

export type ImportProblem = {
  /** Linha no ficheiro (1 = cabeçalho, como no Excel). */
  line: number;
  field: ImportField;
  value: string;
  message: string;
  /** true = a linha não entra. */
  rejected?: boolean;
};

export type DuplicateGroup = {
  kind: "phone" | "email" | "nif";
  lines: number[];
};

export type ImportPreview = {
  rows: ImportRow[];
  /** Linha do ficheiro de cada ficha em `rows`. */
  lines: number[];
  problems: ImportProblem[];
  rejected: number;
  duplicates: DuplicateGroup[];
};

/** Tira acentos, pontuação e espaços a mais: "Nº Telemóvel" → "n telemovel". */
export function normalizeHeader(h: string): string {
  return h
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[º°ª]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const HEADER_GUESSES: [RegExp, ImportField][] = [
  [
    /^(n|no|num|numero|n cliente|numero cliente|cliente n|id|codigo)$/,
    "legacyRef",
  ],
  [/^(nome|nome completo|cliente|nome do cliente|utente)$/, "fullName"],
  [
    /^(telemovel|telemovel 1|movel|telefone|telefone 1|contacto|telem|tlm)$/,
    "phone",
  ],
  [
    /^(telefone 2|telemovel 2|outro telefone|telefone fixo|fixo|telefone alternativo)$/,
    "phoneAlt",
  ],
  [/^(email|e mail|correio eletronico)$/, "email"],
  [
    /^(nif|contribuinte|n contribuinte|numero contribuinte|nif contribuinte)$/,
    "nif",
  ],
  [
    /^(aniv|aniversario|data de nascimento|data nascimento|nascimento|data nasc)$/,
    "birthDate",
  ],
  [/^(morada|endereco|rua)$/, "billingAddress"],
  [/^(codigo postal|cod postal|cp)$/, "postalCode"],
  [/^(localidade|cidade|concelho)$/, "city"],
  [/^(sexo|genero)$/, "sex"],
  [/^(profissao|ocupacao)$/, "profession"],
  [/^(como nos conheceu|origem|fonte)$/, "source"],
  [/^ultima marcacao dias$/, "lastVisitDays"],
  [/^(ultima marcacao|ultima visita|ultima consulta)$/, "lastVisitDate"],
];

/** O que é cada coluna, pelo nome (cada campo só numa coluna; o resto "Não importar"). */
export function guessMapping(headers: string[]): ImportField[] {
  const used = new Set<ImportField>();
  return headers.map((h) => {
    const n = normalizeHeader(h);
    const hit = HEADER_GUESSES.find(([re, f]) => re.test(n) && !used.has(f));
    if (!hit) return "ignore";
    used.add(hit[1]);
    return hit[1];
  });
}

/**
 * Data escrita à portuguesa (31/12/1980, 31-12-1980), em ISO (1980-12-31) ou n.º de
 * série do Excel (29586). Devolve "AAAA-MM-DD", "partial" (só dia e mês) ou null.
 */
export function parseImportDate(
  raw: string,
  today: string,
): string | "partial" | null {
  const s = raw.trim();
  if (!s) return null;
  let y: number, m: number, d: number;
  let match: RegExpExecArray | null;
  if ((match = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ T].*)?$/.exec(s))) {
    [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  } else if (
    (match = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})(?:[ T].*)?$/.exec(s))
  ) {
    [d, m, y] = [Number(match[1]), Number(match[2]), Number(match[3])];
    if (match[3].length === 2) {
      const yy = Number(today.slice(2, 4));
      y += y <= yy ? 2000 : 1900;
    }
  } else if (/^\d{1,2}[-/.]\d{1,2}$/.test(s)) {
    return "partial";
  } else if (/^\d{4,5}(\.\d+)?$/.test(s)) {
    // N.º de série do Excel: dias desde 30/12/1899.
    const date = new Date(
      Date.UTC(1899, 11, 30) + Math.floor(Number(s)) * 86400000,
    );
    return date.toISOString().slice(0, 10);
  } else return null;
  const iso = `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const check = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(check.getTime()) &&
    check.toISOString().slice(0, 10) === iso
    ? iso
    : null;
}

function addDays(key: string, days: number): string {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function parseSex(raw: string): "female" | "male" | null | "invalid" {
  const n = normalizeHeader(raw);
  if (!n) return null;
  if (/^(f|fem|feminino|mulher)$/.test(n)) return "female";
  if (/^(m|masc|masculino|homem)$/.test(n)) return "male";
  return "invalid";
}

const FORM_FIELD: Partial<Record<ImportField, keyof ClientFormInput>> = {
  legacyRef: "legacyRef",
  fullName: "fullName",
  phone: "phone",
  phoneAlt: "phoneAlt",
  email: "email",
  nif: "nif",
  birthDate: "birthDate",
  billingAddress: "billingAddress",
  postalCode: "postalCode",
  city: "city",
  profession: "profession",
  source: "source",
};

/**
 * Valida todas as linhas (a 1.ª é o cabeçalho). `exportDate` = dia em que o ficheiro foi
 * exportado (para "Última marcação (dias)"); `today` = hoje em Lisboa.
 */
export function buildImport(
  table: Table,
  mapping: ImportField[],
  exportDate: string,
  today: string,
): ImportPreview {
  const rows: ImportRow[] = [];
  const lines: number[] = [];
  const problems: ImportProblem[] = [];
  let rejected = 0;

  table.slice(1).forEach((cells, i) => {
    const line = i + 2;
    const form = emptyClientForm();
    const raw: Partial<Record<ImportField, string>> = {};
    mapping.forEach((field, col) => {
      if (field === "ignore") return;
      const v = (cells[col] ?? "").trim();
      if (v) raw[field] = v;
    });
    const problem = (
      field: ImportField,
      message: string,
      rejectedRow = false,
    ) =>
      problems.push({
        line,
        field,
        value: raw[field] ?? "",
        message,
        ...(rejectedRow ? { rejected: true } : {}),
      });

    for (const [field, formField] of Object.entries(FORM_FIELD) as [
      ImportField,
      keyof ClientFormInput,
    ][]) {
      if (raw[field]) form[formField] = raw[field];
    }

    // "3840-123 Vagos" numa só coluna → código postal + localidade.
    const postal = /^(\d{4})\s*-?\s*(\d{3})\s*(.*)$/.exec(form.postalCode);
    if (postal) {
      form.postalCode = `${postal[1]}-${postal[2]}`;
      if (!form.city && postal[3]) form.city = postal[3];
    }
    // NIF/telefones vindos do Excel como número com casas decimais ("912345678.0").
    for (const f of ["nif", "phone", "phoneAlt", "legacyRef"] as const)
      form[f] = form[f].replace(/\.0+$/, "");

    if (raw.birthDate) {
      const birth = parseImportDate(raw.birthDate, today);
      if (birth === "partial") {
        problem(
          "birthDate",
          "Só dia e mês: a data de nascimento fica por preencher.",
        );
        form.birthDate = "";
      } else if (!birth) {
        problem("birthDate", "Data que não percebi: fica por preencher.");
        form.birthDate = "";
      } else form.birthDate = birth;
    }

    let sex: "female" | "male" | null = null;
    if (raw.sex) {
      const s = parseSex(raw.sex);
      if (s === "invalid")
        problem("sex", "Sexo que não percebi: fica por preencher.");
      else sex = s;
    }

    let lastVisit: string | null = null;
    if (raw.lastVisitDays) {
      const n = Number(raw.lastVisitDays.replace(",", "."));
      if (Number.isFinite(n) && n >= 0 && n < 20000)
        lastVisit = addDays(exportDate, -Math.round(n));
      else if (!/^[-—]+$/.test(raw.lastVisitDays))
        problem(
          "lastVisitDays",
          "N.º de dias que não percebi: fica sem última marcação.",
        );
    }
    if (!lastVisit && raw.lastVisitDate) {
      const d = parseImportDate(raw.lastVisitDate, today);
      if (d && d !== "partial" && d <= today) lastVisit = d;
      else
        problem(
          "lastVisitDate",
          "Data que não percebi: fica sem última marcação.",
        );
    }
    if (lastVisit && (lastVisit > today || lastVisit < "1990-01-01"))
      lastVisit = null;

    let parsed = parseClientForm(form, today);
    if (!parsed.ok && !parsed.errors.fullName) {
      // Campo inválido → fica vazio (o resto da ficha entra) e vai para a lista.
      for (const [formField, message] of Object.entries(parsed.errors)) {
        const field = (Object.entries(FORM_FIELD).find(
          ([, f]) => f === formField,
        )?.[0] ?? "ignore") as ImportField;
        problem(field, `${message} Fica por preencher.`);
        form[formField as keyof ClientFormInput] = "";
      }
      parsed = parseClientForm(form, today);
    }
    if (!parsed.ok) {
      problem(
        "fullName",
        raw.fullName
          ? "Nome demasiado curto ou comprido: a linha não entra."
          : "Sem nome: a linha não entra.",
        true,
      );
      rejected++;
      return;
    }
    const r = parsed.row;
    rows.push({
      full_name: r.full_name,
      phone_e164: r.phone_e164,
      phone_alt_e164:
        r.phone_alt_e164 === r.phone_e164 ? null : r.phone_alt_e164,
      email: r.email,
      nif: r.nif,
      birth_date: r.birth_date,
      legacy_ref: r.legacy_ref,
      billing_address: r.billing_address,
      postal_code: r.postal_code,
      city: r.city,
      source: r.source,
      sex,
      profession: r.profession,
      legacy_last_visit: lastVisit,
    });
    lines.push(line);
  });

  return {
    rows,
    lines,
    problems,
    rejected,
    duplicates: findDuplicates(rows, lines),
  };
}

/** Grupos de fichas do ficheiro com o mesmo telemóvel, email ou NIF. */
export function findDuplicates(
  rows: ImportRow[],
  lines: number[],
): DuplicateGroup[] {
  const groups: DuplicateGroup[] = [];
  const keys: [DuplicateGroup["kind"], (r: ImportRow) => string | null][] = [
    ["phone", (r) => r.phone_e164],
    ["email", (r) => r.email],
    ["nif", (r) => r.nif],
  ];
  for (const [kind, key] of keys) {
    const by = new Map<string, number[]>();
    rows.forEach((r, i) => {
      const k = key(r);
      if (k) by.set(k, [...(by.get(k) ?? []), lines[i]]);
    });
    for (const ls of by.values())
      if (ls.length > 1) groups.push({ kind, lines: ls });
  }
  return groups;
}

/** Fichas cujo n.º do Zappy aparece mais de uma vez no ficheiro (fica só a 1.ª). */
export function repeatedRefs(rows: ImportRow[]): Set<string> {
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const r of rows) {
    if (!r.legacy_ref) continue;
    if (seen.has(r.legacy_ref)) repeated.add(r.legacy_ref);
    seen.add(r.legacy_ref);
  }
  return repeated;
}

export const DUPLICATE_LABELS: Record<DuplicateGroup["kind"], string> = {
  phone: "mesmo telemóvel",
  email: "mesmo email",
  nif: "mesmo NIF",
};

/** Divide em bocados de até `size` (a BD aceita 500 de cada vez). */
export function chunks<T>(items: T[], size = 500): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size)
    out.push(items.slice(i, i + size));
  return out;
}
