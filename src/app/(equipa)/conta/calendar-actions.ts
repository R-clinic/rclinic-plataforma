"use server";

import { createClient } from "@/lib/supabase/server";

export type CalendarFeedState = {
  token: string | null;
  lastUsedAt: string | null;
  error?: string;
};

function toState(data: unknown): CalendarFeedState {
  const d = (data ?? {}) as { token?: string; last_used_at?: string | null };
  return { token: d.token ?? null, lastUsedAt: d.last_used_at ?? null };
}

/** Cria o link (ou, com `reset`, troca-o: o antigo deixa de funcionar). */
export async function calendarFeedCreateAction(
  reset: boolean,
): Promise<CalendarFeedState> {
  const db = await createClient();
  const { data, error } = await db.rpc("calendar_feed_token", {
    p_reset: reset,
  });
  if (error)
    return {
      token: null,
      lastUsedAt: null,
      error: "Não foi possível criar o link.",
    };
  return toState(data);
}

export async function calendarFeedOffAction(): Promise<CalendarFeedState> {
  const db = await createClient();
  const { error } = await db.rpc("calendar_feed_off");
  if (error)
    return {
      token: null,
      lastUsedAt: null,
      error: "Não foi possível desligar.",
    };
  return { token: null, lastUsedAt: null };
}
