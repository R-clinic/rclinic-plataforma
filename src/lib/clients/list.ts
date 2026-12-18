/**
 * Lista de clientes (como no Zappy): filtros, idade, estado e exportação.
 * Regras do estado (na BD, `clients_overview`):
 *   Potencial — nunca veio; Ativo — veio nos últimos 6 meses ou tem algo marcado;
 *   Perdido — a última vinda foi há mais de 6 meses e não tem nada marcado.
 */

import { ageOn as ageFrom } from "./form";

export const CLIENT_STATUSES = ["active", "lost", "potential"] as const;
export type ClientStatus = (typeof CLIENT_STATUSES)[number];

export const CLIENT_STATUS_LABELS: Record<ClientStatus, string> = {
  active: "Ativo",
  lost: "Perdido",
  potential: "Potencial",
};

/** Cores da etiqueta do estado (lista, ficha e pesquisa do topo). */
export const CLIENT_STATUS_STYLE: Record<ClientStatus, string> = {
  active: "bg-[#e7f3ec] text-[#1d5b3a]",
  lost: "bg-[#fbecea] text-[#8a2a1f]",
  potential: "bg-[#f1f4f8] text-[#083050]",
};

/** Explicação curta de cada estado (aparece por baixo dos filtros). */
export const CLIENT_STATUS_HINTS: Record<ClientStatus, string> = {
  active: "veio nos últimos 6 meses ou tem alguma coisa marcada",
  lost: "não vem há mais de 6 meses e não tem nada marcado",
  potential: "ainda não veio a nenhuma consulta nem aula",
};

const STATUS_SLUGS: Record<string, ClientStatus> = {
  ativos: "active",
  perdidos: "lost",
  potenciais: "potential",
};
const SLUG_OF: Record<ClientStatus, string> = {
  active: "ativos",
  lost: "perdidos",
  potential: "potenciais",
};

export const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

export type ClientListFilters = {
  q: string;
  inactive: boolean;
  status: ClientStatus | null;
  letter: string | null;
  birthdays: boolean;
  page: number;
};

type Params = Record<string, string | string[] | undefined>;

function one(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

/** Lê os filtros do endereço (`/clientes?q=…&estado=…&letra=…&anos=1&p=…`). */
export function parseClientFilters(sp: Params): ClientListFilters {
  const estado = one(sp.estado);
  const letter = one(sp.letra).toUpperCase();
  return {
    q: one(sp.q).trim().slice(0, 60),
    inactive: estado === "inativos",
    status: STATUS_SLUGS[estado] ?? null,
    letter: LETTERS.includes(letter) ? letter : null,
    birthdays: one(sp.anos) === "1",
    page: Math.max(1, Math.min(1000, Math.trunc(Number(one(sp.p))) || 1)),
  };
}

/** Endereço da lista com os filtros dados (página volta à 1 se não for dada). */
export function clientListHref(
  f: ClientListFilters,
  change: Partial<ClientListFilters> = {},
  base = "/clientes",
): string {
  const n = { ...f, page: 1, ...change };
  const u = new URLSearchParams();
  if (n.q) u.set("q", n.q);
  if (n.inactive) u.set("estado", "inativos");
  else if (n.status) u.set("estado", SLUG_OF[n.status]);
  if (n.letter) u.set("letra", n.letter);
  if (n.birthdays) u.set("anos", "1");
  if (n.page > 1) u.set("p", String(n.page));
  const s = u.toString();
  return s ? `${base}?${s}` : base;
}

/** Idade em anos completos num dia (`AAAA-MM-DD`); null sem data de nascimento. */
export function ageOn(birthDate: string | null, today: string): number | null {
  if (!birthDate) return null;
  const age = ageFrom(birthDate, today);
  return Number.isFinite(age) && age >= 0 ? age : null;
}

/** Faz anos hoje? (29 de fevereiro conta a 28 nos anos comuns.) */
export function isBirthday(birthDate: string | null, today: string): boolean {
  if (!birthDate) return false;
  const [, bm, bd] = birthDate.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  const leap = (ty % 4 === 0 && ty % 100 !== 0) || ty % 400 === 0;
  if (bm === 2 && bd === 29 && !leap) return tm === 2 && td === 28;
  return bm === tm && bd === td;
}

export type ClientExportRow = {
  name: string;
  nif: string | null;
  legacyRef: string | null;
  birthDate: string | null; // AAAA-MM-DD
  phone: string | null;
  email: string | null;
  status: ClientStatus;
  lastVisit: string | null; // já formatada
  nextVisit: string | null; // já formatada
};

function csvCell(v: string | number | null) {
  const s = v == null ? "" : String(v);
  // Evitar fórmulas no Excel (=, +, -, @ no início) e partir células com ";".
  const formula = /^[=+\-@\t\r]/.test(s) && !/^\+?[\d ]+$/.test(s);
  const safe = formula ? `'${s}` : s;
  return /[;"\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** "+351 912 345 678": com espaços o Excel não o transforma num número. */
export function phoneForCsv(e164: string | null): string | null {
  if (!e164) return null;
  const pt = /^\+351(\d{3})(\d{3})(\d{3})$/.exec(e164);
  return pt ? `+351 ${pt[1]} ${pt[2]} ${pt[3]}` : e164;
}

/** CSV para o Excel (separador ";"). Contactos só se a pessoa os pode ver. */
export function clientsCsv(
  rows: ClientExportRow[],
  withContacts: boolean,
  today: string,
): string {
  const head = [
    "Nome",
    "NIF",
    "N.º Zappy",
    "Data de nascimento",
    "Idade",
    ...(withContacts ? ["Telemóvel", "Email"] : []),
    "Estado",
    "Última vez",
    "Próxima marcação",
  ];
  const lines = rows.map((r) => [
    r.name,
    r.nif,
    r.legacyRef,
    r.birthDate ? r.birthDate.split("-").reverse().join("/") : null,
    ageOn(r.birthDate, today),
    ...(withContacts ? [phoneForCsv(r.phone), r.email] : []),
    CLIENT_STATUS_LABELS[r.status],
    r.lastVisit,
    r.nextVisit,
  ]);
  return [head, ...lines].map((l) => l.map(csvCell).join(";")).join("\r\n");
}

/** Há quanto tempo veio ("hoje", "ontem", "há 6 dias", "há 3 meses", "há 2 anos"). */
export function sinceLabel(dayKey: string, today: string): string {
  const ms = (k: string) => {
    const [y, m, d] = k.slice(0, 10).split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  const days = Math.round((ms(today) - ms(dayKey)) / 86_400_000);
  if (days <= 0) return "hoje";
  if (days === 1) return "ontem";
  if (days < 60) return `há ${days} dias`;
  const months = Math.floor(days / 30.44);
  if (months < 24) return `há ${months} meses`;
  return `há ${Math.floor(days / 365.25)} anos`;
}
