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
    if (debt && (l.kind === "service" || l.kind === "other"))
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
    else {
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
