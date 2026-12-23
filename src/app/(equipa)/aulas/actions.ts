"use server";

import { refresh, updateTag } from "next/cache";
import { SITE_CACHE_TAG } from "@/lib/site/data";
import { issueQueuedInvoices } from "@/lib/billing/auto-invoice";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/agenda/booking";
import { isDateKey } from "@/lib/time/lisbon";
import {
  parsePayment,
  parsePlan,
  parseTemplate,
  type PaymentInput,
  type PlanInput,
  type TemplateInput,
} from "@/lib/pilates/forms";
import {
  METHOD_LABEL,
  pilatesError,
  type EnrollmentKind,
  type PaymentMethod,
} from "@/lib/pilates/labels";
import { formatEuros } from "@/lib/money";
import { formatDateKey } from "@/lib/time/format";
import { loadPlanSuggestion } from "@/lib/pilates/queries";
import {
  parseSingleSession,
  type SingleSessionInput,
} from "@/lib/pilates/slot";
import type { PlanSuggestion } from "@/lib/pilates/products";

type R = { ok: boolean; message: string };
/** Resposta das ações dos lugares fixos: com a proposta para a mensalidade. */
type MembershipR = R & { plan?: PlanSuggestion | null };
const BAD: R = { ok: false, message: "Pedido inválido." };
const str = (v: unknown) => (typeof v === "string" ? v : "");

async function rpc(
  fn: string,
  args: Record<string, unknown>,
  done: string,
): Promise<R> {
  const supabase = await createClient();
  // Nomes das funções vêm só deste ficheiro.
  const { error } = await supabase.rpc(fn as never, args as never);
  if (error) return { ok: false, message: pilatesError(error) };
  refresh();
  return { ok: true, message: done };
}

// --- Aulas -------------------------------------------------------------------
export async function enroll(
  sessionId: string,
  clientId: string,
  kind: EnrollmentKind,
): Promise<R> {
  if (
    !isUuid(sessionId) ||
    !isUuid(clientId) ||
    !["single", "makeup", "trial"].includes(kind)
  )
    return BAD;
  return rpc(
    "pilates_enroll",
    { p_session: sessionId, p_client: clientId, p_kind: kind },
    "Inscrito.",
  );
}

export async function cancelEnrollment(
  enrollmentId: string,
  forceOnTime: boolean,
): Promise<R> {
  if (!isUuid(enrollmentId)) return BAD;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("pilates_cancel_enrollment", {
    p_enrollment: enrollmentId,
    p_force_on_time: forceOnTime === true,
  });
  if (error) return { ok: false, message: pilatesError(error) };
  refresh();
  return {
    ok: true,
    message:
      data === "cancelled_on_time"
        ? "Desmarcado a tempo: ficou com uma reposição (ou recuperou a que usou)."
        : "Desmarcado com menos de 24 h: perde a aula.",
  };
}

export async function setAttendance(
  enrollmentId: string,
  status: "booked" | "attended" | "no_show",
): Promise<R> {
  if (
    !isUuid(enrollmentId) ||
    !["booked", "attended", "no_show"].includes(status)
  )
    return BAD;
  return rpc(
    "pilates_set_attendance",
    { p_enrollment: enrollmentId, p_status: status },
    "Guardado.",
  );
}

export async function cancelSession(
  sessionId: string,
  reason: string,
): Promise<R> {
  if (!isUuid(sessionId)) return BAD;
  const r = str(reason).trim();
  if (r.length < 3) return { ok: false, message: "Escreve o motivo." };
  return rpc(
    "pilates_cancel_session",
    { p_session: sessionId, p_reason: r.slice(0, 200) },
    "Aula cancelada. Os inscritos ficaram com reposição.",
  );
}

export async function updateSession(
  sessionId: string,
  capacity: number,
  staffId: string,
): Promise<R> {
  if (
    !isUuid(sessionId) ||
    !isUuid(staffId) ||
    !Number.isInteger(capacity) ||
    capacity < 1 ||
    capacity > 50
  )
    return BAD;
  return rpc(
    "pilates_update_session",
    { p_session: sessionId, p_capacity: capacity, p_staff: staffId },
    "Guardado.",
  );
}

