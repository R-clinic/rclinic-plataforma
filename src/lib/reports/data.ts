import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { ReportData } from "./summary";

/** Tudo o que aconteceu entre duas datas (a BD só responde a quem tem `reports.view`). */
export async function loadReport(
  from: string,
  to: string,
): Promise<ReportData> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("report_activity", {
    p_from: from,
    p_to: to,
  });
  if (error) throw new Error(`Erro ao ler o relatório: ${error.code ?? ""}`);
  return data as unknown as ReportData;
}
