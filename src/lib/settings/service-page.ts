import "server-only";
import { createClient } from "@/lib/supabase/server";

/** Opções para o formulário de serviço: especialidades, salas e equipa ativas. */
export async function serviceFormOptions() {
  const supabase = await createClient();
  const [d, r, s] = await Promise.all([
    supabase
      .from("disciplines")
      .select("id, name")
      .eq("is_active", true)
      .order("sort"),
    supabase
      .from("resources")
      .select("id, name")
      .eq("is_active", true)
      .order("sort"),
    supabase
      .from("staff_members")
      .select("id, display_name")
      .eq("is_active", true)
      .order("display_name"),
  ]);
  return {
    disciplines: d.data ?? [],
    rooms: r.data ?? [],
    staff: (s.data ?? []).map((x) => ({ id: x.id, name: x.display_name })),
  };
}