// --- Lista de espera -------------------------------------------------------------
export async function waitlistAdd(
  clientId: string,
  target: { sessionId?: string; templateId?: string },
): Promise<R> {
  const s = target?.sessionId ?? null;
  const t = target?.templateId ?? null;
  if (
    !isUuid(clientId) ||
    (s && !isUuid(s)) ||
    (t && !isUuid(t)) ||
    !!s === !!t
  )
    return BAD;
  return rpc(
    "pilates_waitlist_add",
    { p_client: clientId, p_session: s, p_template: t },
    "Ficou na lista de espera.",
  );
}

export async function waitlistAccept(entryId: string): Promise<R> {
  if (!isUuid(entryId)) return BAD;
  return rpc("pilates_waitlist_accept", { p_entry: entryId }, "Vaga aceite.");
}

export async function waitlistCancel(entryId: string): Promise<R> {
  if (!isUuid(entryId)) return BAD;
  return rpc(
    "pilates_waitlist_cancel",
    { p_entry: entryId },
    "Saiu da lista de espera.",
  );
}

/** Aula só num dia (sem turma), a partir da agenda do Pilates. */
export async function createSingleSession(
  values: SingleSessionInput,
): Promise<R & { id?: string }> {
  const parsed = parseSingleSession({
    serviceId: str(values?.serviceId),
    staffId: str(values?.staffId),
    resourceId: str(values?.resourceId),
    day: str(values?.day),
    time: str(values?.time),
    durationMin: str(values?.durationMin),
    capacity: str(values?.capacity),
  });
  if (!parsed.ok) return parsed;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc(
    "pilates_session_create",
    parsed.args,
  );
  if (error) return { ok: false, message: pilatesError(error) };
  refresh();
  return { ok: true, message: "Aula criada.", id: data };
}

// --- Turmas e lugares fixos ------------------------------------------------------
export async function saveTemplate(input: {
  id?: string;
  values: TemplateInput;
}): Promise<R> {
  if (input?.id !== undefined && !isUuid(input.id)) return BAD;
  const v = input?.values;
  const parsed = parseTemplate({
    name: str(v?.name),
    serviceId: str(v?.serviceId),
    staffId: str(v?.staffId),
    resourceId: str(v?.resourceId),
    weekday: str(v?.weekday),
    startTime: str(v?.startTime),
    durationMin: str(v?.durationMin),
    capacity: str(v?.capacity),
    opensDaysBefore: str(v?.opensDaysBefore),
    startsOn: str(v?.startsOn),
    endsOn: str(v?.endsOn),
    isActive: v?.isActive !== false,
  });
  if (!parsed.ok) return parsed;
  const supabase = await createClient();
  const q = input.id
    ? supabase.from("class_templates").update(parsed.row).eq("id", input.id)
    : supabase.from("class_templates").insert(parsed.row);
  const { data, error } = await q.select("id");
  if (error) return { ok: false, message: pilatesError(error) };
  if (!data?.length)
    return { ok: false, message: "Não tens permissão para isto." };
  const { data: problems } = await supabase.rpc("pilates_ensure_sessions");
  // O site mostra o horário das turmas.
  updateTag(SITE_CACHE_TAG);
  refresh();
  const mine = (problems ?? []).filter((p) => p.template_id === data[0].id);
  return {
    ok: true,
    message: mine.length
      ? `Guardado, mas ${mine.length} aula(s) não foram criadas (ex.: ${mine[0].day}: ${mine[0].problem})`
      : input.id
        ? "Turma atualizada."
        : "Turma criada. As aulas das próximas semanas já estão na lista.",
  };
}

/** Mensalidades em vigor a partir de um dia (para saber se o lugar fixo criou uma). */
async function openPlanIds(clientId: string, day: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("pilates_plans")
    .select("id")
    .eq("client_id", clientId)
    .is("cancelled_at", null)
    .or(`ends_on.is.null,ends_on.gte.${day}`);
  return new Set((data ?? []).map((p) => p.id));
}

