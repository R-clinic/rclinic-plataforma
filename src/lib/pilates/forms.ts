import { parseEurosToCents } from "@/lib/money";
import { isDateKey } from "@/lib/time/lisbon";
import type { PaymentKind, PaymentMethod } from "./labels";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type TemplateInput = {
  name: string;
  serviceId: string;
  staffId: string;
  resourceId: string;
  weekday: string;
  startTime: string;
  durationMin: string;
  capacity: string;
  opensDaysBefore: string;
  startsOn: string;
  endsOn: string;
  isActive: boolean;
};

export type TemplateRow = {
  name: string;
  service_id: string;
  staff_id: string;
  resource_id: string;
  weekday: number;
  start_time: string;
  duration_min: number;
  capacity: number;
  opens_days_before: number | null;
  starts_on: string;
  ends_on: string | null;
  is_active: boolean;
};

const int = (s: string) => (/^\d+$/.test(s.trim()) ? Number(s.trim()) : NaN);

export function parseTemplate(
  v: TemplateInput,
): { ok: true; row: TemplateRow } | { ok: false; message: string } {
  const name = v.name.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 80)
    return {
      ok: false,
      message: "Dá um nome à turma (ex.: Pilates segunda 18h).",
    };
  if (!UUID.test(v.serviceId))
    return { ok: false, message: "Escolhe o serviço." };
  if (!UUID.test(v.staffId))
    return { ok: false, message: "Escolhe o instrutor." };
  if (!UUID.test(v.resourceId))
    return { ok: false, message: "Escolhe o estúdio." };
  const weekday = int(v.weekday);
  if (!(weekday >= 1 && weekday <= 7))
    return { ok: false, message: "Escolhe o dia da semana." };
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(v.startTime))
    return { ok: false, message: "Hora inválida." };
  const duration = int(v.durationMin);
  if (!(duration >= 15 && duration <= 240))
    return { ok: false, message: "Duração entre 15 e 240 minutos." };
  const capacity = int(v.capacity);
  if (!(capacity >= 1 && capacity <= 50))
    return { ok: false, message: "Lotação entre 1 e 50." };
  let opens: number | null = null;
  if (v.opensDaysBefore.trim()) {
    opens = int(v.opensDaysBefore);
    if (!(opens >= 0 && opens <= 60))
      return {
        ok: false,
        message: "Inscrições abrem entre 0 e 60 dias antes.",
      };
  }
  if (!isDateKey(v.startsOn))
    return { ok: false, message: "Escolhe a data de início." };
  if (v.endsOn && !isDateKey(v.endsOn))
    return { ok: false, message: "Data de fim inválida." };
  if (v.endsOn && v.endsOn < v.startsOn)
    return { ok: false, message: "O fim tem de ser depois do início." };
  return {
    ok: true,
    row: {
      name,
      service_id: v.serviceId,
      staff_id: v.staffId,
      resource_id: v.resourceId,
      weekday,
      start_time: v.startTime,
      duration_min: duration,
      capacity,
      opens_days_before: opens,
      starts_on: v.startsOn,
      ends_on: v.endsOn || null,
      is_active: v.isActive,
    },
  };
}

export type PlanInput = {
  clientId: string;
  classesPerWeek: string;
  price: string;
  startsOn: string;
  note: string;
};

export function parsePlan(v: PlanInput):
  | {
      ok: true;
      row: {
        client_id: string;
        classes_per_week: number;
        monthly_price_cents: number;
        starts_on: string;
        note: string | null;
      };
    }
  | { ok: false; message: string } {
  if (!UUID.test(v.clientId))
    return { ok: false, message: "Escolhe o cliente." };
  const cpw = int(v.classesPerWeek);
  if (!(cpw >= 1 && cpw <= 5))
    return { ok: false, message: "Escolhe quantas vezes por semana." };
  const cents = parseEurosToCents(v.price);
  if (cents === null)
    return { ok: false, message: "Preço inválido (ex.: 45,00)." };
  if (!isDateKey(v.startsOn))
    return { ok: false, message: "Escolhe a data de início." };
  const note = v.note.trim();
  if (note.length > 200)
    return { ok: false, message: "Nota com no máximo 200 caracteres." };
  return {
    ok: true,
    row: {
      client_id: v.clientId,
      classes_per_week: cpw,
      monthly_price_cents: cents,
      starts_on: v.startsOn,
      note: note || null,
    },
  };
}

export type PaymentInput = {
  clientId: string;
  kind: PaymentKind;
  planId?: string;
  periodMonth?: string;
  amount: string;
  method: PaymentMethod;
  paidOn: string;
  note: string;
};

const METHODS: PaymentMethod[] = ["cash", "mbway", "card", "transfer", "other"];
const KINDS: PaymentKind[] = [
  "pilates_monthly",
  "pilates_single",
  "pilates_adjustment",
  "other",
];

export function parsePayment(v: PaymentInput):
  | {
      ok: true;
      row: {
        client_id: string;
        kind: PaymentKind;
        plan_id: string | null;
        period_month: string | null;
        amount_cents: number;
        method: PaymentMethod;
        paid_on: string;
        note: string | null;
      };
    }
  | { ok: false; message: string } {
  if (!UUID.test(v.clientId))
    return { ok: false, message: "Escolhe o cliente." };
  if (!KINDS.includes(v.kind))
    return { ok: false, message: "Escolhe o tipo de pagamento." };
  if (!METHODS.includes(v.method))
    return { ok: false, message: "Escolhe como pagou." };
  const cents = parseEurosToCents(v.amount);
  if (!cents) return { ok: false, message: "Valor inválido (ex.: 45,00)." };
  if (!isDateKey(v.paidOn))
    return { ok: false, message: "Data do pagamento inválida." };
  let plan: string | null = null;
  let month: string | null = null;
  if (v.kind === "pilates_monthly") {
    if (!v.planId || !UUID.test(v.planId))
      return { ok: false, message: "Mensalidade inválida." };
    if (!v.periodMonth || !/^\d{4}-\d{2}-01$/.test(v.periodMonth))
      return { ok: false, message: "Mês inválido." };
    plan = v.planId;
    month = v.periodMonth;
  }
  const note = v.note.trim();
  if (note.length > 200)
    return { ok: false, message: "Nota com no máximo 200 caracteres." };
  return {
    ok: true,
    row: {
      client_id: v.clientId,
      kind: v.kind,
      plan_id: plan,
      period_month: month,
      amount_cents: cents,
      method: v.method,
      paid_on: v.paidOn,
      note: note || null,
    },
  };
}
