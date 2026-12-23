"use server";

import { refresh, updateTag } from "next/cache";
import { SITE_CACHE_TAG } from "@/lib/site/data";
import {
  disciplineId,
  parseDiscipline,
  type DisciplineInput,
} from "@/lib/settings/disciplines";
import { createClient } from "@/lib/supabase/server";
import { parseDiscount, type DiscountInput } from "@/lib/settings/discounts";
import { parsePackType, type PackTypeInput } from "@/lib/billing/packs";
import { parseProduct, type ProductInput } from "@/lib/pilates/products";
import { cleanFields } from "@/lib/clinical/forms";
import { cleanVideoUrl } from "@/lib/clinical/exercises";
import { isUuid } from "@/lib/agenda/booking";
import { fromLocal, addDays } from "@/lib/time/lisbon";
import {
  parseClosure,
  parseRoomForm,
  parseServiceForm,
  type FormErrors,
  type RoomFormInput,
  type ServiceFormInput,
} from "@/lib/settings/catalog";
import {
  parseActCode,
  parseInsurer,
  type ActCodeInput,
  type InsurerInput,
} from "@/lib/insurance/insurance";
import {
  parsePortalSettings,
  type PortalSettingsInput,
} from "@/lib/settings/portal";

const NO_PERMISSION = "Não tens permissão para alterar o catálogo.";

function message(
  error: { code?: string; hint?: string | null },
  fallback: string,
) {
  if (error.code === "42501") return NO_PERMISSION;
  if (error.code === "23505") return "Já existe um com este nome.";
  return fallback;
}

// ---------------------------------------------------------------------------
// Serviços
// ---------------------------------------------------------------------------
export type SaveServiceResult =
  | { ok: true; id: string }
  | { ok: false; message: string; errors?: FormErrors<ServiceFormInput> };

export async function saveService(input: {
  id?: string;
  values: ServiceFormInput;
  rooms: string[];
  /** null = não mexer em quem faz (sem permissão de gerir a equipa). */
  staff: string[] | null;
}): Promise<SaveServiceResult> {
  if (input.id !== undefined && !isUuid(input.id))
    return { ok: false, message: "Pedido inválido." };
  if (
    !Array.isArray(input.rooms) ||
    !input.rooms.every(isUuid) ||
    (input.staff !== null &&
      (!Array.isArray(input.staff) || !input.staff.every(isUuid)))
  )
    return { ok: false, message: "Pedido inválido." };

  const supabase = await createClient();
  const { data: disc } = await supabase.from("disciplines").select("id");
  const v = input.values;
  const parsed = parseServiceForm(
    {
      disciplineId: String(v?.disciplineId ?? ""),
      name: String(v?.name ?? ""),
      durationMin: String(v?.durationMin ?? ""),
      bufferMin: String(v?.bufferMin ?? ""),
      price: String(v?.price ?? ""),
      maxParallel: String(v?.maxParallel ?? ""),
      insuranceCode: String(v?.insuranceCode ?? ""),
      onlineBooking: String(v?.onlineBooking ?? ""),
      requiresConfirmation: v?.requiresConfirmation === true,
      isActive: v?.isActive !== false,
    },
    (disc ?? []).map((d) => d.id),
  );
  if (!parsed.ok)
    return {
      ok: false,
      message: "Corrige os campos assinalados.",
      errors: parsed.errors,
    };

  let id = input.id;
  if (id) {
    const { data, error } = await supabase
      .from("services")
      .update(parsed.row)
      .eq("id", id)
      .select("id");
    if (error)
      return {
        ok: false,
        message:
          error.code === "23505"
            ? "Já existe um serviço com este nome nesta especialidade."
            : message(error, "Não foi possível guardar."),
      };
    if (!data?.length) return { ok: false, message: NO_PERMISSION };
  } else {
    const { data, error } = await supabase
      .from("services")
      .insert(parsed.row)
      .select("id")
      .single();
    if (error)
      return {
        ok: false,
        message:
          error.code === "23505"
            ? "Já existe um serviço com este nome nesta especialidade."
            : message(error, "Não foi possível guardar."),
      };
    id = data.id;
  }

  const { error } = await supabase.rpc("set_service_links", {
    p_service_id: id,
    p_rooms: [...new Set(input.rooms)],
    // O tipo gerado não aceita null, mas a função sim ("não mexer").
    p_staff: (input.staff === null
      ? null
      : [...new Set(input.staff)]) as string[],
  });
  if (error)
    return {
      ok: false,
      message: message(
        error,
        "Serviço guardado, mas faltou gravar salas/profissionais.",
      ),
    };
  return { ok: true, id };
}

