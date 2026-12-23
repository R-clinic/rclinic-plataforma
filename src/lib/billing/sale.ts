/**
 * Venda rápida a partir da agenda (como a "Caixa" do Zappy): regras puras da janela.
 * O valor final e as regras de dinheiro são sempre confirmados na base de dados
 * (`sale_checkout`); aqui só se prepara e valida o que a receção escreveu.
 */
import { formatCentsInput, parseEurosToCents } from "@/lib/money";
import type { PaymentMethod } from "@/lib/pilates/labels";

export type SaleContext = {
  client: {
    id: string;
    name: string;
    nif: string | null;
    /** NIF válido que vai na fatura (null = consumidor final). */
    invoice_nif: string | null;
    has_email: boolean;
  };
  /** «Tem seguro: Médis» (lido à parte pela app; vazio = nenhum). */
  insurance?: string;
  due: {
    id: string;
    starts_at: string;
    status: string;
    service: string;
    due_cents: number;
  }[];
  services: {
    id: string;
    name: string;
    discipline: string;
    price_cents: number;
  }[];
  packs: { id: string; name: string; sessions: number; price_cents: number }[];
  /** Produtos ativos com o stock (pode faltar em contextos antigos). */
  products?: {
    id: string;
    name: string;
    price_cents: number;
    stock: number;
    vat_percent?: number | null;
  }[];
  debt_cents: number;
  invoicing: {
    enabled: boolean;
    auto_issue: boolean;
    final_consumer_max_cents: number;
  } | null;
};

/** Linha da venda como está na janela (valor ainda em texto, como foi escrito). */
export type SaleLine =
  | {
      key: string;
      kind: "appointment";
      id: string;
      label: string;
      max: number;
      amount: string;
    }
  | { key: string; kind: "service"; id: string; label: string; amount: string }
  | {
      key: string;
      kind: "pack";
      id: string;
      label: string;
      max: number;
      amount: string;
    }
  | {
      key: string;
      kind: "product";
      id: string;
      label: string;
      /** Preço de uma unidade. */
      unit: number;
      qty: string;
      stock: number;
      amount: string;
    }
  | { key: string; kind: "other"; label: string; amount: string };

export type SaleMethod = PaymentMethod | "debt";

/** Formas de pagamento da janela, pela ordem do Zappy (Dívida à parte). */
export const SALE_METHODS: { id: SaleMethod; label: string }[] = [
  { id: "cash", label: "Dinheiro" },
  { id: "mbway", label: "MB WAY" },
  { id: "card", label: "Multibanco / cartão" },
  { id: "transfer", label: "Transferência" },
  { id: "debt", label: "Fica em dívida" },
];

let seq = 0;
const nextKey = () => `l${++seq}`;

export function appointmentLine(
  d: SaleContext["due"][number],
  when: string,
): SaleLine {
  return {
    key: nextKey(),
    kind: "appointment",
    id: d.id,
    label: `${d.service} · ${when}`,
    max: d.due_cents,
    amount: formatCentsInput(d.due_cents),
  };
}

export function serviceLine(s: SaleContext["services"][number]): SaleLine {
  return {
    key: nextKey(),
    kind: "service",
    id: s.id,
    label: s.name,
    amount: formatCentsInput(s.price_cents),
  };
}

export function packLine(p: SaleContext["packs"][number]): SaleLine {
  return {
    key: nextKey(),
    kind: "pack",
    id: p.id,
    label: `${p.name} (${p.sessions} ${p.sessions === 1 ? "sessão" : "sessões"})`,
    max: p.price_cents,
    amount: formatCentsInput(p.price_cents),
  };
}

export function productLine(
  p: NonNullable<SaleContext["products"]>[number],
): SaleLine {
  return {
    key: nextKey(),
    kind: "product",
    id: p.id,
    label: p.name,
    unit: p.price_cents,
    qty: "1",
    stock: p.stock,
    amount: formatCentsInput(p.price_cents),
  };
}

/** Quantidade escrita na linha (1–99) ou null. */
export function parseQty(v: string): number | null {
  const t = v.trim();
  if (!/^\d{1,2}$/.test(t)) return null;
  const n = Number(t);
  return n >= 1 && n <= 99 ? n : null;
}

/** Mudar a quantidade atualiza o valor (preço × quantidade). */
export function withQty(l: SaleLine, qty: string): SaleLine {
  if (l.kind !== "product") return l;
  const n = parseQty(qty);
  return {
    ...l,
    qty,
    amount: n ? formatCentsInput(l.unit * n) : l.amount,
  };
}

/** Aviso quando a venda deixa o produto sem stock (vende-se na mesma). */
export function stockWarning(l: SaleLine): string | null {
  if (l.kind !== "product") return null;
  const n = parseQty(l.qty) ?? 1;
  if (l.stock - n >= 0) return null;
  return l.stock <= 0
    ? "Sem stock registado: a venda faz-se na mesma (conferir o stock)."
    : `Só há ${l.stock} em stock: a venda faz-se na mesma (conferir o stock).`;
}

export function otherLine(): SaleLine {
  return { key: nextKey(), kind: "other", label: "", amount: "" };
}

/** Total em cêntimos (linhas com valor por preencher contam 0). */
export function saleTotal(lines: SaleLine[]): number {
  return lines.reduce((t, l) => t + (parseEurosToCents(l.amount) ?? 0), 0);
}

