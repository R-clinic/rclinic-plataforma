"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getMyPermissions } from "@/lib/auth/permissions";
import { isUuid } from "@/lib/agenda/booking";
import { isCostKind, MAX_PERCENT_BP } from "@/lib/reports/margins";
import { isDateKey } from "@/lib/time/lisbon";

type Result = { ok: boolean; message: string };
const NO_PERMISSION = "Só o administrador pode mudar os custos da equipa.";

function dbMessage(hint: string | undefined, fallback: string): string {
  switch (hint) {
    case "expense_amount":
      return "O valor tem de ser maior que zero.";
    case "expense_date":
      return "O mês não é válido.";
    case "cost_kind":
      return "Escolha se é por mês, por sessão ou comissão.";
    case "cost_percent":
      return "A comissão vai de 0,01 % a 100 %.";
    case "cost_overlap":
      return "Já há um custo registado nesse mês. Escolha um mês depois do último.";
    case "expense_missing":
      return "Este custo já não está em aberto. Atualize a página.";
    default:
      return fallback;
  }
}

export async function setStaffCost(input: {
  staffId: string;
  kind: string;
  amountCents: number;
  fromMonth: string;
  note: string;
}): Promise<Result> {
  if (!(await getMyPermissions()).has("finance.manage"))
    return { ok: false, message: NO_PERMISSION };
  if (!isUuid(input.staffId) || !isDateKey(String(input.fromMonth)))
    return { ok: false, message: "Pedido inválido." };
  if (!isCostKind(input.kind))
    return {
      ok: false,
      message: "Escolha se é por mês, por sessão ou comissão.",
    };
  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0)
    return { ok: false, message: "O valor tem de ser maior que zero." };
  if (input.kind === "percent" && input.amountCents > MAX_PERCENT_BP)
    return { ok: false, message: "A comissão vai de 0,01 % a 100 %." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("staff_cost_set", {
    p_staff: input.staffId,
    p_kind: input.kind,
    p_amount_cents: input.amountCents,
    p_from: input.fromMonth,
    p_note: String(input.note ?? "").slice(0, 200),
  });
  if (error)
    return {
      ok: false,
      message: dbMessage(error.hint, "Não foi possível guardar o custo."),
    };
  refresh();
  return { ok: true, message: "Custo guardado." };
}

export async function stopStaffCost(
  staffId: string,
  lastMonth: string,
): Promise<Result> {
  if (!(await getMyPermissions()).has("finance.manage"))
    return { ok: false, message: NO_PERMISSION };
  if (!isUuid(staffId) || !isDateKey(String(lastMonth)))
    return { ok: false, message: "Pedido inválido." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("staff_cost_stop", {
    p_staff: staffId,
    p_last_month: lastMonth,
  });
  if (error)
    return {
      ok: false,
      message: dbMessage(error.hint, "Não foi possível parar o custo."),
    };
  refresh();
  return { ok: true, message: "Custo parado." };
}
