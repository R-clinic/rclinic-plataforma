"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getMyPermissions } from "@/lib/auth/permissions";
import { isUuid } from "@/lib/agenda/booking";
import { isExpenseCategory } from "@/lib/reports/finance";
import { isDateKey } from "@/lib/time/lisbon";

type Result = { ok: boolean; message: string };
const NO_PERMISSION = "Só o administrador pode mudar as despesas.";

async function allowed() {
  return (await getMyPermissions()).has("finance.manage");
}

function dbMessage(hint: string | undefined, fallback: string): string {
  switch (hint) {
    case "expense_date":
      return "A data não é válida.";
    case "expense_category":
      return "Escolha uma categoria.";
    case "expense_amount":
      return "O valor tem de ser maior que zero.";
    case "void_reason":
      return "Escreva o motivo.";
    case "expense_missing":
      return "Esta despesa já não existe ou já foi mudada. Atualize a página.";
    case "import_rows":
      return "Há linhas sem data, categoria, descrição ou valor.";
    default:
      return fallback;
  }
}

export async function addExpense(input: {
  date: string;
  category: string;
  description: string;
  amountCents: number;
  note: string;
  repeat: boolean;
}): Promise<Result> {
  if (!(await allowed())) return { ok: false, message: NO_PERMISSION };
  const description = String(input.description ?? "").trim();
  if (!isDateKey(String(input.date)))
    return { ok: false, message: "A data não é válida." };
  if (!isExpenseCategory(input.category))
    return { ok: false, message: "Escolha uma categoria." };
  if (!description || description.length > 120)
    return { ok: false, message: "Escreva a descrição (até 120 letras)." };
  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0)
    return { ok: false, message: "O valor tem de ser maior que zero." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("expense_add", {
    p_date: input.date,
    p_category: input.category,
    p_description: description,
    p_amount_cents: input.amountCents,
    p_note: input.repeat ? "" : String(input.note ?? "").slice(0, 200),
    p_repeat: Boolean(input.repeat),
  });
  if (error)
    return {
      ok: false,
      message: dbMessage(error.hint, "Não foi possível guardar a despesa."),
    };
  refresh();
  return {
    ok: true,
    message: input.repeat
      ? "Despesa fixa guardada: repete-se todos os meses."
      : "Despesa guardada.",
  };
}

export async function voidExpense(id: string, reason: string): Promise<Result> {
  if (!(await allowed())) return { ok: false, message: NO_PERMISSION };
  if (!isUuid(id)) return { ok: false, message: "Pedido inválido." };
  if (String(reason ?? "").trim().length < 3)
    return { ok: false, message: "Escreva o motivo." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("expense_void", {
    p_id: id,
    p_reason: String(reason).trim().slice(0, 200),
  });
  if (error)
    return {
      ok: false,
      message: dbMessage(error.hint, "Não foi possível anular."),
    };
  refresh();
  return { ok: true, message: "Despesa anulada." };
}

export async function stopRecurring(
  id: string,
  lastMonth: string,
): Promise<Result> {
  if (!(await allowed())) return { ok: false, message: NO_PERMISSION };
  if (!isUuid(id) || !isDateKey(String(lastMonth)))
    return { ok: false, message: "Pedido inválido." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("expense_recurring_stop", {
    p_id: id,
    p_last_month: lastMonth,
  });
  if (error)
    return {
      ok: false,
      message: dbMessage(error.hint, "Não foi possível parar."),
    };
  refresh();
  return { ok: true, message: "Despesa fixa parada." };
}

export async function changeRecurring(
  id: string,
  amountCents: number,
  fromMonth: string,
): Promise<Result> {
  if (!(await allowed())) return { ok: false, message: NO_PERMISSION };
  if (!isUuid(id) || !isDateKey(String(fromMonth)))
    return { ok: false, message: "Pedido inválido." };
  if (!Number.isInteger(amountCents) || amountCents <= 0)
    return { ok: false, message: "O valor tem de ser maior que zero." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("expense_recurring_change", {
    p_id: id,
    p_amount_cents: amountCents,
    p_from: fromMonth,
  });
  if (error)
    return {
      ok: false,
      message: dbMessage(error.hint, "Não foi possível mudar o valor."),
    };
  refresh();
  return { ok: true, message: "Valor mudado a partir desse mês." };
}

export async function importExpenses(
  rows: {
    date: string;
    category: string;
    description: string;
    amountCents: number;
  }[],
  replace: boolean,
): Promise<Result> {
  if (!(await allowed())) return { ok: false, message: NO_PERMISSION };
  if (!Array.isArray(rows) || !rows.length || rows.length > 2000)
    return { ok: false, message: "Escolha entre 1 e 2000 linhas." };
  const clean = rows.map((r) => ({
    date: String(r.date),
    category: String(r.category),
    description: String(r.description ?? "")
      .trim()
      .slice(0, 120),
    amount_cents: Number(r.amountCents),
  }));
  if (
    clean.some(
      (r) =>
        !isDateKey(r.date) ||
        !isExpenseCategory(r.category) ||
        !r.description ||
        !Number.isInteger(r.amount_cents) ||
        r.amount_cents <= 0,
    )
  )
    return {
      ok: false,
      message: "Há linhas sem data, categoria, descrição ou valor.",
    };
  const supabase = await createClient();
  const { error } = await supabase.rpc("expenses_import", {
    p_rows: clean,
    p_replace: Boolean(replace),
  });
  if (error)
    return {
      ok: false,
      message: dbMessage(error.hint, "Não foi possível importar."),
    };
  refresh();
  return { ok: true, message: `${clean.length} despesas importadas.` };
}