export type CheckoutLine =
  | { kind: "appointment"; appointment_id: string; amount_cents: number }
  | { kind: "service"; service_id: string; amount_cents: number }
  | { kind: "pack"; pack_type_id: string; amount_cents: number }
  | {
      kind: "product";
      product_id: string;
      quantity: number;
      amount_cents: number;
    }
  | { kind: "other"; note: string; amount_cents: number };

/**
 * Valida a venda e devolve as linhas para a base de dados, ou a primeira mensagem de erro.
 * Em dívida só entram marcações e packs (o valor não conta).
 */
export function buildCheckout(
  lines: SaleLine[],
  method: SaleMethod,
): { ok: true; lines: CheckoutLine[] } | { ok: false; message: string } {
  if (!lines.length)
    return { ok: false, message: "Junta pelo menos uma linha à venda." };
  if (lines.length > 20)
    return { ok: false, message: "Máximo 20 linhas por venda." };
  const debt = method === "debt";
  const out: CheckoutLine[] = [];
  for (const l of lines) {
    if (
      debt &&
      (l.kind === "service" || l.kind === "other" || l.kind === "product")
    )
      return {
        ok: false,
        message: "Só marcações e packs podem ficar em dívida.",
      };
    const cents = parseEurosToCents(l.amount);
    if (!debt && (cents === null || cents < 1))
      return {
        ok: false,
        message: `Valor em euros em «${l.label || "Outro"}» (ex.: 30,00).`,
      };
    const amount = cents ?? 0;
    if (
      !debt &&
      (l.kind === "appointment" || l.kind === "pack") &&
      amount > l.max
    )
      return {
        ok: false,
        message:
          l.kind === "appointment"
            ? `«${l.label}»: falta pagar só ${formatCentsInput(l.max)} €.`
            : `«${l.label}»: o pack custa ${formatCentsInput(l.max)} €.`,
      };
    if (l.kind === "appointment")
      out.push({
        kind: "appointment",
        appointment_id: l.id,
        amount_cents: amount,
      });
    else if (l.kind === "service")
      out.push({ kind: "service", service_id: l.id, amount_cents: amount });
    else if (l.kind === "pack")
      out.push({ kind: "pack", pack_type_id: l.id, amount_cents: amount });
    else if (l.kind === "product") {
      const qty = parseQty(l.qty);
      if (!qty)
        return { ok: false, message: `«${l.label}»: quantidade de 1 a 99.` };
      if (amount > l.unit * qty)
        return {
          ok: false,
          message: `«${l.label}»: ${qty} × ${formatCentsInput(l.unit)} € = ${formatCentsInput(l.unit * qty)} € no máximo.`,
        };
      out.push({
        kind: "product",
        product_id: l.id,
        quantity: qty,
        amount_cents: amount,
      });
    } else {
      const note = l.label.trim();
      if (note.length < 3 || note.length > 200)
        return {
          ok: false,
          message: "Escreve a que se refere a linha «Outro».",
        };
      out.push({ kind: "other", note, amount_cents: amount });
    }
  }
  return { ok: true, lines: out };
}

/** Pode ir como consumidor final? (limite das Definições → Faturação, dúvida 31) */
export function finalConsumerAllowed(
  totalCents: number,
  maxCents: number,
): boolean {
  return totalCents < maxCents;
}

/** Linha guardada de uma venda a meio (como estava escrita). */
export type DraftLine = {
  kind: SaleLine["kind"];
  id?: string;
  label?: string;
  amount: string;
  qty?: string;
};

/** O que se guarda de cada linha ao «Guardar para depois». */
export function draftLines(lines: SaleLine[]): DraftLine[] {
  return lines.map((l) => {
    const base: DraftLine = { kind: l.kind, amount: l.amount.slice(0, 12) };
    if (l.kind === "other") return { ...base, label: l.label.slice(0, 200) };
    if (l.kind === "product")
      return { ...base, id: l.id, qty: l.qty.slice(0, 2) };
    return { ...base, id: l.id };
  });
}

/**
 * Volta a montar a venda guardada com os dados de agora: o que entretanto deixou de existir
 * (marcação já paga, pack ou produto desativado) fica de fora e conta em `dropped`.
 */
export function restoreDraft(
  saved: unknown,
  ctx: SaleContext,
  when: (iso: string) => string,
): { lines: SaleLine[]; dropped: number } {
  const list = Array.isArray(saved) ? (saved as Partial<DraftLine>[]) : [];
  const lines: SaleLine[] = [];
  let dropped = 0;
  for (const d of list) {
    const amount = typeof d?.amount === "string" ? d.amount : "";
    const keep = (l: SaleLine | null) => (l ? lines.push(l) : dropped++);
    if (d?.kind === "other")
      keep({
        ...otherLine(),
        label: String(d.label ?? "").slice(0, 200),
        amount,
      });
    else if (d?.kind === "appointment") {
      const a = ctx.due.find((x) => x.id === d.id);
      keep(a ? { ...appointmentLine(a, when(a.starts_at)), amount } : null);
    } else if (d?.kind === "service") {
      const s = ctx.services.find((x) => x.id === d.id);
      keep(s ? { ...serviceLine(s), amount } : null);
    } else if (d?.kind === "pack") {
      const p = ctx.packs.find((x) => x.id === d.id);
      keep(p ? { ...packLine(p), amount } : null);
    } else if (d?.kind === "product") {
      const p = ctx.products?.find((x) => x.id === d.id);
      keep(
        p ? { ...withQty(productLine(p), String(d.qty ?? "1")), amount } : null,
      );
    } else dropped++;
  }
  return { lines, dropped };
}
