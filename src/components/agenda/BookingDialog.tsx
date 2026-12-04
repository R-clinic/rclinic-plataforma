"use client";

import { useEffect, useId, useMemo, useState, useTransition } from "react";
import {
  createAppointment,
  createAppointmentSeries,
  rescheduleAppointment,
  type BookingResult,
  type ClientHit,
} from "@/app/(equipa)/agenda/actions";
import { ClientPicker } from "./ClientPicker";
import {
  endTimeLabel,
  hoursCheck,
  isTime,
  suggestResource,
} from "@/lib/agenda/booking";
import type { AgendaAppointment, AgendaData } from "@/lib/agenda/types";
import { formatEuros } from "@/lib/money";
import {
  discountAmount,
  discountUsable,
  discountValueLabel,
} from "@/lib/settings/discounts";
import {
  addDays,
  formatShortWeekday,
  isDateKey,
  isoWeekday,
  minutesToTime,
} from "@/lib/time/lisbon";
import {
  FREQUENCY_LABEL,
  seriesDates,
  type Frequency,
} from "@/lib/agenda/series";
import { formatDateKey } from "@/lib/time/format";
import {
  deadlineText,
  entryState,
  serviceFor,
  slotCandidates,
  URGENCY_LABELS,
  URGENCY_STYLE,
  type WaitlistEntry,
} from "@/lib/agenda/waitlist";

export type BookingMode =
  | {
      kind: "new";
      dateKey: string;
      time: string;
      staffId?: string;
      resourceId?: string;
      /** Colar uma marcação copiada: mesmo cliente, serviço e nota. */
      copyOf?: AgendaAppointment;
      /** Marcar alguém da lista de espera (a entrada fecha com a marcação). */
      fromWaitlist?: WaitlistEntry;
    }
  | {
      kind: "edit";
      appt: AgendaAppointment;
      /** Cortar e colar / arrastar: novo dia, hora e profissional já escolhidos. */
      moveTo?: { dateKey: string; time: string; staffId?: string };
    };

