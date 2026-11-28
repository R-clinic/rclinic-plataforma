import "server-only";
import { createClient } from "@/lib/supabase/server";
import { cleanFields } from "./forms";
import type {
  ClinicalExtras,
  ClinicalAccess,
  ClinicalRecord,
  EntryKind,
  Template,
} from "./types";

/** Estado do acesso (sem dados clínicos e sem registo de leitura). */
export async function loadClinicalAccess(
  clientId: string,
): Promise<ClinicalAccess> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("clinical_access", {
    p_client: clientId,
  });
  const d = (data ?? {}) as Partial<ClinicalAccess>;
  return {
    allowed: d.allowed === true,
    follows: d.follows === true,
    grant_until: d.grant_until ?? null,
    my_disciplines: Array.isArray(d.my_disciplines) ? d.my_disciplines : [],
  };
}

/** A ficha (fica registado que foi aberta). Null se não houver acesso. */
export async function loadClinicalRecord(
  clientId: string,
): Promise<ClinicalRecord | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("clinical_record", {
    p_client: clientId,
  });
  if (error) {
    if (error.code === "42501") return null;
    throw new Error(`Erro ao abrir a ficha clínica: ${error.code ?? ""}`);
  }
  return data as unknown as ClinicalRecord;
}

/** Anexos, documentos, questionários e consentimentos (registado). */
export async function loadClinicalExtras(
  clientId: string,
): Promise<ClinicalExtras | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("clinical_extras", {
    p_client: clientId,
  });
  if (error) {
    if (error.code === "42501") return null;
    throw new Error(`Erro ao abrir a ficha clínica: ${error.code ?? ""}`);
  }
  return data as unknown as ClinicalExtras;
}

/** Modelos ativos (para escolher ao escrever). */
export async function loadTemplates(all = false): Promise<Template[]> {
  const supabase = await createClient();
  let q = supabase
    .from("clinical_templates")
    .select("id, discipline_id, kind, name, fields, is_active, for_portal")
    .order("sort")
    .order("name");
  if (!all) q = q.eq("is_active", true);
  const { data } = await q;
  return (data ?? []).map((t) => ({
    id: t.id,
    disciplineId: t.discipline_id,
    kind: t.kind as EntryKind,
    name: t.name,
    fields: cleanFields(t.fields),
    isActive: t.is_active,
    forPortal: t.for_portal,
  }));
}

/** Marcações minhas com este utente (para ligar o registo de sessão). */
export async function myAppointmentsWith(
  clientId: string,
  staffId: string,
): Promise<{ id: string; startsAt: string; service: string }[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("appointments")
    .select("id, starts_at, service:services(name)")
    .eq("client_id", clientId)
    .eq("staff_id", staffId)
    .not("status", "in", "(cancelled_on_time,cancelled_late)")
    .lte("starts_at", new Date(Date.now() + 86_400_000).toISOString())
    .order("starts_at", { ascending: false })
    .limit(30);
  return (data ?? []).map((a) => ({
    id: a.id,
    startsAt: a.starts_at,
    service: a.service?.name ?? "",
  }));
}

/** Colegas ativos (para a equipa de um acompanhamento e autorizações). */
export async function colleagues(): Promise<{ id: string; name: string }[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("staff_members")
    .select("id, display_name")
    .eq("is_active", true)
    .order("display_name");
  return (data ?? []).map((s) => ({ id: s.id, name: s.display_name }));
}

/** Planos de exercícios do utente (registado). Null se não houver acesso. */
export async function loadExercisePlans(
  clientId: string,
): Promise<import("./types").ExercisePlan[] | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("clinical_exercise_plans", {
    p_client: clientId,
  });
  if (error) {
    if (error.code === "42501") return null;
    throw new Error(`Erro ao ler os planos de exercícios: ${error.code ?? ""}`);
  }
  return data as unknown as import("./types").ExercisePlan[];
}

/** Biblioteca de exercícios. */
export async function loadExerciseLibrary(
  all = false,
): Promise<import("./types").LibraryExercise[]> {
  const supabase = await createClient();
  let q = supabase
    .from("exercises")
    .select("id, name, instructions, video_url, discipline_id, is_active")
    .order("name");
  if (!all) q = q.eq("is_active", true);
  const { data } = await q;
  return (data ?? []).map((e) => ({
    id: e.id,
    name: e.name,
    instructions: e.instructions,
    videoUrl: e.video_url,
    disciplineId: e.discipline_id,
    isActive: e.is_active,
  }));
}
