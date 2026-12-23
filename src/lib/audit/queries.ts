import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { AuditFilters, AuditRow } from "./labels";

/** Uma página do registo de auditoria (a base de dados confirma a permissão `audit.view`). */
export async function loadAudit(
  f: AuditFilters,
  opts: { limit: number; offset: number },
): Promise<{ rows: AuditRow[]; total: number }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("audit_log_list", {
    p_from: f.from,
    p_to: f.to,
    p_staff: f.staff ?? undefined,
    p_client: f.client ?? undefined,
    p_kind: f.kind ?? undefined,
    p_limit: opts.limit,
    p_offset: opts.offset,
  });
  if (error) throw error;
  const rows = (data ?? []) as unknown as AuditRow[];
  return { rows, total: rows[0]?.total ?? 0 };
}
