import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { ClinicInfo } from "@/components/print/Letterhead";

/** Dados da clínica para os documentos impressos. */
export async function clinicInfo(): Promise<ClinicInfo | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("site_info");
  return (data?.[0] as ClinicInfo | undefined) ?? null;
}
