"use server";

import { randomUUID } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { agendaError } from "@/lib/agenda/errors";
import { parseBlockForm } from "@/lib/agenda/blocks";
import { fromLocal } from "@/lib/time/lisbon";
import { parseTstzRange } from "@/lib/time/pgrange";

/**
 * Bloquear tempo na agenda (reunião, tempo pessoal…). As regras (quem pode,
 * ocupação, nota privada) estão na base de dados: aqui só se valida o formulário.
 */
export type BlockResult =
  | { ok: true; created: number; failed: string[] }
  | { ok: false; message: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FORBIDDEN = "Não tens permissão para bloquear tempo nesta agenda.";

function period(dateKey: string, start: string, end: string) {
  return `[${fromLocal(dateKey, start).toISOString()},${fromLocal(dateKey, end).toISOString()})`;
}

function blockError(error: Parameters<typeof agendaError>[0]): string {
  if (error?.code === "42501") return FORBIDDEN;
  if (error?.code === "23P01")
    return "Nessa hora o profissional está ausente (férias, formação…).";
  return agendaError(error).message;
}

/** Cria o bloqueio (e as repetições). Os dias que não derem ficam na lista. */
export async function createBlocks(
  raw: Record<string, unknown>,
): Promise<BlockResult> {
  const parsed = parseBlockForm(raw);
  if (!parsed.ok) return parsed;
  const b = parsed.value;
  const supabase = await createClient();
  const seriesId = b.dates.length > 1 ? randomUUID() : null;
  const failed: string[] = [];
  let created = 0;
  for (const day of b.dates) {
    const { data, error } = await supabase
      .from("agenda_blocks")
      .insert({
        staff_id: b.staffId,
        period: period(day, b.start, b.end),
        kind: b.kind,
        note: b.note,
        series_id: seriesId,
      })
      .select("id");
    if (error || !data?.length) {
      // O primeiro tem de dar; nas repetições, guarda-se o que não deu.
      if (created === 0 && day === b.dates[0])
        return { ok: false, message: error ? blockError(error) : FORBIDDEN };
      failed.push(day);
    } else created++;
  }
  return { ok: true, created, failed };
}

/** Muda um bloqueio (dia, horas, tipo, nota). */
export async function updateBlock(
  id: string,
  raw: Record<string, unknown>,
): Promise<BlockResult> {
  if (!UUID.test(id)) return { ok: false, message: "Pedido inválido." };
  const parsed = parseBlockForm({ ...raw, repeat: "none" });
  if (!parsed.ok) return parsed;
  const b = parsed.value;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("agenda_blocks")
    .update({
      staff_id: b.staffId,
      period: period(b.dateKey, b.start, b.end),
      kind: b.kind,
      note: b.note,
    })
    .eq("id", id)
    .select("id");
  if (error) return { ok: false, message: blockError(error) };
  if (!data?.length) return { ok: false, message: FORBIDDEN };
  return { ok: true, created: 0, failed: [] };
}

/** Apaga o bloqueio (ou este e os seguintes da mesma repetição). */
export async function deleteBlock(
  id: string,
  following = false,
): Promise<BlockResult> {
  if (!UUID.test(id)) return { ok: false, message: "Pedido inválido." };
  const supabase = await createClient();
  const { data: one } = await supabase
    .from("agenda_blocks")
    .select("id, series_id, period")
    .eq("id", id)
    .maybeSingle();
  if (!one) return { ok: false, message: FORBIDDEN };
  let ids = [id];
  if (following && one.series_id) {
    // Este e os seguintes da mesma repetição (pelo início de cada um).
    const startOf = (p: unknown) =>
      parseTstzRange(String(p))?.start.getTime() ?? 0;
    const from = startOf(one.period);
    const { data: series } = await supabase
      .from("agenda_blocks")
      .select("id, period")
      .eq("series_id", one.series_id);
    ids = (series ?? [])
      .filter((r) => startOf(r.period) >= from)
      .map((r) => r.id);
  }
  const q = supabase.from("agenda_blocks").delete().in("id", ids);
  const { data, error } = await q.select("id");
  if (error) return { ok: false, message: blockError(error) };
  if (!data?.length) return { ok: false, message: FORBIDDEN };
  return { ok: true, created: 0, failed: [] };
}
