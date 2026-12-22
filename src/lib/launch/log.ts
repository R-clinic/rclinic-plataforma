import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ErrorReport } from "./errors";

/**
 * Regista um erro (já limpo por `buildReport`) com a chave secreta. Nunca falha: se o
 * registo não der, o erro original continua a aparecer nos registos da Vercel.
 */
export async function logError(report: ErrorReport): Promise<boolean> {
  try {
    const admin = createAdminClient();
    if (!admin) return false;
    const { error } = await admin.rpc("app_error_log", {
      p_source: report.source,
      p_route: report.route,
      p_name: report.name ?? "",
      p_message: report.message ?? "",
      p_digest: report.digest ?? "",
      p_fingerprint: report.fingerprint,
    });
    return !error;
  } catch {
    return false;
  }
}
