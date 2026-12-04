/**
 * Artigos do Pilates (preçário) e proposta de mensalidade a partir dos lugares fixos.
 * Regras puras, partilhadas entre servidor e ecrãs.
 *
 * Regras do Rodrigo: mensalidade = n.º de lugares fixos × semana, com o preço da tabela;
 * preço diferente só com motivo ("preço especial"). Isenção de IVA pelo artigo 9.º do
 * CIVA (confirmada pelo contabilista); os campos de IVA chegam com a Moloni.
 */
import { parseEurosToCents } from "@/lib/money";
import { formatMonth } from "@/lib/time/lisbon";
import type { PaymentKind } from "./labels";

export type PilatesProductKind = "monthly" | "single" | "trial" | "adjustment";

export const PRODUCT_KINDS: PilatesProductKind[] = [
  "monthly",
  "single",
  "trial",
  "adjustment",
];

export const PRODUCT_KIND_LABEL: Record<PilatesProductKind, string> = {
  monthly: "Mensalidade",
  single: "Aula avulsa",
  trial: "Aula experimental",
  adjustment: "Acerto anual",
};

export type PilatesProduct = {
  id: string;
  kind: PilatesProductKind;
  classesPerWeek: number | null;
  name: string;
  /** null só no acerto anual (valor calculado). */
  priceCents: number | null;
  isActive: boolean;
  sort: number;
};

/** Tipo de pagamento que cada artigo regista. */
export function paymentKindFor(kind: PilatesProductKind): PaymentKind {
  if (kind === "monthly") return "pilates_monthly";
  if (kind === "adjustment") return "pilates_adjustment";
  return "pilates_single";
}

/** Nome por omissão de uma mensalidade nova ("Mensalidade 2×/semana"). */
export const monthlyName = (n: number) => `Mensalidade ${n}×/semana`;

/**
 * Como a Caixa mostra um pagamento: o artigo e, nas mensalidades, o mês
 * ("Mensalidade 2×/semana · dezembro de 2026"). Sem artigo, o tipo.
 */
export function paymentItemLabel(
  p: { item_name?: string | null; period_month?: string | null },
  fallback: string,
): string {
  if (!p.item_name) return fallback;
  return p.period_month
    ? `${p.item_name} · ${formatMonth(p.period_month)}`
    : p.item_name;
}

export type ProductInput = {
  kind: string;
  classesPerWeek: string;
  name: string;
  price: string;
  isActive: boolean;
};

export function parseProduct(v: ProductInput):
  | {
      ok: true;
      row: {
        kind: PilatesProductKind;
        classes_per_week: number | null;
        name: string;
        price_cents: number | null;
        is_active: boolean;
      };
    }
  | { ok: false; message: string } {
  const kind = v.kind as PilatesProductKind;
  if (!PRODUCT_KINDS.includes(kind))
    return { ok: false, message: "Escolhe o tipo de artigo." };
  let cpw: number | null = null;
  if (kind === "monthly") {
    cpw = /^\d$/.test(v.classesPerWeek.trim()) ? Number(v.classesPerWeek) : NaN;
    if (!(cpw >= 1 && cpw <= 5))
      return { ok: false, message: "Vezes por semana: de 1 a 5." };
  }
  const name = v.name.trim() || (cpw ? monthlyName(cpw) : "");
  if (name.length < 2 || name.length > 100)
    return { ok: false, message: "Escreve o nome do artigo." };
  let price: number | null = null;
  if (v.price.trim() || kind !== "adjustment") {
    price = parseEurosToCents(v.price);
    if (price === null)
      return { ok: false, message: "Preço inválido (ex.: 40,00)." };
  }
  return {
    ok: true,
    row: {
      kind,
      classes_per_week: cpw,
      name,
      price_cents: price,
      is_active: v.isActive,
    },
  };
}

/** Proposta da base de dados (`pilates_plan_check`). */
export type PlanSuggestion = {
  clientId: string;
  clientName: string;
  spots: number;
  planId: string | null;
  planClasses: number | null;
  planPriceCents: number | null;
  planEndsOn: string | null;
  productId: string | null;
  productName: string | null;
  productPriceCents: number | null;
  suggestFrom: string | null;
  action: "none" | "create" | "change" | "end";
};

/** Texto da proposta para a receção (null = nada a propor). */
export function suggestionText(s: PlanSuggestion): string | null {
  const vezes = (n: number) =>
    `${n} ${n === 1 ? "lugar fixo" : "lugares fixos"}`;
  if (s.action === "change" || s.action === "create") {
    if (!s.productId)
      return `${s.clientName} tem ${vezes(s.spots)}, mas não há "${monthlyName(s.spots)}" no preçário (Definições → Preçário → Pilates).`;
    return s.action === "change"
      ? `${s.clientName} passa a ter ${vezes(s.spots)}. Mudar a mensalidade de ${s.planClasses}×/semana para ${s.productName}?`
      : `${s.clientName} tem ${vezes(s.spots)} e não tem mensalidade. Criar ${s.productName}?`;
  }
  if (s.action === "end")
    return `${s.clientName} já não tem lugares fixos. Terminar a mensalidade?`;
  return null;
}

/** Preço diferente da tabela precisa de motivo. */
export function needsReason(priceText: string, tableCents: number | null) {
  const c = parseEurosToCents(priceText);
  return c !== null && tableCents !== null && c !== tableCents;
}
