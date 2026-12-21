import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { FinanceData } from "./finance";

/** Receita, despesas e atividade por mês (a BD só responde a quem tem `finance.manage`). */
export async function loadFinance(
  from: string,
  to: string,
): Promise<FinanceData> {
  const supabase = await createClient();
  await supabase.rpc("expenses_sync");
  const { data, error } = await supabase.rpc("report_finance", {
    p_from: from,
    p_to: to,
  });
  if (error) throw new Error(`Erro ao ler o financeiro: ${error.code ?? ""}`);
  return data as unknown as FinanceData;
}

export type ExpenseItem = {
  id: string;
  date: string;
  category: string;
  description: string;
  amountCents: number;
  note: string | null;
  source: "manual" | "recurring" | "import";
  voidedAt: string | null;
  voidReason: string | null;
};

export type RecurringItem = {
  id: string;
  category: string;
  description: string;
  amountCents: number;
  day: number;
  startsOn: string;
  endsOn: string | null;
};

export type ExpenseImportItem = {
  id: string;
  createdAt: string;
  rows: number;
  totalCents: number;
  months: string[];
  replaced: number;
};

/** Despesas de um mês ("AAAA-MM-01"), despesas fixas e as últimas importações. */
export async function loadExpenses(month: string) {
  const supabase = await createClient();
  await supabase.rpc("expenses_sync");
  const [exp, rec, imp] = await Promise.all([
    supabase
      .from("expenses")
      .select(
        "id, expense_date, category, description, amount_cents, note, source, voided_at, void_reason",
      )
      .eq("month", month)
      .order("expense_date")
      .order("created_at"),
    supabase
      .from("expense_recurring")
      .select(
        "id, category, description, amount_cents, day, starts_on, ends_on",
      )
      .order("starts_on", { ascending: false }),
    supabase
      .from("expense_imports")
      .select("id, created_at, rows_count, total_cents, months, replaced")
      .order("created_at", { ascending: false })
      .limit(5),
  ]);
  if (exp.error || rec.error || imp.error)
    throw new Error("Erro ao ler as despesas.");
  const expenses: ExpenseItem[] = exp.data.map((e) => ({
    id: e.id,
    date: e.expense_date,
    category: e.category,
    description: e.description,
    amountCents: e.amount_cents,
    note: e.note,
    source: e.source as ExpenseItem["source"],
    voidedAt: e.voided_at,
    voidReason: e.void_reason,
  }));
  const recurring: RecurringItem[] = rec.data.map((r) => ({
    id: r.id,
    category: r.category,
    description: r.description,
    amountCents: r.amount_cents,
    day: r.day,
    startsOn: r.starts_on,
    endsOn: r.ends_on,
  }));
  const imports: ExpenseImportItem[] = imp.data.map((i) => ({
    id: i.id,
    createdAt: i.created_at,
    rows: i.rows_count,
    totalCents: Number(i.total_cents),
    months: i.months,
    replaced: i.replaced,
  }));
  return { expenses, recurring, imports };
}
