import { formatShortDateTime } from "@/lib/time/format";
import type { AgendaAppointment, AppointmentReminder } from "./types";

const CHANNEL: Record<
  AppointmentReminder["channel"],
  { name: string; o: "o" | "a" }
> = {
  sms: { name: "SMS", o: "o" },
  email: { name: "Email", o: "o" },
  push: { name: "Notificação", o: "a" },
};

/** Uma linha por lembrete, em português simples ("SMS enviado 03/12, 18:00"). */
export function reminderLines(a: Pick<AgendaAppointment, "reminders">) {
  return a.reminders.map((r) => {
    const { name, o } = CHANNEL[r.channel];
    switch (r.status) {
      case "sent":
        return r.sentAt
          ? `${name} enviad${o} ${formatShortDateTime(r.sentAt)}`
          : `${name} enviad${o}`;
      case "queued":
      case "sending":
        return `${name} a enviar`;
      case "failed":
        return `${name} falhou`;
      case "skipped":
        return `${name} não enviad${o} (sem contacto ou sem autorização)`;
      case "test":
        return `${name} em modo de teste (nada saiu)`;
    }
  });
}

/** «Confirmou pelo lembrete · 19/12, 18:02» (ou nada). Só enquanto a marcação está por vir. */
export function clientConfirmedText(
  a: Pick<AgendaAppointment, "clientConfirmedAt" | "status">,
): string | null {
  if (!a.clientConfirmedAt) return null;
  if (a.status !== "pending" && a.status !== "confirmed") return null;
  return `Confirmou pelo lembrete · ${formatShortDateTime(a.clientConfirmedAt)}`;
}

/** Sem lembrete ainda: diz porquê de forma curta (ou nada, se já não faz sentido). */
export function reminderEmpty(
  a: Pick<AgendaAppointment, "reminders" | "status" | "startsAt"> & {
    standbyAt?: string | null;
  },
  now: Date = new Date(),
): string | null {
  if (a.reminders.length) return null;
  if (a.status !== "pending" && a.status !== "confirmed") return null;
  if (a.standbyAt) return "Não é enviado (está em stand-by)";
  if (new Date(a.startsAt) <= now) return "Não foi enviado";
  return "Ainda não enviado (sai na véspera)";
}