// ---------------------------------------------------------------------------
// Salas
// ---------------------------------------------------------------------------
export async function saveRoom(input: {
  id?: string;
  values: RoomFormInput;
}): Promise<{ ok: boolean; message: string }> {
  if (input.id !== undefined && !isUuid(input.id))
    return { ok: false, message: "Pedido inválido." };
  const v = input.values;
  const parsed = parseRoomForm({
    name: String(v?.name ?? ""),
    type: String(v?.type ?? ""),
    capacity: String(v?.capacity ?? ""),
    autoAssign: v?.autoAssign === true,
    isActive: v?.isActive !== false,
    sort: String(v?.sort ?? ""),
  });
  if (!parsed.ok) return parsed;
  const supabase = await createClient();
  const q = input.id
    ? supabase
        .from("resources")
        .update(parsed.row)
        .eq("id", input.id)
        .select("id")
    : supabase.from("resources").insert(parsed.row).select("id");
  const { data, error } = await q;
  if (error)
    return {
      ok: false,
      message:
        error.code === "23505"
          ? "Já existe uma sala com este nome."
          : message(error, "Não foi possível guardar a sala."),
    };
  if (!data?.length) return { ok: false, message: NO_PERMISSION };
  refresh();
  return { ok: true, message: `${parsed.row.name} guardada.` };
}

// ---------------------------------------------------------------------------
// Encerramentos
// ---------------------------------------------------------------------------
export async function addClosure(input: {
  day: string;
  reason: string;
  confirmed?: boolean;
}): Promise<{ ok: boolean; message: string; bookings?: number }> {
  const parsed = parseClosure(
    String(input?.day ?? ""),
    String(input?.reason ?? ""),
  );
  if (!parsed.ok) return parsed;
  const supabase = await createClient();

  if (!input.confirmed) {
    // Marcações ativas nesse dia (as que a pessoa pode ver).
    const { count } = await supabase
      .from("appointments")
      .select("id", { count: "exact", head: true })
      .gte("starts_at", fromLocal(parsed.day).toISOString())
      .lt("starts_at", fromLocal(addDays(parsed.day, 1)).toISOString())
      .in("status", ["pending", "confirmed", "arrived"]);
    const { count: classes } = await supabase
      .from("class_sessions")
      .select("id", { count: "exact", head: true })
      .gte("starts_at", fromLocal(parsed.day).toISOString())
      .lt("starts_at", fromLocal(addDays(parsed.day, 1)).toISOString())
      .eq("status", "scheduled");
    if (count || classes) {
      const parts = [
        count
          ? `Há ${count} ${count === 1 ? "marcação" : "marcações"} nesse dia. Não são canceladas sozinhas: avisa os clientes e muda-as.`
          : "",
        classes
          ? `${classes} ${classes === 1 ? "aula" : "aulas"} de Pilates nesse dia ${classes === 1 ? "vai ser cancelada" : "vão ser canceladas"} (os alunos ficam com reposição).`
          : "",
      ];
      return {
        ok: false,
        bookings: (count ?? 0) + (classes ?? 0),
        message: parts.filter(Boolean).join(" "),
      };
    }
  }

  const { error } = await supabase
    .from("clinic_closures")
    .insert({ day: parsed.day, reason: parsed.reason });
  if (error)
    return {
      ok: false,
      message:
        error.code === "23505"
          ? "Esse dia já está fechado."
          : message(error, "Não foi possível guardar."),
    };
  // O site avisa os dias fechados.
  updateTag(SITE_CACHE_TAG);
  refresh();
  return { ok: true, message: "Dia fechado." };
}

