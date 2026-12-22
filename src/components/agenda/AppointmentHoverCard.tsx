"use client";

import type { AgendaAppointment } from "@/lib/agenda/types";
import { statusLabel } from "@/lib/agenda/standby";
import { formatPhone } from "@/lib/phone";
import {
  clientConfirmedText,
  reminderEmpty,
  reminderLines,
} from "@/lib/agenda/reminder";
import { formatLongDate, minutesToTime } from "@/lib/time/lisbon";

export type HoverInfo = { staffName?: string; roomName?: string };

const CARD_W = 300;
const GAP = 8;

/**
 * Resumo da marcação ao passar o rato (só no computador): cliente, contactos (se a
 * pessoa os pode ver), serviço, hora, estado, notas e estado do lembrete.
 * Fica por cima de tudo e não apanha o rato, para não atrapalhar os cliques.
 */
export function AppointmentHoverCard({
  appt,
  anchor,
  info,
}: {
  appt: AgendaAppointment;
  anchor: DOMRect;
  info: HoverInfo;
}) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  // À direita do cartão se couber; senão à esquerda; sempre dentro do ecrã.
  const left =
    anchor.right + GAP + CARD_W <= vw
      ? anchor.right + GAP
      : Math.max(GAP, anchor.left - GAP - CARD_W);
  const top = Math.min(Math.max(GAP, anchor.top), Math.max(GAP, vh - 340));

  const reminders = reminderLines(appt);
  const noReminder = reminderEmpty(appt);
  const confirmed = clientConfirmedText(appt);
  const where = [info.staffName, info.roomName].filter(Boolean).join(" · ");

  return (
    <div
      role="tooltip"
      data-testid="appointment-hover"
      className="glass-menu pointer-events-none fixed z-50 rounded-[14px] p-3.5 text-sm leading-snug text-[#0b1f33]"
      style={{ left, top, width: CARD_W }}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="font-bold">{appt.clientName}</p>
        <span className="flex-none rounded-full bg-[#f1f4f8] px-2 py-0.5 text-[11px] font-semibold text-[#083050]">
          {statusLabel(appt)}
        </span>
      </div>
      {appt.clientPhone || appt.clientEmail ? (
        <p className="mt-0.5 text-xs break-all text-[#4a5b6b]">
          {[formatPhone(appt.clientPhone), appt.clientEmail]
            .filter(Boolean)
            .join(" · ")}
        </p>
      ) : null}
      {appt.attendance ? (
        <p
          className={`mt-1 text-xs font-semibold ${
            appt.attendanceSerious ? "text-[#8a1c14]" : "text-[#5c4415]"
          }`}
        >
          ⚠ {appt.attendance}
        </p>
      ) : null}
      {appt.packAlerts.map((t) => (
        <p key={t} className="mt-1 text-xs font-semibold text-[#083050]">
          {t}
        </p>
      ))}

      <div className="mt-2.5 border-t border-[#ece9e2] pt-2.5">
        <p className="font-semibold">
          {appt.serviceName}
          {appt.specLabel ? (
            <span className="ml-1.5 text-[11px] font-bold tracking-wide text-[#4a5b6b]">
              {appt.specLabel}
            </span>
          ) : null}
        </p>
        <p className="text-xs text-[#4a5b6b]">
          {formatLongDate(appt.dateKey)} · {minutesToTime(appt.startMin)}–
          {minutesToTime(appt.endMin % (24 * 60))}
        </p>
        {where ? <p className="text-xs text-[#4a5b6b]">{where}</p> : null}
        {appt.source === "portal" ? (
          <p className="text-xs text-[#4a5b6b]">Marcada online</p>
        ) : null}
      </div>

      {appt.agendaNote || appt.internalNote ? (
        <div className="mt-2.5 space-y-1.5 border-t border-[#ece9e2] pt-2.5 text-xs">
          {appt.agendaNote ? (
            <p>
              <span className="font-semibold">Nota do cliente: </span>
              <span className="whitespace-pre-line">{appt.agendaNote}</span>
            </p>
          ) : null}
          {appt.internalNote ? (
            <p className="line-clamp-4">
              <span className="font-semibold">Nota interna: </span>
              <span className="whitespace-pre-line">{appt.internalNote}</span>
            </p>
          ) : null}
        </div>
      ) : null}

      {reminders.length || noReminder ? (
        <div
          className="mt-2.5 border-t border-[#ece9e2] pt-2.5 text-xs"
          data-testid="hover-reminder"
        >
          <span className="font-semibold">Lembrete: </span>
          {reminders.length ? reminders.join(" · ") : noReminder}
          {confirmed ? (
            <p className="mt-1 font-semibold text-[#1d6b3a]">{confirmed}</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
