"use server";

import { refresh } from "next/cache";
import { MANUAL_TASKS } from "@/lib/launch/checklist";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/agenda/booking";

type Result = { ok: boolean; message: string };

const KEYS = new Set(
  Object.values(MANUAL_TASKS).flatMap((list) => list.map((t) => t.key)),
);

export async function setLaunchTask(
  key: string,
  done: boolean,
  note: string,
): Promise<Result> {
  if (!KEYS.has(key)) return { ok: false, message: "Passo desconhecido." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("launch_task_set", {
    p_key: key,
    p_done: done === true,
    p_note: String(note ?? "").slice(0, 300),
  });
  if (error)
    return {
      ok: false,
      message:
        error.code === "42501"
          ? "Não tens permissão para mudar esta lista."
          : "Não foi possível guardar.",
    };
  refresh();
  return { ok: true, message: done ? "Marcado como feito." : "Desmarcado." };
}

export async function markErrorsSeen(ids: string[]): Promise<Result> {
  const list = (Array.isArray(ids) ? ids : []).filter(isUuid).slice(0, 200);
  if (!list.length) return { ok: false, message: "Nada para marcar." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("app_errors_seen", { p_ids: list });
  if (error) return { ok: false, message: "Não foi possível guardar." };
  refresh();
  return { ok: true, message: "Marcado como visto." };
}
