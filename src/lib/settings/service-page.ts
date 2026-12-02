import "server-only";
import { createClient } from "@/lib/supabase/server";

/**
 * Opções para o formulário de serviço: especialidades, salas e equipa ativa com agenda
 * (quem não tem agenda não pode ser marcado). Com as especialidades de cada pessoa, para o
 * serviço novo vir com os profissionais da especialidade já escolhidos.
 */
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
      .select("id, display_name, staff_disciplines(discipline_id)")
      .eq("is_active", true)
      .eq("has_agenda", true)
      .order("display_name"),
  ]);
  return {
    disciplines: d.data ?? [],
    rooms: r.data ?? [],
    staff: (s.data ?? []).map((x) => ({
      id: x.id,
      name: x.display_name,
      disciplines: x.staff_disciplines.map((d) => d.discipline_id),
    })),
  };
}
