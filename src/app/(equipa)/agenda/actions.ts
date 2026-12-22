"use server";

import { createClient } from "@/lib/supabase/server";
import { agendaError, type AgendaErrorKind } from "@/lib/agenda/errors";
import { STATUS_LABELS, type AppointmentStatus } from "@/lib/agenda/types";
import {
  bookingTimes,
  chainStarts,
  isUuid,
  parseBookingInput,
  type BookingInput,
} from "@/lib/agenda/booking";
import { normalizePhone } from "@/lib/phone";
import { idsByContact, loadContacts } from "@/lib/clients/contacts";
import { clientSearchFilter } from "@/lib/clients/search";
import { isFrequency, seriesDates, type Frequency } from "@/lib/agenda/series";
import {
  dateKeyOf,
  isDateKey,
  localMinutes,
  minutesToTime,
} from "@/lib/time/lisbon";
import {
  documentRoute,
  parseDocumentAccess,
  type AppointmentDocument,
  type DocumentRoute,
} from "@/lib/clinical/document-access";

export type ActionResult =
  | { ok: true }
  | { ok: false; kind: AgendaErrorKind | "invalid"; message: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NOT_ALLOWED: ActionResult = {
  ok: false,
  kind: "forbidden",
  message: "Não tens permissão para alterar esta marcação.",
};

export async function setAppointmentStatus(
  id: string,
  status: AppointmentStatus,
  notify = false,
): Promise<ActionResult> {
  if (!UUID.test(id) || !(status in STATUS_LABELS)) {
    return { ok: false, kind: "invalid", message: "Pedido inválido." };
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("appointments")
    .update({ status })
    .eq("id", id)
    .select("id");
  if (error) return { ok: false, ...agendaError(error) };
  // O RLS não devolve erro quando não deixa alterar: simplesmente não altera nada.
  if (!data?.length) return NOT_ALLOWED;
  if (
    notify === true &&
    (status === "cancelled_on_time" || status === "cancelled_late")
  )
    await notifyClient(supabase, null, [id], "cancelled");
  return { ok: true };
}

/**
 * Stand-by → «Confirmada» (o cliente disse que vem). Com «Avisar o cliente», só agora sai
 * o email da marcação (enquanto estava em stand-by não se enviou nada).
 */
export async function confirmStandby(
  id: string,
  notify = false,
): Promise<ActionResult> {
  if (!UUID.test(id))
    return { ok: false, kind: "invalid", message: "Pedido inválido." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("appointments")
    .update({ status: "confirmed" })
    .eq("id", id)
    .eq("status", "pending")
    .not("standby_at", "is", null)
    .select("id");
  if (error) return { ok: false, ...agendaError(error) };
  if (!data?.length)
    return {
      ok: false,
      kind: "invalid",
      message: "Esta marcação já não está em stand-by.",
    };
  if (notify === true) await notifyClient(supabase, null, [id], "created");
  return { ok: true };
}

export async function saveInternalNote(
  id: string,
  note: string,
): Promise<ActionResult> {
  const clean = note.trim();
  if (!UUID.test(id) || clean.length > 1000) {
    return {
      ok: false,
      kind: "invalid",
      message: "A nota pode ter no máximo 1000 caracteres.",
    };
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("appointments")
    .update({ internal_note: clean || null })
    .eq("id", id)
    .select("id");
  if (error) return { ok: false, ...agendaError(error) };
  if (!data?.length) return NOT_ALLOWED;
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Clientes (pesquisa e criação rápida a partir da marcação)
// ---------------------------------------------------------------------------
export type ClientHit = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  /** Desconto habitual do cliente (a agenda sugere-o ao marcar). */
  discountId?: string | null;
};

export async function searchClients(query: string): Promise<ClientHit[]> {
  const q = query.trim().slice(0, 60);
  if (q.length < 2) return [];
  const supabase = await createClient();
  const filter = clientSearchFilter(q, await idsByContact(supabase, q));
  if (!filter) return [];
  const { data } = await supabase
    .from("clients")
    .select("id, full_name, discount_id")
    .eq("is_active", true)
    .or(filter)
    .order("full_name")
    .limit(8);
  const contacts = await loadContacts(
    supabase,
    (data ?? []).map((c) => c.id),
  );
  return (data ?? []).map((c) => ({
    id: c.id,
    name: c.full_name,
    phone: contacts.get(c.id)?.phone ?? null,
    email: contacts.get(c.id)?.email ?? null,
    discountId: c.discount_id,
  }));
}

export type QuickClientResult =
  | { ok: true; client: ClientHit }
  | { ok: false; message: string; duplicates?: ClientHit[] };

export async function createQuickClient(input: {
  fullName: string;
  phone: string;
  email: string;
  ignoreDuplicates?: boolean;
}): Promise<QuickClientResult> {
  const fullName = input.fullName.trim().replace(/\s+/g, " ");
  if (fullName.length < 2 || fullName.length > 120) {
    return { ok: false, message: "Escreve o nome do cliente." };
  }
  const phone = input.phone.trim() ? normalizePhone(input.phone) : null;
  if (input.phone.trim() && !phone)
    return { ok: false, message: "Telemóvel inválido." };
  const email = input.email.trim().toLowerCase() || null;
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return { ok: false, message: "Email inválido." };
  }

  const supabase = await createClient();

  // Evitar fichas duplicadas: o mesmo telemóvel ou email já existe?
  if (!input.ignoreDuplicates && (phone || email)) {
    const { data: dups } = await supabase.rpc("client_duplicates", {
      p_phone: phone ?? undefined,
      p_email: email ?? undefined,
    });
    if (dups?.length) {
      return {
        ok: false,
        message: "Já existe uma ficha com este telemóvel ou email.",
        duplicates: dups.map((c) => ({
          id: c.id,
          name: c.full_name,
          phone: c.phone_e164,
          email: c.email,
        })),
      };
    }
  }

  const { data, error } = await supabase
    .from("clients")
    .insert({ full_name: fullName, phone_e164: phone, email })
    .select("id, full_name")
    .single();
  if (error || !data) {
    return {
      ok: false,
      message:
        error?.code === "42501"
          ? "Não tens permissão para criar clientes."
          : "Não foi possível criar o cliente.",
    };
  }
  return {
    ok: true,
    client: {
      id: data.id,
      name: data.full_name,
      phone,
      email,
    },
  };
}

// ---------------------------------------------------------------------------
// Marcar e reagendar
// ---------------------------------------------------------------------------
export type BookingResult =
  | {
      ok: true;
      id: string;
      /** Só nas séries ("Repetir"): quantas ficaram marcadas e os dias que não deu. */
      created?: number;
      skipped?: { dateKey: string; message: string; label?: string }[];
    }
  | {
      ok: false;
      kind: AgendaErrorKind | "invalid";
      message: string;
      /** A pessoa pode confirmar e repetir com esta opção ligada. */
      canForce?: "overlap" | "outside_hours";
    };

async function bookingOptions(serviceId: string) {
  const supabase = await createClient();
  const [{ data: service }, { data: perms }] = await Promise.all([
    supabase
      .from("services")
      .select("duration_min, price_cents, is_active")
      .eq("id", serviceId)
      .maybeSingle(),
    supabase.rpc("my_permissions"),
  ]);
  return { supabase, service, perms: perms ?? [] };
}

function failure(
  error: Parameters<typeof agendaError>[0],
  perms: string[],
): BookingResult {
  const e = agendaError(error);
  const canForce =
    e.kind === "conflict_staff"
      ? ("overlap" as const)
      : error?.hint === "outside_hours" &&
          perms.includes("agenda.outside_hours")
        ? ("outside_hours" as const)
        : undefined;
  return { ok: false, ...e, canForce };
}

export async function createAppointment(
  raw: Record<string, unknown>,
): Promise<BookingResult> {
  const parsed = parseBookingInput(raw);
  if (!parsed.ok) {
    return {
      ok: false,
      kind: "invalid",
      message: Object.values(parsed.errors)[0] ?? "Pedido inválido.",
    };
  }
  const b = parsed.value;
  const { supabase, service, perms } = await bookingOptions(b.serviceId);
  if (!service?.is_active)
    return {
      ok: false,
      kind: "rule",
      message: "Este serviço está desativado.",
    };

  const first = await insertAppointment(supabase, b, service, b.dateKey, null);
  if (first.error || !first.data) return failure(first.error, perms);
  await notifyClient(supabase, raw, [first.data.id], "created");
  await closeWaitlist(supabase, raw, first.data.id);
  return { ok: true, id: first.data.id };
}

type Supa = Awaited<ReturnType<typeof createClient>>;

/**
 * Marcação feita a partir da lista de espera: a entrada fecha com esta marcação.
 * Se falhar (ex.: outro cliente), a marcação fica feita na mesma.
 */
async function closeWaitlist(
  supabase: Supa,
  raw: Record<string, unknown>,
  appointmentId: string,
) {
  const id = typeof raw.waitlistId === "string" ? raw.waitlistId : "";
  if (!UUID.test(id)) return;
  await supabase
    .from("booking_waitlist")
    .update({ status: "booked", appointment_id: appointmentId })
    .eq("id", id)
    .eq("status", "open");
}

/**
 * "Avisar o cliente" ligado: põe o aviso na fila (email e, se ligou, na app). A BD
 * decide se o cliente recebe (email, consentimento, especialidade/profissional).
 * Se falhar, a marcação fica feita na mesma.
 */
async function notifyClient(
  supabase: Supa,
  raw: Record<string, unknown> | null,
  ids: string[],
  kind: "created" | "changed" | "cancelled",
  oldStart?: string,
) {
  if (!ids.length || (raw && raw.notifyClient !== true)) return;
  await supabase.rpc("messages_notify_booking", {
    p_ids: ids,
    p_kind: kind,
    ...(oldStart ? { p_old_start: oldStart } : {}),
  });
}

function insertAppointment(
  supabase: Supa,
  b: BookingInput,
  service: { duration_min: number; price_cents: number },
  dateKey: string,
  seriesId: string | null,
) {
  const { startsAt, endsAt } = bookingTimes(
    dateKey,
    b.time,
    service.duration_min,
  );
  return supabase
    .from("appointments")
    .insert({
      client_id: b.clientId,
      service_id: b.serviceId,
      staff_id: b.staffId,
      resource_id: b.resourceId,
      starts_at: startsAt,
      ends_at: endsAt,
      // Stand-by = «Por confirmar» com a hora do stand-by (a BD põe a hora certa).
      status: b.standby ? "pending" : "confirmed",
      standby_at: b.standby ? new Date().toISOString() : null,
      source: "staff",
      price_cents: service.price_cents,
      internal_note: b.internalNote || null,
      allow_overlap: b.allowOverlap,
      allow_outside_hours: b.allowOutsideHours,
      series_id: seriesId,
      discount_id: b.discountId,
    })
    .select("id")
    .single();
}

/**
 * "Repetir": a mesma marcação todas as semanas / de 2 em 2 / todos os meses até um dia.
 * A primeira tem de dar (como uma marcação normal). As seguintes que não derem
 * (profissional ocupado, sala cheia, dia fechado…) ficam numa lista para a receção.
 */
export async function createAppointmentSeries(
  raw: Record<string, unknown>,
  repeat: { frequency: Frequency; until: string },
): Promise<BookingResult> {
  const parsed = parseBookingInput(raw);
  if (!parsed.ok) {
    return {
      ok: false,
      kind: "invalid",
      message: Object.values(parsed.errors)[0] ?? "Pedido inválido.",
    };
  }
  if (!isFrequency(repeat?.frequency) || !isDateKey(String(repeat?.until)))
    return {
      ok: false,
      kind: "invalid",
      message: "Escolhe como repetir e até quando.",
    };
  const b = parsed.value;
  const dates = seriesDates(b.dateKey, repeat.frequency, repeat.until);
  if (dates.length < 2)
    return {
      ok: false,
      kind: "invalid",
      message:
        "Com essa data final só há uma marcação. Escolhe uma data mais à frente.",
    };

  const { supabase, service, perms } = await bookingOptions(b.serviceId);
  if (!service?.is_active)
    return {
      ok: false,
      kind: "rule",
      message: "Este serviço está desativado.",
    };

  const seriesId = crypto.randomUUID();
  const first = await insertAppointment(
    supabase,
    b,
    service,
    dates[0],
    seriesId,
  );
  if (first.error || !first.data) return failure(first.error, perms);

  // A sobreposição forçada vale só para a primeira; as outras seguem as regras normais.
  const rest = { ...b, allowOverlap: false, allowOutsideHours: false };
  const skipped: { dateKey: string; message: string }[] = [];
  const ids = [first.data.id];
  for (const d of dates.slice(1)) {
    const r = await insertAppointment(supabase, rest, service, d, seriesId);
    if (r.error || !r.data)
      skipped.push({ dateKey: d, message: agendaError(r.error).message });
    else ids.push(r.data.id);
  }
  // Um só aviso com a lista das datas.
  await notifyClient(supabase, raw, ids, "created");
  await closeWaitlist(supabase, raw, first.data.id);
  return { ok: true, id: first.data.id, created: ids.length, skipped };
}

export type ChainExtra = {
  serviceId: string;
  staffId: string;
  resourceId: string;
  discountId: string;
};

/**
 * Vários serviços seguidos (ex.: fisioterapia e depois massagem): cada um é uma
 * marcação normal que começa quando a anterior acaba. A primeira tem de dar; as
 * seguintes que não derem ficam numa lista (como no "Repetir").
 */
export async function createAppointmentChain(
  raw: Record<string, unknown>,
  extras: ChainExtra[],
): Promise<BookingResult> {
  const parsed = parseBookingInput(raw);
  if (!parsed.ok) {
    return {
      ok: false,
      kind: "invalid",
      message: Object.values(parsed.errors)[0] ?? "Pedido inválido.",
    };
  }
  const list = Array.isArray(extras) ? extras.slice(0, 5) : [];
  if (
    !list.length ||
    list.some(
      (e) =>
        !isUuid(e?.serviceId) ||
        !isUuid(e?.staffId) ||
        (e.resourceId && !isUuid(e.resourceId)) ||
        (e.discountId && !isUuid(e.discountId)),
    )
  )
    return {
      ok: false,
      kind: "invalid",
      message: "Escolhe o serviço e o profissional de cada serviço a seguir.",
    };

  const b = parsed.value;
  const supabase = await createClient();
  const [{ data: services }, { data: perms }] = await Promise.all([
    supabase
      .from("services")
      .select("id, name, duration_min, price_cents, is_active")
      .in("id", [b.serviceId, ...list.map((e) => e.serviceId)]),
    supabase.rpc("my_permissions"),
  ]);
  const byId = new Map((services ?? []).map((s) => [s.id, s]));
  const steps = [
    { ...b },
    ...list.map((e) => ({
      ...b,
      serviceId: e.serviceId,
      staffId: e.staffId,
      resourceId: e.resourceId || null,
      discountId: e.discountId || null,
      // A sobreposição/fora do horário confirmada vale só para a primeira.
      allowOverlap: false,
      allowOutsideHours: false,
    })),
  ];
  if (steps.some((st) => !byId.get(st.serviceId)?.is_active))
    return {
      ok: false,
      kind: "rule",
      message: "Um dos serviços está desativado.",
    };
  const starts = chainStarts(
    b.time,
    steps.map((st) => byId.get(st.serviceId)!.duration_min),
  );
  if (!starts)
    return {
      ok: false,
      kind: "invalid",
      message: "Os serviços seguidos passam da meia-noite.",
    };

  const first = await insertAppointment(
    supabase,
    b,
    byId.get(b.serviceId)!,
    b.dateKey,
    null,
  );
  if (first.error || !first.data) return failure(first.error, perms ?? []);
  const ids = [first.data.id];
  const skipped: { dateKey: string; message: string; label: string }[] = [];
  for (let i = 1; i < steps.length; i++) {
    const st = { ...steps[i], time: starts[i] };
    const service = byId.get(st.serviceId)!;
    const r = await insertAppointment(supabase, st, service, b.dateKey, null);
    if (r.error || !r.data)
      skipped.push({
        dateKey: b.dateKey,
        label: `${starts[i]} · ${service.name}`,
        message: agendaError(r.error).message,
      });
    else ids.push(r.data.id);
  }
  // Um só aviso ao cliente com todas as marcações.
  await notifyClient(supabase, raw, ids, "created");
  await closeWaitlist(supabase, raw, first.data.id);
  return { ok: true, id: first.data.id, created: ids.length, skipped };
}

/** Cancela esta marcação e as seguintes da mesma série (só as que ainda não aconteceram). */
export async function cancelSeriesFrom(
  id: string,
  notify = false,
): Promise<ActionResult & { count?: number }> {
  if (!UUID.test(id))
    return { ok: false, kind: "invalid", message: "Pedido inválido." };
  const supabase = await createClient();
  const { data: appt } = await supabase
    .from("appointments")
    .select("series_id, starts_at")
    .eq("id", id)
    .maybeSingle();
  if (!appt?.series_id)
    return {
      ok: false,
      kind: "invalid",
      message: "Esta marcação não faz parte de uma série.",
    };
  const { data, error } = await supabase
    .from("appointments")
    .update({
      status: "cancelled_on_time",
      cancel_reason: "Série cancelada pela equipa",
    })
    .eq("series_id", appt.series_id)
    .gte("starts_at", appt.starts_at)
    .in("status", ["pending", "confirmed"])
    .select("id");
  if (error) return { ok: false, ...agendaError(error) };
  if (!data?.length) return NOT_ALLOWED;
  if (notify === true)
    await notifyClient(
      supabase,
      null,
      data.map((a) => a.id),
      "cancelled",
    );
  return { ok: true, count: data.length };
}

export async function rescheduleAppointment(
  id: string,
  raw: Record<string, unknown>,
): Promise<BookingResult> {
  if (!isUuid(id))
    return { ok: false, kind: "invalid", message: "Pedido inválido." };
  const parsed = parseBookingInput(raw);
  if (!parsed.ok) {
    return {
      ok: false,
      kind: "invalid",
      message: Object.values(parsed.errors)[0] ?? "Pedido inválido.",
    };
  }
  const b = parsed.value;
  const { supabase, service, perms } = await bookingOptions(b.serviceId);
  if (!service)
    return { ok: false, kind: "rule", message: "Serviço não encontrado." };

  const { startsAt, endsAt } = bookingTimes(
    b.dateKey,
    b.time,
    service.duration_min,
  );
  const { data: before } = await supabase
    .from("appointments")
    .select("starts_at")
    .eq("id", id)
    .maybeSingle();
  const { data, error } = await supabase
    .from("appointments")
    .update({
      service_id: b.serviceId,
      staff_id: b.staffId,
      resource_id: b.resourceId,
      starts_at: startsAt,
      ends_at: endsAt,
      allow_overlap: b.allowOverlap,
      allow_outside_hours: b.allowOutsideHours,
    })
    .eq("id", id)
    .select("id");
  if (error) return failure(error, perms);
  if (!data?.length) {
    return {
      ok: false,
      kind: "forbidden",
      message: "Não tens permissão para alterar esta marcação.",
    };
  }
  // Só avisa se a hora mudou (mudar sala ou serviço não interessa ao cliente).
  if (
    before &&
    new Date(before.starts_at).getTime() !== new Date(startsAt).getTime()
  )
    await notifyClient(supabase, raw, [id], "changed", before.starts_at);
  return { ok: true, id };
}

/** Aplicar, mudar ou tirar o desconto de uma marcação (o valor é calculado na BD). */
export async function setAppointmentDiscount(
  id: string,
  discountId: string | null,
): Promise<ActionResult> {
  if (!UUID.test(id) || (discountId !== null && !UUID.test(discountId)))
    return { ok: false, kind: "invalid", message: "Pedido inválido." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("appointments")
    .update({ discount_id: discountId })
    .eq("id", id)
    .select("id");
  if (error) return { ok: false, ...agendaError(error) };
  if (!data?.length) return NOT_ALLOWED;
  return { ok: true };
}

/**
 * Janela da marcação: para onde levam «Declaração de inaptidão» e «Pedido de
 * sessões» desta pessoa (ficha clínica, página da marcação ou não dá). Não abre a
 * ficha clínica nem regista consulta; a BD confirma tudo ao emitir.
 */
export async function appointmentDocumentAccess(
  appointmentId: string,
): Promise<Record<AppointmentDocument, DocumentRoute> | null> {
  if (!isUuid(appointmentId)) return null;
  const supabase = await createClient();
  const { data } = await supabase.rpc("appointment_document_access", {
    p_appointment: appointmentId,
  });
  const access = parseDocumentAccess(data);
  if (!access) return null;
  return {
    unfitness: documentRoute("unfitness", access),
    session_request: documentRoute("session_request", access),
  };
}

const APPT_DOC_ERRORS: Record<string, string> = {
  document_reason: "Indica o motivo (pelo menos 5 letras): fica registado.",
  not_allowed: "O teu acesso não inclui emitir este documento.",
  document_physio: "O pedido de sessões é só das marcações de Fisioterapia.",
  document_cancelled: "A marcação está cancelada.",
  document_kind: "Pedido inválido.",
};

/**
 * Emite a declaração de inaptidão ou o pedido de sessões a partir da marcação
 * (administrador e receção sempre; quem acompanha; outros com motivo). Assina
 * quem o faz. A BD decide e regista tudo (`appointment_document_create`).
 */
export async function createAppointmentDocument(input: {
  appointmentId: string;
  kind: AppointmentDocument;
  title: string;
  body: string;
  periodFrom: string;
  periodTo: string;
  reason: string;
}): Promise<
  { ok: true; id: string; clientId: string } | { ok: false; message: string }
> {
  const title = String(input?.title ?? "").trim();
  const body = String(input?.body ?? "").trim();
  if (
    !isUuid(input?.appointmentId) ||
    (input.kind !== "unfitness" && input.kind !== "session_request")
  )
    return { ok: false, message: "Pedido inválido." };
  if (title.length < 2 || title.length > 120)
    return { ok: false, message: "Escreve o título." };
  if (body.length < 10 || body.length > 20000)
    return { ok: false, message: "Escreve o texto do documento." };
  const from = input.kind === "unfitness" ? input.periodFrom : "";
  const to = input.kind === "unfitness" ? input.periodTo : "";
  if (
    input.kind === "unfitness" &&
    (!isDateKey(from) || !isDateKey(to) || to < from)
  )
    return { ok: false, message: "Indica o período (de… até…)." };
  const reason = String(input.reason ?? "")
    .trim()
    .slice(0, 300);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("appointment_document_create", {
    p_appointment: input.appointmentId,
    p_kind: input.kind,
    p_title: title,
    p_body: body,
    p_from: (from || null) as string,
    p_to: (to || null) as string,
    ...(reason ? { p_reason: reason } : {}),
  });
  if (error || !data)
    return {
      ok: false,
      message:
        APPT_DOC_ERRORS[error?.hint ?? ""] ??
        "Não foi possível emitir o documento. Tenta outra vez.",
    };
  const { data: appt } = await supabase
    .from("appointments")
    .select("client_id")
    .eq("id", input.appointmentId)
    .maybeSingle();
  return { ok: true, id: data, clientId: appt?.client_id ?? "" };
}

export type FreeSlot = { dateKey: string; time: string; staffId: string };

/**
 * «Próxima vaga»: as primeiras horas livres para o serviço (com o profissional
 * escolhido ou com qualquer um que o faça). Só sugere; marcar passa pelas regras de sempre.
 */
export async function nextFreeSlots(
  serviceId: string,
  staffId: string | null,
): Promise<{ ok: true; slots: FreeSlot[] } | { ok: false; message: string }> {
  if (!isUuid(serviceId) || (staffId !== null && !isUuid(staffId)))
    return { ok: false, message: "Pedido inválido." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("agenda_next_slots", {
    p_service: serviceId,
    p_staff: staffId ?? undefined,
    // Com «qualquer um» pede mais e fica uma hora de cada (a de quem vem primeiro).
    p_limit: staffId ? 6 : 20,
  });
  if (error)
    return {
      ok: false,
      message: "Não foi possível procurar as horas livres. Tenta outra vez.",
    };
  const seen = new Set<string>();
  const slots: FreeSlot[] = [];
  for (const s of data ?? []) {
    const at = new Date(s.starts_at);
    const slot = {
      dateKey: dateKeyOf(at),
      time: minutesToTime(localMinutes(at)),
      staffId: s.staff_id,
    };
    const key = `${slot.dateKey} ${slot.time}`;
    if (seen.has(key)) continue;
    seen.add(key);
    slots.push(slot);
    if (slots.length === 6) break;
  }
  return { ok: true, slots };
}
