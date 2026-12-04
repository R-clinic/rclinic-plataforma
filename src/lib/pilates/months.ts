/**
 * Mensalidades do Pilates por vários meses: arruma as linhas da BD (`pilates_months_grid`)
 * numa grelha cliente × mês e prepara a escolha dos meses a pagar. Sem BD, testável.
 *
 * Estados de cada mês: pago, em dívida (passou o dia limite sem pagamento),
 * por pagar (ainda não chegou o dia limite) ou sem mensalidade.
 */
import { addMonths } from "@/lib/time/lisbon";

export type MonthStatus = "paid" | "due" | "upcoming";

export const MONTH_STATUS_LABEL: Record<MonthStatus, string> = {
  paid: "Pago",
  due: "Em dívida",
  upcoming: "Por pagar",
};

export type MonthCell = {
  month: string;
  planId: string;
  priceCents: number;
  productName: string;
  paidCents: number | null;
  dueOn: string;
  status: MonthStatus;
};

export type MonthsRow = {
  clientId: string;
  clientName: string;
  cells: Record<string, MonthCell>;
};

type DbRow = {
  client_id: string;
  client_name: string;
  month: string;
  plan_id: string;
  price_cents: number;
  product_name: string;
  paid_cents: number | null;
  due_on: string;
  status: string;
};

/** Os meses (dia 1) a mostrar, a começar em `from` ("2026-10" ou "2026-10-01"). */
export function monthList(from: string, count: number): string[] {
  const first = `${from.slice(0, 7)}-01`;
  return Array.from({ length: count }, (_, i) => addMonths(first, i));
}

/** Uma linha por cliente (pela ordem da BD), com uma célula por mês. */
export function groupMonths(rows: DbRow[]): MonthsRow[] {
  const by = new Map<string, MonthsRow>();
  for (const r of rows) {
    const row = by.get(r.client_id) ?? {
      clientId: r.client_id,
      clientName: r.client_name,
      cells: {},
    };
    row.cells[r.month] = {
      month: r.month,
      planId: r.plan_id,
      priceCents: r.price_cents,
      productName: r.product_name,
      paidCents: r.paid_cents,
      dueOn: r.due_on,
      status: (r.status as MonthStatus) ?? "upcoming",
    };
    by.set(r.client_id, row);
  }
  return [...by.values()];
}

/** Meses que se podem pagar (por ordem) e os que vêm escolhidos: os em dívida, ou o 1.º por pagar. */
export function payableMonths(row: MonthsRow): {
  options: MonthCell[];
  preselected: string[];
} {
  const options = Object.values(row.cells)
    .filter((c) => c.status !== "paid" && c.priceCents > 0)
    .sort((a, b) => a.month.localeCompare(b.month));
  const due = options.filter((c) => c.status === "due").map((c) => c.month);
  return {
    options,
    preselected: due.length ? due : options.slice(0, 1).map((c) => c.month),
  };
}

/** Totais da grelha: em dívida (valor e clientes) e pagos. */
export function monthsTotals(rows: MonthsRow[]) {
  let dueCents = 0;
  let paidCents = 0;
  const debtors = new Set<string>();
  for (const r of rows)
    for (const c of Object.values(r.cells)) {
      if (c.status === "due") {
        dueCents += c.priceCents;
        debtors.add(r.clientId);
      }
      if (c.status === "paid") paidCents += c.paidCents ?? 0;
    }
  return { dueCents, paidCents, debtors: debtors.size };
}