export async function removeClosure(
  day: string,
): Promise<{ ok: boolean; message: string }> {
  const parsed = parseClosure(String(day), "xx");
  if (!parsed.ok) return parsed;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("clinic_closures")
    .delete()
    .eq("day", parsed.day)
    .select("day");
  if (error || !data?.length)
    return { ok: false, message: "Não foi possível reabrir o dia." };
  updateTag(SITE_CACHE_TAG);
  refresh();
  return { ok: true, message: "Dia reaberto." };
}

/** Ligar/desligar o fecho automático dos feriados nacionais. */
export async function setAutoHolidays(
  on: boolean,
): Promise<{ ok: boolean; message: string }> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("closure_settings")
    .update({ auto_national_holidays: on === true })
    .eq("id", true)
    .select("id");
  if (error || !data?.length)
    return {
      ok: false,
      message: error
        ? message(error, "Não foi possível guardar.")
        : NO_PERMISSION,
    };
  refresh();
  return {
    ok: true,
    message: on
      ? "Os feriados nacionais passam a fechar sozinhos."
      : "Os feriados deixam de fechar sozinhos (os já fechados mantêm-se).",
  };
}

/** Fecha já os feriados nacionais do ano atual e do seguinte (também os reabertos). */
export async function addNationalHolidays(): Promise<{
  ok: boolean;
  message: string;
}> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("closures_add_national_holidays");
  if (error)
    return {
      ok: false,
      message: message(error, "Não foi possível fechar os feriados."),
    };
  updateTag(SITE_CACHE_TAG);
  refresh();
  const n = data ?? 0;
  return {
    ok: true,
    message: n
      ? `${n} ${n === 1 ? "feriado fechado" : "feriados fechados"}.`
      : "Os feriados já estavam todos fechados.",
  };
}

// ---------------------------------------------------------------------------
// Portal do cliente
// ---------------------------------------------------------------------------
export async function savePortalSettings(
  input: PortalSettingsInput,
): Promise<{ ok: boolean; message: string }> {
  const parsed = parsePortalSettings({
    isOpen: input?.isOpen === true,
    cancelCutoffHours: String(input?.cancelCutoffHours ?? ""),
    minLeadHours: String(input?.minLeadHours ?? ""),
    maxDaysAhead: String(input?.maxDaysAhead ?? ""),
    maxFutureBookings: String(input?.maxFutureBookings ?? ""),
    noShowBlock: String(input?.noShowBlock ?? ""),
    noShowMonths: String(input?.noShowMonths ?? ""),
  });
  if (!parsed.ok) return parsed;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("portal_settings")
    .update(parsed.row)
    .eq("id", true)
    .select("is_open");
  if (error)
    return { ok: false, message: message(error, "Não foi possível guardar.") };
  if (!data?.length) return { ok: false, message: NO_PERMISSION };
  refresh();
  return {
    ok: true,
    message: parsed.row.is_open
      ? "Guardado. As marcações online estão abertas."
      : "Guardado. As marcações online estão fechadas.",
  };
}

// ---------------------------------------------------------------------------
// Especialidades
// ---------------------------------------------------------------------------
export async function saveDiscipline(input: {
  id?: string;
  values: DisciplineInput;
  isActive?: boolean;
  restricted?: boolean;
}): Promise<{ ok: boolean; message: string }> {
  if (input?.id !== undefined && !/^[a-z_]{2,30}$/.test(input.id))
    return { ok: false, message: "Pedido inválido." };
  const parsed = parseDiscipline({
    name: String(input?.values?.name ?? ""),
    shortLabel: String(input?.values?.shortLabel ?? ""),
    description: String(input?.values?.description ?? ""),
    forWhom: String(input?.values?.forWhom ?? ""),
    approach: String(input?.values?.approach ?? ""),
  });
  if (!parsed.ok) return parsed;
  const supabase = await createClient();
  const { data: all } = await supabase.from("disciplines").select("id, sort");
  const q = input.id
    ? supabase
        .from("disciplines")
        .update({
          ...parsed.row,
          is_active: input.isActive !== false,
          clinical_restricted: input.restricted === true,
        })
        .eq("id", input.id)
    : supabase.from("disciplines").insert({
        ...parsed.row,
        clinical_restricted: input.restricted === true,
        id: disciplineId(
          parsed.row.name,
          (all ?? []).map((d) => d.id),
        ),
        sort: Math.max(0, ...(all ?? []).map((d) => d.sort)) + 1,
      });
  const { data, error } = await q.select("id");
  if (error)
    return {
      ok: false,
      message:
        error.code === "23505"
          ? "Já existe uma especialidade com este nome."
          : message(error, "Não foi possível guardar."),
    };
  if (!data?.length) return { ok: false, message: NO_PERMISSION };
  updateTag(SITE_CACHE_TAG);
  refresh();
  return {
    ok: true,
    message: input.id ? "Especialidade guardada." : "Especialidade criada.",
  };
}

