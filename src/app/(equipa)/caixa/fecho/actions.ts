"use server";

import { refresh } from "next/cache";
import { CLOSING_HINTS } from "@/lib/billing/cash-closing";
import { parseEurosToCents } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { isDateKey } from "@/lib/time/lisbon";

export type CloseState = { ok: boolean; message: string } | null;

/** Fecha a caixa de um dia (a BD faz as contas e guarda; corrigir = fechar outra vez). */
export async function closeCashAction(
  _prev: CloseState,
  form: FormData,
): Promise<CloseState> {
  const day = String(form.get("day") ?? "");
  const opening = parseEurosToCents(String(form.get("opening") ?? "0") || "0");
  const counted = parseEurosToCents(String(form.get("counted") ?? ""));
  const keptRaw = String(form.get("kept") ?? "").trim();
  const kept = keptRaw ? parseEurosToCents(keptRaw) : opening;
  const reason = String(form.get("reason") ?? "")
    .trim()
    .slice(0, 300);
  if (!isDateKey(day)) return { ok: false, message: "Dia inválido." };
  if (opening === null)
    return { ok: false, message: "Fundo de caixa inválido." };
  if (counted === null)
    return { ok: false, message: "Escreva o dinheiro contado." };
  if (kept === null)
    return { ok: false, message: "Valor que fica na caixa inválido." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("cash_close", {
    p_day: day,
    p_opening: opening,
    p_counted: counted,
    p_kept: kept,
    p_reason: reason || (null as unknown as string),
  });
  if (error) {
    if (error.code === "42501")
      return { ok: false, message: "Não tens permissão para fechar a caixa." };
    return {
      ok: false,
      message:
        (error.hint && CLOSING_HINTS[error.hint]) ||
        "Não foi possível fechar a caixa.",
    };
  }
  refresh();
  return { ok: true, message: "Caixa fechada." };
}
