import "server-only";
import { createClient } from "@/lib/supabase/server";

export type ClientImportSummary = {
  id: string;
  createdAt: string;
  byName: string | null;
  totalRows: number;
  created: number;
};

/** Importações anteriores (só números; as fichas criadas contam-se por import_id). */
export async function listClientImports(): Promise<ClientImportSummary[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("client_imports")
    .select("id, created_at, total_rows, staff_members(display_name)")
    .order("created_at", { ascending: false })
    .limit(20);
  return Promise.all(
    (data ?? []).map(async (i) => {
      const { count } = await supabase
        .from("clients")
        .select("id", { count: "exact", head: true })
        .eq("import_id", i.id);
      const staff = i.staff_members as { display_name: string } | null;
      return {
        id: i.id,
        createdAt: i.created_at,
        byName: staff?.display_name ?? null,
        totalRows: i.total_rows,
        created: count ?? 0,
      };
    }),
  );
}