/** Criar ou alterar um desconto (Definições → Marketing → Descontos). */
export async function saveDiscount(input: {
  id?: string;
  values: DiscountInput;
  isActive?: boolean;
}): Promise<{ ok: boolean; message: string }> {
  if (input?.id !== undefined && !isUuid(input.id))
    return { ok: false, message: "Pedido inválido." };
  const v = input?.values;
  const supabase = await createClient();
  const { data: disc } = await supabase.from("disciplines").select("id");
  const parsed = parseDiscount(
    {
      name: String(v?.name ?? ""),
      kind: v?.kind === "amount" ? "amount" : "percent",
      value: String(v?.value ?? ""),
      startsOn: String(v?.startsOn ?? ""),
      endsOn: String(v?.endsOn ?? ""),
      disciplineId: String(v?.disciplineId ?? ""),
    },
    (disc ?? []).map((d) => d.id),
  );
  if (!parsed.ok) return parsed;
  const row = { ...parsed.row, is_active: input.isActive !== false };
  const { data, error } = await (
    input.id
      ? supabase.from("discounts").update(row).eq("id", input.id)
      : supabase.from("discounts").insert(row)
  ).select("id");
  if (error)
    return { ok: false, message: message(error, "Não foi possível guardar.") };
  if (!data?.length) return { ok: false, message: NO_PERMISSION };
  refresh();
  return {
    ok: true,
    message: input.id ? "Desconto guardado." : "Desconto criado.",
  };
}

/** Criar ou alterar um modelo de perguntas da ficha clínica. */
export async function saveClinicalTemplate(input: {
  id?: string;
  disciplineId: string;
  kind: string;
  name: string;
  fields: unknown;
  isActive: boolean;
  forPortal?: boolean;
}): Promise<{ ok: boolean; message: string }> {
  const name = String(input?.name ?? "").trim();
  if (
    (input?.id !== undefined && !isUuid(input.id)) ||
    !/^[a-z_]{2,30}$/.test(String(input?.disciplineId)) ||
    !["anamnesis", "assessment", "reassessment"].includes(String(input?.kind))
  )
    return { ok: false, message: "Pedido inválido." };
  if (name.length < 2 || name.length > 80)
    return { ok: false, message: "Nome do modelo entre 2 e 80 caracteres." };
  const fields = cleanFields(input.fields);
  if (!fields.length)
    return {
      ok: false,
      message:
        "Acrescenta pelo menos uma pergunta (as de escolha precisam de opções).",
    };
  const row = {
    discipline_id: input.disciplineId,
    kind: input.kind as "anamnesis" | "assessment" | "reassessment",
    name,
    fields,
    is_active: input.isActive !== false,
    for_portal: input.forPortal === true && input.kind === "anamnesis",
  };
  const supabase = await createClient();
  const { data, error } = await (
    input.id
      ? supabase.from("clinical_templates").update(row).eq("id", input.id)
      : supabase.from("clinical_templates").insert(row)
  ).select("id");
  if (error)
    return { ok: false, message: message(error, "Não foi possível guardar.") };
  if (!data?.length) return { ok: false, message: NO_PERMISSION };
  refresh();
  return {
    ok: true,
    message: input.id ? "Modelo guardado." : "Modelo criado.",
  };
}

