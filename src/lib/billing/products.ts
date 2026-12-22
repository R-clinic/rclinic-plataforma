/**
 * Produtos vendidos na receção (cremes, ligaduras, bolas…): validação do formulário e
 * estado do stock. O IVA escolhe-se sempre em cada produto (taxa ou isenção com o código
 * da AT): os produtos não são serviços de saúde e a regra é do contabilista (dúvida 35).
 */
import { formatCentsInput, parseEurosToCents } from "@/lib/money";

/** Taxas de IVA em Portugal continental. */
export const VAT_RATES = [23, 13, 6] as const;

/** Escolha do IVA no formulário: "23", "13", "6" ou um código de isenção ("M07"). */
export const VAT_CHOICES: { value: string; label: string }[] = [
  { value: "", label: "Escolher…" },
  { value: "23", label: "IVA 23 %" },
  { value: "13", label: "IVA 13 %" },
  { value: "6", label: "IVA 6 %" },
  { value: "M07", label: "Isento — M07 (art. 9.º do CIVA)" },
];

export type Product = {
  id: string;
  name: string;
  reference: string | null;
  price_cents: number;
  vat_percent: number | null;
  exemption_code: string | null;
  min_stock: number;
  is_active: boolean;
  stock: number;
  last_move_at: string | null;
};

export type ProductInput = {
  name: string;
  reference: string;
  price: string;
  vat: string;
  minStock: string;
  isActive: boolean;
};

export function productDraft(p?: Product): ProductInput {
  return p
    ? {
        name: p.name,
        reference: p.reference ?? "",
        price: formatCentsInput(p.price_cents),
        vat: p.vat_percent ? String(p.vat_percent) : (p.exemption_code ?? ""),
        minStock: String(p.min_stock),
        isActive: p.is_active,
      }
    : {
        name: "",
        reference: "",
        price: "",
        vat: "",
        minStock: "0",
        isActive: true,
      };
}

export function vatLabel(p: {
  vat_percent: number | null;
  exemption_code: string | null;
}): string {
  return p.vat_percent
    ? `IVA ${p.vat_percent} %`
    : `Isento (${p.exemption_code ?? "?"})`;
}

export function parseProduct(v: ProductInput):
  | {
      ok: true;
      row: {
        name: string;
        reference: string | null;
        price_cents: number;
        vat_percent: number | null;
        exemption_code: string | null;
        min_stock: number;
        is_active: boolean;
      };
    }
  | { ok: false; message: string } {
  const name = v.name.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 120)
    return { ok: false, message: "Escreve o nome do produto." };
  const reference = v.reference.trim();
  if (reference.length > 40)
    return { ok: false, message: "A referência tem no máximo 40 caracteres." };
  const price = parseEurosToCents(v.price);
  if (price === null || price < 1 || price > 1_000_000)
    return {
      ok: false,
      message: "Preço de venda em euros, com IVA se houver (ex.: 12,50).",
    };
  const vat = v.vat.trim().toUpperCase();
  const rate = (VAT_RATES as readonly number[]).includes(Number(vat))
    ? Number(vat)
    : null;
  const code = /^M\d{2}$/.test(vat) ? vat : null;
  if (!rate && !code)
    return {
      ok: false,
      message:
        "Escolhe o IVA do produto (taxa ou isenção): pergunta ao contabilista se tiveres dúvidas.",
    };
  const min = v.minStock.trim() === "" ? 0 : Number(v.minStock.trim());
  if (!Number.isInteger(min) || min < 0 || min > 100_000)
    return {
      ok: false,
      message: "Stock mínimo: um número inteiro (0 ou mais).",
    };
  return {
    ok: true,
    row: {
      name,
      reference: reference || null,
      price_cents: price,
      vat_percent: rate,
      exemption_code: code,
      min_stock: min,
      is_active: v.isActive,
    },
  };
}

export type StockMoveInput = {
  kind: "in" | "adjust";
  qty: string;
  cost: string;
  reason: string;
};

export function parseStockMove(v: StockMoveInput):
  | {
      ok: true;
      kind: "in" | "adjust";
      qty: number;
      unitCostCents: number | null;
      reason: string | null;
    }
  | { ok: false; message: string } {
  const raw = v.qty.trim().replace(/^\+/, "").replace("−", "-");
  const qty = /^-?\d{1,6}$/.test(raw) ? Number(raw) : NaN;
  if (v.kind === "in") {
    if (!Number.isInteger(qty) || qty < 1)
      return { ok: false, message: "Quantas unidades entraram (1 ou mais)." };
    let cost: number | null = null;
    if (v.cost.trim()) {
      cost = parseEurosToCents(v.cost);
      if (cost === null || cost < 0)
        return {
          ok: false,
          message: "Custo de cada unidade em euros (ex.: 6,00), ou vazio.",
        };
    }
    return { ok: true, kind: "in", qty, unitCostCents: cost, reason: null };
  }
  if (!Number.isInteger(qty) || qty === 0)
    return {
      ok: false,
      message: "Acerto: unidades a mais (ex.: 2) ou a menos (ex.: -1).",
    };
  const reason = v.reason.trim();
  if (reason.length < 3 || reason.length > 200)
    return {
      ok: false,
      message: "Escreve o motivo do acerto (ex.: contagem, partiu-se).",
    };
  return { ok: true, kind: "adjust", qty, unitCostCents: null, reason };
}

export type StockState = "negative" | "low" | "ok";

/** Negativo = vendeu-se mais do que estava registado (conferir); baixo = no mínimo ou abaixo. */
export function stockState(stock: number, minStock: number): StockState {
  if (stock < 0) return "negative";
  if (stock <= minStock) return "low";
  return "ok";
}

export const STOCK_STATE_LABEL: Record<StockState, string> = {
  negative: "Conferir stock",
  low: "Pouco stock",
  ok: "Em stock",
};