export async function addMembership(
  templateId: string,
  clientId: string,
  startsOn: string,
): Promise<MembershipR> {
  if (!isUuid(templateId) || !isUuid(clientId) || !isDateKey(str(startsOn)))
    return BAD;
  const before = await openPlanIds(clientId, startsOn);
  const r = await rpc(
    "pilates_add_membership",
    { p_template: templateId, p_client: clientId, p_starts_on: startsOn },
    "Lugar fixo criado e inscrito nas próximas aulas.",
  );
  if (!r.ok) return r;
  // A mensalidade cria-se sozinha no primeiro lugar fixo (preço da tabela).
  const supabase = await createClient();
  const { data: created } = await supabase
    .from("pilates_plans")
    .select("id, monthly_price_cents, product:pilates_products(name)")
    .eq("client_id", clientId)
    .is("cancelled_at", null)
    .or(`ends_on.is.null,ends_on.gte.${startsOn}`);
  const fresh = (created ?? []).find((p) => !before.has(p.id));
  const product = Array.isArray(fresh?.product)
    ? fresh.product[0]
    : fresh?.product;
  const plan = await loadPlanSuggestion(clientId);
  return {
    ok: true,
    message: fresh
      ? `${r.message} ${product?.name ?? "Mensalidade"} criada (${formatEuros(fresh.monthly_price_cents)}).`
      : r.message,
    plan,
  };
}

export async function endMembership(
  membershipId: string,
  lastDay: string,
): Promise<MembershipR> {
  if (!isUuid(membershipId) || !isDateKey(str(lastDay))) return BAD;
  const supabase = await createClient();
  const { data: m } = await supabase
    .from("class_memberships")
    .select("client_id")
    .eq("id", membershipId)
    .maybeSingle();
  const r = await rpc(
    "pilates_end_membership",
    { p_membership: membershipId, p_last_day: lastDay },
    "Lugar fixo terminado. Se houver lista de espera, o lugar foi oferecido.",
  );
  if (!r.ok || !m) return r;
  const plan = await loadPlanSuggestion(m.client_id);
  // Saiu do Pilates: a base de dados já terminou a mensalidade no fim do mês.
  const left =
    plan && plan.spots === 0 && plan.planEndsOn
      ? ` Deixou o Pilates: a mensalidade termina a ${formatDateKey(plan.planEndsOn)}.`
      : "";
  return { ok: true, message: r.message + left, plan };
}

/** Proposta de mensalidade para um cliente (depois de mudar os lugares fixos). */
export async function planCheck(
  clientId: string,
): Promise<PlanSuggestion | null> {
  if (!isUuid(clientId)) return null;
  return loadPlanSuggestion(clientId);
}

// --- Mensalidades e pagamentos -----------------------------------------------------
/**
 * Cria ou muda a mensalidade a partir de um dia (a anterior termina na véspera).
 * Preço diferente da tabela exige motivo (a base de dados confirma).
 */
export async function savePlan(values: PlanInput): Promise<R> {
  const parsed = parsePlan({
    clientId: str(values?.clientId),
    productId: str(values?.productId),
    price: str(values?.price),
    reason: str(values?.reason),
    startsOn: str(values?.startsOn),
  });
  if (!parsed.ok) return parsed;
  const supabase = await createClient();
  const { data: before } = await supabase
    .from("pilates_plans")
    .select("id")
    .eq("client_id", parsed.value.clientId)
    .is("cancelled_at", null)
    .limit(1);
  const { error } = await supabase.rpc("pilates_plan_set", {
    p_client: parsed.value.clientId,
    p_product: parsed.value.productId,
    p_price_cents: parsed.value.priceCents,
    p_reason: parsed.value.reason ?? (null as unknown as string),
    p_from: parsed.value.startsOn,
  });
  if (error)
    return {
      ok: false,
      message:
        error.code === "23P01"
          ? "Este cliente já tem uma mensalidade nessas datas."
          : pilatesError(error),
    };
  refresh();
  return {
    ok: true,
    message: before?.length
      ? `Mensalidade mudada a partir de ${formatDateKey(parsed.value.startsOn)}.`
      : "Mensalidade criada.",
  };
}

export async function endPlan(planId: string, endsOn: string): Promise<R> {
  if (!isUuid(planId) || !isDateKey(str(endsOn))) return BAD;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("pilates_plans")
    .update({ ends_on: endsOn })
    .eq("id", planId)
    .select("id");
  if (error)
    return { ok: false, message: pilatesError(error, "Data inválida.") };
  if (!data?.length)
    return { ok: false, message: "Não tens permissão para isto." };
  refresh();
  return { ok: true, message: "Mensalidade terminada." };
}