/** Criar ou alterar um texto de consentimento (mudar o texto cria nova versão). */
export async function saveConsentTemplate(input: {
  id?: string;
  name: string;
  body: string;
  isActive: boolean;
}): Promise<{ ok: boolean; message: string }> {
  const name = String(input?.name ?? "").trim();
  const body = String(input?.body ?? "").trim();
  if (input?.id !== undefined && !isUuid(input.id))
    return { ok: false, message: "Pedido inválido." };
  if (name.length < 2 || name.length > 120)
    return { ok: false, message: "Nome entre 2 e 120 caracteres." };
  if (body.length < 10 || body.length > 20000)
    return { ok: false, message: "Escreve o texto do consentimento." };
  const supabase = await createClient();
  const row = { name, body, is_active: input.isActive !== false };
  const { data, error } = await (
    input.id
      ? supabase.from("consent_templates").update(row).eq("id", input.id)
      : supabase.from("consent_templates").insert(row)
  ).select("id");
  if (error)
    return { ok: false, message: message(error, "Não foi possível guardar.") };
  if (!data?.length) return { ok: false, message: NO_PERMISSION };
  refresh();
  return {
    ok: true,
    message: input.id
      ? "Texto guardado (nova versão se mudou)."
      : "Texto criado.",
  };
}

/** Criar ou alterar um exercício da biblioteca. */
export async function saveLibraryExercise(input: {
  id?: string;
  name: string;
  instructions: string;
  videoUrl: string;
  isActive: boolean;
}): Promise<{ ok: boolean; message: string }> {
  const name = String(input?.name ?? "").trim();
  if (input?.id !== undefined && !isUuid(input.id))
    return { ok: false, message: "Pedido inválido." };
  if (name.length < 2 || name.length > 120)
    return { ok: false, message: "Escreve o nome do exercício." };
  const video = cleanVideoUrl(input.videoUrl);
  if (video === false)
    return { ok: false, message: "O vídeo tem de ser um endereço https." };
  const row = {
    name,
    instructions:
      String(input.instructions ?? "")
        .trim()
        .slice(0, 3000) || null,
    video_url: video,
    is_active: input.isActive !== false,
  };
  const supabase = await createClient();
  const { data, error } = await (
    input.id
      ? supabase.from("exercises").update(row).eq("id", input.id)
      : supabase.from("exercises").insert(row)
  ).select("id");
  if (error)
    return {
      ok: false,
      message:
        error.code === "23505"
          ? "Já existe um exercício com este nome."
          : message(error, "Não foi possível guardar."),
    };
  if (!data?.length) return { ok: false, message: NO_PERMISSION };
  refresh();
  return {
    ok: true,
    message: input.id ? "Exercício guardado." : "Exercício criado.",
  };
}

/** Criar ou alterar um tipo de pack (Definições → Preçário → Packs). */
export async function savePackType(input: {
  id?: string;
  values: PackTypeInput;
  isActive?: boolean;
}): Promise<{ ok: boolean; message: string }> {
  if (input?.id !== undefined && !isUuid(input.id))
    return { ok: false, message: "Pedido inválido." };
  const v = input?.values;
  const supabase = await createClient();
  const { data: services } = await supabase.from("services").select("id");
  const parsed = parsePackType(
    {
      name: String(v?.name ?? ""),
      sessions: String(v?.sessions ?? ""),
      price: String(v?.price ?? ""),
      validityDays: String(v?.validityDays ?? ""),
      serviceIds: Array.isArray(v?.serviceIds) ? v.serviceIds.map(String) : [],
    },
    (services ?? []).map((s) => s.id),
  );
  if (!parsed.ok) return parsed;
  const r = parsed.row;
  const { error } = await supabase.rpc("pack_type_save", {
    p_id: input.id ?? (null as unknown as string),
    p_name: r.name,
    p_sessions: r.sessions,
    p_price_cents: r.priceCents,
    p_validity_days: r.validityDays ?? (null as unknown as number),
    p_active: input.isActive !== false,
    p_services: r.serviceIds,
  });
  if (error)
    return { ok: false, message: message(error, "Não foi possível guardar.") };
  refresh();
  return { ok: true, message: input.id ? "Pack guardado." : "Pack criado." };
}

