import { formatShortDateTime } from "@/lib/time/format";
import { STATUS_LABELS, type AppointmentStatus } from "./types";

/**
 * Marcações em stand-by (pedido do Rodrigo, 2026-12-22): a receção guarda uma hora para
 * um cliente que ainda não confirmou que vem. A hora fica ocupada, a agenda mostra-a às
 * riscas e **nada é enviado ao cliente** (nem aviso, nem lembrete) até a receção carregar
 * em «Confirmar». Sem resposta, fica guardada até a receção decidir.
 */
export const STANDBY_LABEL = "Stand-by";

type WithStandby = { status: AppointmentStatus; standbyAt: string | null };

export function isStandby(a: WithStandby): boolean {
  return Boolean(a.standbyAt) && a.status === "pending";
}

/** Nome do estado a mostrar: «Stand-by» em vez de «Por confirmar» quando está em stand-by. */
export function statusLabel(a: WithStandby): string {
  return isStandby(a) ? STANDBY_LABEL : STATUS_LABELS[a.status];
}

/** «Em stand-by desde 22/12, 17:40 · nada foi enviado ao cliente» (ou nada). */
export function standbyText(a: WithStandby): string | null {
  if (!isStandby(a)) return null;
  return `Em stand-by desde ${formatShortDateTime(a.standbyAt!)} · nada foi enviado ao cliente`;
}

/** Fundo às riscas (com a cor do profissional) para se distinguir de «Por confirmar». */
export function standbyBackground(dot: string): string {
  return `repeating-linear-gradient(135deg, #ffffff 0 6px, ${dot}1f 6px 12px)`;
}