const field =
  "h-11 w-full rounded-xl border-0 bg-[#f6f5f1] shadow-[inset_0_0_0_1px_#e6e2d9] px-3 outline-none focus:border-[#083050] focus:ring-4 focus:ring-[#083050]/20";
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
  const moveTo = mode.kind === "edit" ? mode.moveTo : undefined;
  const copyOf = mode.kind === "new" ? mode.copyOf : undefined;
  const fromWaitlist = mode.kind === "new" ? mode.fromWaitlist : undefined;
  const { catalog } = data;
  const manageAll = data.permissions.includes("agenda.manage");
  const [waitlistId, setWaitlistId] = useState(fromWaitlist?.id ?? "");
  const [showAllWaiting, setShowAllWaiting] = useState(false);

  const source = editing ?? copyOf;
  const [client, setClient] = useState<ClientHit | null>(
    source
      ? {
          id: source.clientId,
          name: source.clientName,
          phone: source.clientPhone,
          email: null,
        }
      : fromWaitlist
        ? {
            id: fromWaitlist.clientId,
            name: fromWaitlist.clientName,
            phone: fromWaitlist.clientPhone,
            email: null,
          }
        : null,
  );
  const [staffId, setStaffId] = useState(
    moveTo?.staffId ??
      editing?.staffId ??
      (mode.kind === "new"
        ? (mode.staffId ??
          copyOf?.staffId ??
          (fromWaitlist?.staffIds.length === 1
            ? fromWaitlist.staffIds[0]
            : manageAll
              ? ""
              : data.myStaffId))
        : ""),
  );
  const [serviceId, setServiceId] = useState(
    source?.serviceId ??
      (fromWaitlist
        ? serviceFor(fromWaitlist, staffId || undefined, catalog)
        : ""),
  );
  const [dateKey, setDateKey] = useState(
    moveTo?.dateKey ??
      editing?.dateKey ??
      (mode.kind === "new" ? mode.dateKey : ""),
  );
  const [time, setTime] = useState(
    moveTo?.time ??
      (editing
        ? minutesToTime(editing.startMin)
        : mode.kind === "new"
          ? mode.time
          : "09:00"),
  );
  // Ao mudar de dia/hora a sala sugere-se de novo (a antiga pode estar ocupada).
  const [resourceId, setResourceId] = useState(
    moveTo
      ? ""
      : (editing?.resourceId ??
          (mode.kind === "new" ? (mode.resourceId ?? "") : "")),
  );
  const [roomTouched, setRoomTouched] = useState(
    Boolean((editing && !moveTo) || (mode.kind === "new" && mode.resourceId)),
  );
  const [note, setNote] = useState(copyOf?.internalNote ?? "");
  const [discountId, setDiscountId] = useState(copyOf?.discountId ?? "");
  const [repeat, setRepeat] = useState(false);
  // Aviso por email ao cliente (e na app, se ligou as notificações). Ligado por omissão.
  const [notify, setNotify] = useState(true);
  const uid = useId();
  const [frequency, setFrequency] = useState<Frequency>("weekly");
  const [until, setUntil] = useState(() =>
    addDays(mode.kind === "new" ? mode.dateKey : (editing?.dateKey ?? ""), 63),
  );
  const [seriesDone, setSeriesDone] = useState<{
    created: number;
    skipped: { dateKey: string; message: string }[];
  } | null>(null);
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
  // Explicar listas vazias (ex.: colaborador novo ainda sem serviços).
  const chosenStaff = data.staff.find((s) => s.id === staffId);
  const setupHint =
    staffId && serviceOptions.length === 0
      ? `${chosenStaff?.name ?? "Este profissional"} ainda não tem serviços associados, por isso não se pode marcar. Associa-os em Definições → Equipa (especialidade ou “Serviços e salas”).`
      : serviceId && staffOptions.length === 0
        ? data.staff.some((m) =>
            (catalog.staffServices[m.id] ?? []).includes(serviceId),
          )
          ? "Este serviço não está na tua lista de serviços."
          : "Ninguém da equipa faz este serviço ainda. Escolhe quem o faz em Definições → Serviços."
        : null;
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

  // Descontos que se podem usar neste dia e nesta especialidade.
  const discounts = catalog.discounts.filter((d) =>
    discountUsable(d, dateKey, service?.disciplineId ?? null),
  );
  const chosenDiscount = discounts.find((d) => d.id === discountId) ?? null;
  const usableDiscount = Boolean(chosenDiscount);

  // Lista de espera: quem pode vir a esta hora (quem já tem marcação nesse dia não aparece).
  const waiting = useMemo(() => {
    if (editing || copyOf || fromWaitlist || !data.waitlist.entries.length)
      return [];
    const busy = new Set(
      data.appointments
        .filter((a) => a.dateKey === dateKey)
        .map((a) => a.clientId),
    );
    return slotCandidates(
      data.waitlist.entries,
      { staffId: staffId || undefined, dateKey, busyClientIds: busy },
      catalog,
      data.waitlist.deadlines,
      data.todayKey,
    );
  }, [editing, copyOf, fromWaitlist, data, staffId, dateKey, catalog]);

  function pickWaiting(e: WaitlistEntry) {
    setClient({
      id: e.clientId,
      name: e.clientName,
      phone: e.clientPhone,
      email: null,
    });
    const nextStaff = staffId || (e.staffIds.length === 1 ? e.staffIds[0] : "");
    if (nextStaff !== staffId) setStaffId(nextStaff);
    setServiceId(serviceFor(e, nextStaff || undefined, catalog));
    setRoomTouched(false);
    setWaitlistId(e.id);
  }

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
      notifyClient: notify,
      allowOverlap: force === "overlap",
      allowOutsideHours: force === "outside_hours",
      discountId: editing ? null : usableDiscount ? discountId : "",
      waitlistId: editing ? "" : waitlistId,
    };
    startTransition(async () => {
      const r = editing
        ? await rescheduleAppointment(editing.id, payload)
        : repeat
          ? await createAppointmentSeries(payload, { frequency, until })
          : await createAppointment(payload);
      if (!r.ok) setResult(r);
      else if (r.skipped?.length)
        setSeriesDone({ created: r.created ?? 1, skipped: r.skipped });
      else onSaved();
    });
  }

  const repeatDates =
    repeat && dateKey ? seriesDates(dateKey, frequency, until) : [];

  const staffName =
    data.staff.find((s) => s.id === staffId)?.name ?? "O profissional";

  // Aviso antes de marcar: fora do horário do colaborador (o servidor volta a verificar).
  const hours =
    service && staffId && isTime(time) && isDateKey(dateKey)
      ? hoursCheck(
          catalog.workingHours[staffId] ?? [],
          isoWeekday(dateKey),
          toMin(time),
          service.durationMin,
        )
      : null;
  const hoursText = hours
    ? hours.today.length
      ? hours.today
          .map((h) => `${minutesToTime(h.startMin)}–${minutesToTime(h.endMin)}`)
          .join(", ")
      : "não trabalha neste dia"
    : "";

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
        <div className="flex items-center justify-between border-b border-[#ece9e2] px-6 py-4">
          <h2 id="booking-title" className="text-xl font-semibold">
            {editing
              ? moveTo
                ? "Mudar marcação"
                : "Reagendar marcação"
              : copyOf
                ? "Colar marcação"
                : "Nova marcação"}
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

        {seriesDone ? (
          <div
            className="flex flex-col gap-3 px-6 py-5"
            data-testid="series-result"
          >
            <p
              role="status"
              className="rounded-xl bg-[#e8f4ee] p-3 text-sm text-[#1f5139]"
            >
              Ficaram marcadas {seriesDone.created} sessões.
            </p>
            <p className="text-sm font-semibold">
              Não foi possível marcar{" "}
              {seriesDone.skipped.length === 1 ? "este dia" : "estes dias"}{" "}
              (marca-os à mão):
            </p>
            <ul
              className="flex flex-col gap-1 text-sm"
              aria-label="Dias que não deu"
            >
              {seriesDone.skipped.map((s) => (
                <li key={s.dateKey}>
                  <strong>{formatDateKey(s.dateKey)}</strong> — {s.message}
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={onSaved}
              className="h-11 self-end rounded-xl bg-[#083050] px-5 font-semibold text-white"
            >
              Fechar
            </button>
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-4 px-6 py-5">
              {catalog.services.length === 0 ? (
                <p className="rounded-xl bg-[#fff4e0] p-3 text-sm text-[#5c3a00]">
                  Ainda não há serviços. Cria-os primeiro em Definições →
                  Serviços.
                </p>
              ) : null}

              <div className={label}>
                <span>Cliente</span>
                {editing ? (
                  <div className="rounded-xl border border-[#ece9e2] px-3 py-2.5 font-semibold">
                    {editing.clientName}
                  </div>
                ) : (
                  <ClientPicker
                    value={client}
                    onChange={(c) => {
                      setClient(c);
                      // Outro cliente: deixa de ser a marcação da lista de espera.
                      const w = data.waitlist.entries.find(
                        (e) => e.id === waitlistId,
                      );
                      if (!c || c.id !== w?.clientId) setWaitlistId("");
                      // O desconto habitual do cliente aparece já escolhido.
                      setDiscountId(c?.discountId ?? "");
                    }}
                    canCreate={data.permissions.includes("clients.manage")}
                  />
                )}
              </div>

              {waitlistId ? (
                <p
                  data-testid="from-waitlist"
                  className="rounded-xl bg-[#fbf6ec] p-3 text-sm text-[#5c4415]"
                >
                  Da lista de espera: ao marcar, sai da lista.
                </p>
              ) : !client && waiting.length ? (
                <div
                  data-testid="waitlist-suggestions"
                  className="rounded-xl bg-[#fbf6ec] p-3"
                >
                  <p className="text-sm font-semibold text-[#5c4415]">
                    Lista de espera: {waiting.length}{" "}
                    {waiting.length === 1
                      ? "pessoa pode vir"
                      : "pessoas podem vir"}{" "}
                    a esta hora
                  </p>
                  <ul className="mt-2 flex flex-col gap-1.5">
                    {(showAllWaiting ? waiting : waiting.slice(0, 4)).map(
                      (e) => {
                        const st = entryState(
                          e,
                          data.waitlist.deadlines,
                          data.todayKey,
                        );
                        return (
                          <li
                            key={e.id}
                            className="flex items-center justify-between gap-3 rounded-lg bg-white px-3 py-2 text-sm"
                          >
                            <span className="min-w-0">
                              <span className="flex flex-wrap items-center gap-1.5">
                                <span className="font-semibold">
                                  {e.clientName}
                                </span>
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${URGENCY_STYLE[e.urgency]}`}
                                >
                                  {URGENCY_LABELS[e.urgency]}
                                </span>
                              </span>
                              <span className="block truncate text-xs text-[#4a5b6b]">
                                {e.serviceName ?? e.disciplineName} · à espera
                                há {st.waited}{" "}
                                {st.waited === 1 ? "dia" : "dias"} ·{" "}
                                {deadlineText(st)}
                                {e.clientPhone ? ` · ${e.clientPhone}` : ""}
                              </span>
                              {e.note ? (
                                <span className="block truncate text-xs text-[#4a5b6b]">
                                  {e.note}
                                </span>
                              ) : null}
                            </span>
                            <button
                              type="button"
                              onClick={() => pickWaiting(e)}
                              className="h-9 flex-none rounded-lg bg-[#083050] px-3 text-sm font-semibold text-white"
                            >
                              Escolher
                            </button>
                          </li>
                        );
                      },
                    )}
                  </ul>
                  {waiting.length > 4 && !showAllWaiting ? (
                    <button
                      type="button"
                      onClick={() => setShowAllWaiting(true)}
                      className="mt-2 text-sm font-semibold text-[#083050] underline"
                    >
                      Ver todos ({waiting.length})
                    </button>
                  ) : null}
                </div>
              ) : null}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className={label}>
                  Serviço
                  <select
                    className={field}
                    value={serviceId}
                    onChange={(e) => {
                      const next = e.target.value;
                      setServiceId(next);
                      setRoomTouched(false);
                      // O profissional escolhido não faz este serviço: a lista já não o
                      // mostra, por isso também deixa de estar escolhido.
                      if (
                        next &&
                        staffId &&
                        !(catalog.staffServices[staffId] ?? []).includes(next)
                      )
                        setStaffId("");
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
                {setupHint ? (
                  <p
                    role="note"
                    data-testid="booking-setup-hint"
                    className="rounded-xl bg-[#fff4e5] p-3 text-sm text-[#6b3a00] sm:col-span-2"
                  >
                    {setupHint}
                  </p>
                ) : null}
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

              {!editing && service && catalog.discounts.length ? (
                <label className={label}>
                  Desconto
                  <select
                    className={field}
                    value={usableDiscount ? discountId : ""}
                    onChange={(e) => setDiscountId(e.target.value)}
                  >
                    <option value="">Sem desconto</option>
                    {discounts.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({discountValueLabel(d)})
                      </option>
                    ))}
                  </select>
                  {chosenDiscount ? (
                    <span
                      className="text-muted text-xs"
                      data-testid="price-with-discount"
                    >
                      {formatEuros(service.priceCents)} −{" "}
                      {formatEuros(
                        discountAmount(chosenDiscount, service.priceCents),
                      )}{" "}
                      ={" "}
                      <strong>
                        {formatEuros(
                          service.priceCents -
                            discountAmount(chosenDiscount, service.priceCents),
                        )}
                      </strong>
                    </span>
                  ) : discountId && !usableDiscount ? (
                    <span className="text-xs text-[#8a1c1c]">
                      O desconto habitual deste cliente não vale para este dia
                      ou serviço.
                    </span>
                  ) : null}
                </label>
              ) : null}

              {hours && !hours.inside ? (
                <p
                  data-testid="outside-hours-warning"

                  className="rounded-xl bg-[#fff4dd] p-3 text-sm text-[#5c3a00]"
                >
                  <strong>Fora do horário de {staffName}</strong> (
                  {formatShortWeekday(dateKey)}: {hoursText}). Ao marcar,
                  pedimos confirmação.
                </p>
              ) : null}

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
                          {r.id === suggested && !roomTouched
                            ? " — sugerida"
                            : ""}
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
                <div className="flex flex-col gap-3 rounded-xl bg-[#f6f5f1] p-3">
                  <label className="flex items-center gap-2 text-sm font-semibold">
                    <input
                      type="checkbox"
                      className="size-5"
                      checked={repeat}
                      onChange={(e) => setRepeat(e.target.checked)}
                    />
                    Repetir
                  </label>
                  {repeat ? (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <label className={label}>
                        Frequência
                        <select
                          className={field}
                          value={frequency}
                          onChange={(e) =>
                            setFrequency(e.target.value as Frequency)
                          }
                        >
                          {(Object.keys(FREQUENCY_LABEL) as Frequency[]).map(
                            (f) => (
                              <option key={f} value={f}>
                                {FREQUENCY_LABEL[f]}
                              </option>
                            ),
                          )}
                        </select>
                      </label>
                      <label className={label}>
                        Até
                        <input
                          type="date"
                          className={field}
                          min={dateKey}
                          value={until}
                          onChange={(e) => setUntil(e.target.value)}
                        />
                      </label>
                      <p
                        className="text-muted text-sm sm:col-span-2"
                        data-testid="series-summary"
                      >
                        {repeatDates.length > 1
                          ? `${repeatDates.length} marcações, de ${formatDateKey(repeatDates[0])} a ${formatDateKey(repeatDates[repeatDates.length - 1])}.`
                          : "Escolhe uma data final mais à frente."}
                      </p>
                    </div>
                  ) : null}
                </div>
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

              <div className="flex items-start gap-3 text-sm">
                <input
                  id={`${uid}-notify`}
                  type="checkbox"
                  className="mt-0.5 size-5"
                  checked={notify}
                  aria-describedby={`${uid}-notify-help`}
                  onChange={(e) => setNotify(e.target.checked)}
                />
                <span>
                  <label
                    htmlFor={`${uid}-notify`}
                    className="block font-semibold"
                  >
                    Avisar o cliente
                  </label>
                  <span id={`${uid}-notify-help`} className="text-muted">
                    {editing
                      ? "Email com a nova hora (só se a hora mudar)."
                      : repeat
                        ? "Um só email com a lista das datas."
                        : "Email com a data e a hora."}{" "}
                    Tira o visto se o cliente já sabe (ex.: marcou ao balcão).
                  </span>
                </span>
              </div>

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
                        {staffName} já tem uma marcação a essa hora. Queres
                        marcar na mesma, em sobreposição? Fica registado quem o
                        fez.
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
                    <>
                      <span className="text-[#5c1a1a]">
                        Estás a marcar fora do horário de {staffName}
                        {hoursText ? ` (${hoursText})` : ""}. Confirmas a
                        marcação?
                      </span>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => submit("outside_hours")}
                          className="h-10 rounded-lg bg-[#9b1c1c] px-4 font-semibold text-white"
                        >
                          Sim, marcar fora do horário
                        </button>
                        <button
                          type="button"
                          onClick={() => setResult(null)}
                          className="h-10 rounded-lg bg-[#f1f4f8] px-4 font-semibold text-[#0b1f33] text-[#083050]"
                        >
                          Não, escolher outra hora
                        </button>
                      </div>
                    </>
                  ) : null}
                </div>
              ) : null}
            </div>

            <div className="flex justify-end gap-2 border-t border-[#ece9e2] px-6 py-4">
              <button
                type="button"
                onClick={onClose}
                className="h-11 rounded-[10px] bg-[#f1f4f8] px-4 font-semibold text-[#083050]"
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
                  !isTime(time) ||
                  (repeat && repeatDates.length < 2)
                }
                onClick={() => submit()}
                className="h-11 rounded-xl bg-[#083050] px-5 font-semibold text-white disabled:opacity-50"
              >
                {pending
                  ? "A guardar…"
                  : editing
                    ? "Guardar novo horário"
                    : repeat && repeatDates.length > 1
                      ? `Marcar ${repeatDates.length} sessões`
                      : "Marcar"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