// ---------------------------------------------------------------------------
// Pilates: artigos do preçário (mensalidades, avulsa, experimental, acerto)
// ---------------------------------------------------------------------------
export async function savePilatesProduct(input: {
  id?: string;
  values: ProductInput;
}): Promise<{ ok: boolean; message: string }> {
  if (input?.id !== undefined && !isUuid(input.id))
    return { ok: false, message: "Pedido inválido." };
  const v = input?.values;
  const parsed = parseProduct({
    kind: String(v?.kind ?? ""),
    classesPerWeek: String(v?.classesPerWeek ?? ""),
    name: String(v?.name ?? ""),
    price: String(v?.price ?? ""),
    isActive: v?.isActive !== false,
  });
  if (!parsed.ok) return parsed;
  const supabase = await createClient();
  // O tipo e as vezes por semana não mudam depois de criado (o histórico depende deles).
  const q = input.id
    ? supabase
        .from("pilates_products")
        .update({
          name: parsed.row.name,
          price_cents: parsed.row.price_cents,
          is_active: parsed.row.is_active,
        })
        .eq("id", input.id)
    : supabase.from("pilates_products").insert(parsed.row);
  const { data, error } = await q.select("id");
  if (error)
    return {
      ok: false,
      message:
        error.code === "23505"
          ? "Já existe um artigo ativo igual (nome, ou mensalidade com as mesmas vezes por semana)."
          : error.code === "23514"
            ? "Confere o preço (só o acerto anual pode ficar sem preço)."
            : message(error, "Não foi possível guardar."),
    };
  if (!data?.length) return { ok: false, message: NO_PERMISSION };
  refresh();
  return {
    ok: true,
    message: input.id ? "Artigo guardado." : "Artigo criado.",
  };
}

// ---------------------------------------------------------------------------
// Seguros e subsistemas
// ---------------------------------------------------------------------------
export async function saveInsurer(input: {
  id?: string;
  values: InsurerInput;
}): Promise<{ ok: boolean; message: string }> {
  if (input.id !== undefined && !isUuid(input.id))
    return { ok: false, message: "Pedido inválido." };
  const v = input.values;
  const parsed = parseInsurer({
    name: String(v?.name ?? ""),
    kind: String(v?.kind ?? ""),
    isActive: v?.isActive !== false,
    sort: String(v?.sort ?? ""),
    siteVisible: v?.siteVisible === true,
  });
  if (!parsed.ok) return parsed;
  const supabase = await createClient();
  const q = input.id
    ? supabase
        .from("insurers")
        .update(parsed.row)
        .eq("id", input.id)
        .select("id")
    : supabase.from("insurers").insert(parsed.row).select("id");
  const { data, error } = await q;
  if (error)
    return {
      ok: false,
      message:
        error.code === "23505"
          ? "Já existe uma entidade com este nome."
          : message(error, "Não foi possível guardar a entidade."),
    };
  if (!data?.length) return { ok: false, message: NO_PERMISSION };
  updateTag(SITE_CACHE_TAG);
  refresh();
  return { ok: true, message: `${parsed.row.name} guardado.` };
}

/** Código de um ato (novo, ou mudar a descrição / ativo de um que já existe). */
export async function saveActCode(input: {
  existing?: boolean;
  values: ActCodeInput;
}): Promise<{ ok: boolean; message: string }> {
  const v = input.values;
  const parsed = parseActCode({
    code: String(v?.code ?? ""),
    label: String(v?.label ?? ""),
    isActive: v?.isActive !== false,
  });
  if (!parsed.ok) return parsed;
  const supabase = await createClient();
  const { data, error } = input.existing
    ? await supabase
        .from("insurance_act_codes")
        .update({ label: parsed.row.label, is_active: parsed.row.is_active })
        .eq("code", parsed.row.code)
        .select("code")
    : await supabase
        .from("insurance_act_codes")
        .insert(parsed.row)
        .select("code");
  if (error)
    return {
      ok: false,
      message:
        error.code === "23505"
          ? "Esse código já existe."
          : message(error, "Não foi possível guardar o código."),
    };
  if (!data?.length) return { ok: false, message: NO_PERMISSION };
  refresh();
  return { ok: true, message: `Código ${parsed.row.code} guardado.` };
}
