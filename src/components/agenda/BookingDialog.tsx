"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import {
  createAppointment,
  rescheduleAppointment,
  type BookingResult,
  type ClientHit,
} from "@/app/(equipa)/agenda/actions";
import { ClientPicker } from "./ClientPicker";
import { endTimeLabel, isTime, suggestResource } from "@/lib/agenda/booking";
import type { AgendaAppointment, AgendaData } from "@/lib/agenda/types";
import { formatEuros } from "@/lib/money";
import { minutesToTime } from "@/lib/time/lisbon";

export type BookingMode =
  | {
      kind: "new";
      dateKey: string;
      time: string;
      staffId?: string;
      resourceId?: string;
    }
  | { kind: "edit"; appt: AgendaAppointment };

const field =
  "h-11 w-full rounded-xl border border-[#c3ccd5] bg-white px-3 outline-none focus:border-[#083050] focus:ring-4 focus:ring-[#083050]/20";
const label = "flex flex-col gap-1 text-sm";

function toMin(t: string) {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

export function BookingDialog({
  mode,
  data,
  onClose,
  onSaved,
}: {
  mode: BookingMode;
  data: AgendaData;
  onClose: () => void;
  onSaved: () => void;
}) {
  const editing = mode.kind === "edit" ? mode.appt : null;
  const { catalog } = data;
  const manageAll = data.permissions.includes("agenda.manage");

  const [client, setClient] = useState<ClientHit | null>(
    editing
      ? {
          id: editing.clientId,
          name: editing.clientName,
          phone: editing.clientPhone,
          email: null,
        }
      : null,
  );
  const [serviceId, setServiceId] = useState(editing?.serviceId ?? "");
  const [staffId, setStaffId] = useState(
    editing?.staffId ??
      (mode.kind === "new"
        ? (mode.staffId ?? (manageAll ? "" : data.myStaffId))
        : ""),
  );
  const [dateKey, setDateKey] = useState(
    editing?.dateKey ?? (mode.kind === "new" ? mode.dateKey : ""),
  );
  const [time, setTime] = useState(
    editing
      ? minutesToTime(editing.startMin)
      : mode.kind === "new"
        ? mode.time
        : "09:00",
  );
  const [resourceId, setResourceId] = useState(
    editing?.resourceId ?? (mode.kind === "new" ? (mode.resourceId ?? "") : ""),
  );
  const [roomTouched, setRoomTouched] = useState(
    Boolean(editing || (mode.kind === "new" && mode.resourceId)),
  );
  const [note, setNote] = useState("");
  const [result, setResult] = useState<Extract<
    BookingResult,
    { ok: false }
  > | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const service = catalog.services.find((s) => s.id === serviceId);
  // Profissionais que fazem o serviço (e, se a pessoa só gere a própria agenda, só ela).
  const staffOptions = data.staff.filter(
    (s) =>
      (manageAll || s.id === data.myStaffId) &&
      (!serviceId || (catalog.staffServices[s.id] ?? []).includes(serviceId)),
  );
  const serviceOptions = catalog.services.filter(
    (s) => !staffId || (catalog.staffServices[staffId] ?? []).includes(s.id),
  );
  const allowedRoomIds = serviceId
    ? (catalog.serviceRooms[serviceId] ?? [])
    : [];
  const allowedRooms = data.resources.filter((r) =>
    allowedRoomIds.includes(r.id),
  );

  // Salas cheias nesse horário (com o que a agenda tem carregado; o servidor confirma).
  const busyRooms = useMemo(() => {
    const busy = new Set<string>();
    if (!service || !isTime(time)) return busy;
    const s = toMin(time);
    const e = s + service.durationMin;
    const counts = new Map<string, number>();
    for (const a of data.appointments) {
      if (a.id === editing?.id || !a.resourceId || a.dateKey !== dateKey)
        continue;
      if (a.status === "cancelled_on_time" || a.status === "cancelled_late")
        continue;
      if (a.startMin < e && a.endMin > s)
        counts.set(a.resourceId, (counts.get(a.resourceId) ?? 0) + 1);
    }
    for (const r of data.resources)
      if ((counts.get(r.id) ?? 0) >= r.capacity) busy.add(r.id);
    return busy;
  }, [data.appointments, data.resources, dateKey, time, service, editing?.id]);

  // Sala sugerida automaticamente até a pessoa escolher outra.
  const suggested = useMemo(
    () =>
      suggestResource({
        allowed: allowedRooms.map((r) => ({
          id: r.id,
          autoAssign: r.autoAssign,
          sort: r.sort,
        })),
        preferences: catalog.roomPrefs[staffId] ?? [],
        busy: busyRooms,
      }),
    [allowedRooms, catalog.roomPrefs, staffId, busyRooms],
  );
  const effectiveRoom = roomTouched ? resourceId : (suggested ?? "");

  function submit(force?: "overlap" | "outside_hours") {
    setResult(null);
    const payload = {
      clientId: client?.id,
      serviceId,
      staffId,
      resourceId: allowedRoomIds.length ? effectiveRoom : "",
      dateKey,
      time,
      internalNote: note,
      allowOverlap: force === "overlap",
      allowOutsideHours: force === "outside_hours",
    };
    startTransition(async () => {
      const r = editing
        ? await rescheduleAppointment(editing.id, payload)
        : await createAppointment(payload);
      if (r.ok) onSaved();
      else setResult(r);
    });
  }

  const staffName =
    data.staff.find((s) => s.id === staffId)?.name ?? "O profissional";

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#0b1f33]/45 px-4 py-8"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-title"
        className="w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#e3e7ec] px-6 py-4">
          <h2 id="booking-title" className="text-xl font-semibold">
            {editing ? "Reagendar marcação" : "Nova marcação"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="flex size-11 items-center justify-center rounded-xl bg-[#f1f3f6]"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#0b1f33"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <div className="flex flex-col gap-4 px-6 py-5">
          {catalog.services.length === 0 ? (
            <p className="rounded-xl bg-[#fff4e0] p-3 text-sm text-[#5c3a00]">
              Ainda não há serviços. Cria-os primeiro em Definições → Serviços.
            </p>
          ) : null}

          <div className={label}>
            <span>Cliente</span>
            {editing ? (
              <div className="rounded-xl border border-[#e3e7ec] px-3 py-2.5 font-semibold">
                {editing.clientName}
              </div>
            ) : (
              <ClientPicker
                value={client}
                onChange={setClient}
                canCreate={data.permissions.includes("clients.manage")}
              />
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className={label}>
              Serviço
              <select
                className={field}
                value={serviceId}
                onChange={(e) => {
                  setServiceId(e.target.value);
                  setRoomTouched(false);
                }}
              >
                <option value="">Escolher…</option>
                {serviceOptions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.specLabel ? `${s.specLabel} · ` : ""}
                    {s.name} ({s.durationMin} min)
                  </option>
                ))}
              </select>
            </label>
            <label className={label}>
              Profissional
              <select
                className={field}
                value={staffId}
                onChange={(e) => {
                  setStaffId(e.target.value);
                  setRoomTouched(false);
                }}
              >
                <option value="">Escolher…</option>
                {staffOptions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label className={label}>
              Dia
              <input
                type="date"
                className={field}
                value={dateKey}
                onChange={(e) => setDateKey(e.target.value)}
              />
            </label>
            <label className={label}>
              Hora de início
              <input
                type="time"
                step={300}
                className={field}
                value={time}
                onChange={(e) => setTime(e.target.value)}
              />
              {service && isTime(time) ? (
                <span className="text-muted text-xs">
                  Termina às {endTimeLabel(time, service.durationMin)} ·{" "}
                  {formatEuros(service.priceCents)}
                </span>
              ) : null}
            </label>
          </div>

          {serviceId ? (
            allowedRoomIds.length ? (
              <label className={label}>
                Sala
                <select
                  className={field}
                  value={effectiveRoom}
                  onChange={(e) => {
                    setResourceId(e.target.value);
                    setRoomTouched(true);
                  }}
                >
                  <option value="">Escolher…</option>
                  {allowedRooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                      {busyRooms.has(r.id) ? " (ocupada)" : ""}
                      {r.id === suggested && !roomTouched ? " — sugerida" : ""}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <p className="text-muted text-sm">
                Este serviço não precisa de sala.
              </p>
            )
          ) : null}

          {!editing ? (
            <label className={label}>
              Nota interna (opcional, nada clínico)
              <textarea
                rows={2}
                maxLength={1000}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="rounded-xl border border-[#c3ccd5] px-3 py-2"
              />
            </label>
          ) : null}

          {result ? (
            <div
              role="alert"
              data-testid="booking-error"
              className="flex flex-col gap-2 rounded-xl bg-[#fdecec] p-3 text-sm text-[#8a1c1c]"
            >
              <span>{result.message}</span>
              {result.canForce === "overlap" ? (
                <>
                  <span className="text-[#5c1a1a]">
                    {staffName} já tem uma marcação a essa hora. Queres marcar
                    na mesma, em sobreposição? Fica registado quem o fez.
                  </span>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => submit("overlap")}
                    className="h-10 self-start rounded-lg bg-[#9b1c1c] px-4 font-semibold text-white"
                  >
                    Marcar na mesma
                  </button>
                </>
              ) : null}
              {result.canForce === "outside_hours" ? (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => submit("outside_hours")}
                  className="h-10 self-start rounded-lg bg-[#9b1c1c] px-4 font-semibold text-white"
                >
                  Marcar fora do horário
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="flex justify-end gap-2 border-t border-[#e3e7ec] px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="h-11 rounded-xl border border-[#d5dbe2] bg-white px-4 font-semibold"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={
              pending ||
              !client ||
              !serviceId ||
              !staffId ||
              !dateKey ||
              !isTime(time)
            }
            onClick={() => submit()}
            className="h-11 rounded-xl bg-[#083050] px-5 font-semibold text-white disabled:opacity-50"
          >
            {pending
              ? "A guardar…"
              : editing
                ? "Guardar novo horário"
                : "Marcar"}
          </button>
        </div>
      </div>
    </div>
  );
}