export async function registerPayment(values: PaymentInput): Promise<R> {
  const parsed = parsePayment({
    clientId: str(values?.clientId),
    kind: str(values?.kind) as PaymentInput["kind"],
    productId: str(values?.productId),
    planId: str(values?.planId),
    periodMonth: str(values?.periodMonth),
    amount: str(values?.amount),
    method: str(values?.method) as PaymentInput["method"],
    paidOn: str(values?.paidOn),
    note: str(values?.note),
  });
  if (!parsed.ok) return parsed;
  const supabase = await createClient();
  const { error } = await supabase.from("manual_payments").insert(parsed.row);
  if (error)
    return {
      ok: false,
      message:
        error.code === "23505" ? "Este mês já está pago." : pilatesError(error),
    };
  const note = await issueQueuedInvoices();
  refresh();
  return {
    ok: true,
    message: `Pagamento registado. ${note ?? "Emite a fatura-recibo no programa de faturação."}`,
  };
}

/**
 * Pagar vários meses de uma vez: um pagamento por mês, com o preço da mensalidade
 * (cada um aparece na Caixa com o seu mês e pode ir na mesma fatura-recibo).
 */
export async function payMonths(values: {
  clientId: string;
  months: string[];
  method: string;
  paidOn: string;
  note: string;
}): Promise<R> {
  const months = Array.isArray(values?.months)
    ? values.months.filter((m) => typeof m === "string" && isDateKey(m))
    : [];
  if (!isUuid(str(values?.clientId)) || months.length === 0)
    return { ok: false, message: "Escolhe pelo menos um mês." };
  if (months.length > 12)
    return { ok: false, message: "No máximo 12 meses de cada vez." };
  if (!(str(values?.method) in METHOD_LABEL))
    return { ok: false, message: "Escolhe como pagou." };
  if (!isDateKey(str(values?.paidOn)))
    return { ok: false, message: "Data do pagamento inválida." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("pilates_pay_months", {
    p_client: values.clientId,
    p_months: months,
    p_method: values.method as PaymentMethod,
    p_paid_on: values.paidOn,
    p_note: str(values?.note).slice(0, 200),
  });
  if (error) return { ok: false, message: pilatesError(error) };
  const note = await issueQueuedInvoices();
  refresh();
  const n = data?.length ?? months.length;
  return {
    ok: true,
    message: `${n === 1 ? "1 mês pago" : `${n} meses pagos`}. ${note ?? "Emite a fatura-recibo no programa de faturação."}`,
  };
}

export async function voidPayment(
  paymentId: string,
  reason: string,
): Promise<R> {
  if (!isUuid(paymentId)) return BAD;
  return rpc(
    "payment_void",
    { p_payment: paymentId, p_reason: str(reason).slice(0, 200) },
    "Pagamento anulado.",
  );
}

// --- Reposições (exceções) --------------------------------------------------------
export async function grantMakeup(clientId: string, note: string): Promise<R> {
  if (!isUuid(clientId)) return BAD;
  return rpc(
    "pilates_grant_makeup",
    { p_client: clientId, p_note: str(note).slice(0, 200) },
    "Reposição dada.",
  );
}

export async function voidMakeup(grantId: number, note: string): Promise<R> {
  if (!Number.isInteger(grantId) || grantId < 1) return BAD;
  return rpc(
    "pilates_void_makeup",
    { p_grant: grantId, p_note: str(note).slice(0, 200) },
    "Reposição anulada.",
  );
}

// --- Definições ------------------------------------------------------------------
export async function savePilatesSettings(
  input: Record<string, string>,
): Promise<R> {
  const n = (k: string, min: number, max: number) => {
    const v = str(input?.[k]).trim();
    if (!/^\d+$/.test(v)) return NaN;
    const x = Number(v);
    return x >= min && x <= max ? x : NaN;
  };
  const row = {
    cancel_notice_hours: n("cancelNoticeHours", 0, 168),
    makeup_valid_months: n("makeupValidMonths", 1, 12),
    waitlist_session_offer_minutes: n("sessionOfferHours", 1, 24) * 60,
    waitlist_spot_offer_hours: n("spotOfferHours", 1, 168),
    weeks_ahead: n("weeksAhead", 1, 26),
    weeks_per_month: n("weeksPerMonth", 1, 5),
    monthly_due_day: n("monthlyDueDay", 1, 28),
  };
  if (Object.values(row).some((x) => Number.isNaN(x)))
    return {
      ok: false,
      message: "Confere os valores (só números inteiros dentro dos limites).",
    };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("pilates_settings")
    .update(row)
    .eq("id", true)
    .select("id");
  if (error) return { ok: false, message: pilatesError(error) };
  if (!data?.length)
    return { ok: false, message: "Não tens permissão para isto." };
  refresh();
  return { ok: true, message: "Regras do Pilates guardadas." };
}
