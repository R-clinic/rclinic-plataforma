"use client";

import { formatPhone } from "@/lib/phone";
import { useEffect, useId, useMemo, useState, useTransition } from "react";
import { NextSlots } from "./NextSlots";
import {
  createAppointment,
  createAppointmentChain,
  createAppointmentSeries,
  rescheduleAppointment,
  type BookingResult,
  type ClientHit,
} from "@/app/(equipa)/agenda/actions";
import { ClientPicker } from "./ClientPicker";
import {
  chainStarts,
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
  formatLongDate,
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
import { TimeInput } from "@/components/ui/TimeInput";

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
      /** «Nova marcação» na ficha do cliente: o cliente já vem escolhido. */
      client?: ClientHit;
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

/** Serviço seguido de outro (mesmo cliente e dia; começa quando o anterior acaba). */
type Extra = { key: number; serviceId: string; staffId: string };

export function BookingDialog({
  mode,
  data,
  onClose,
  onSaved,
  onSavedKeepOpen,
}: {
  mode: BookingMode;
  data: AgendaData;
  onClose: () => void;
  onSaved: () => void;
  /** «Guardar e criar nova»: a marcação ficou feita e o formulário continua aberto. */
  onSavedKeepOpen?: () => void;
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
        : mode.kind === "new"
          ? (mode.client ?? null)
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
  const [discountId, setDiscountId] = useState(
    copyOf?.discountId ??
      (mode.kind === "new" ? (mode.client?.discountId ?? "") : ""),
  );
  const [repeat, setRepeat] = useState(false);
  // Aviso por email ao cliente (e na app, se ligou as notificações). Ligado por omissão.
  const [notify, setNotify] = useState(true);
  // Stand-by: guarda a hora até o cliente confirmar; nada é enviado ao cliente.
  const [standby, setStandby] = useState(false);
  const uid = useId();
  const [frequency, setFrequency] = useState<Frequency>("weekly");
  const [until, setUntil] = useState(() =>
    addDays(mode.kind === "new" ? mode.dateKey : (editing?.dateKey ?? ""), 63),
  );
  const [seriesDone, setSeriesDone] = useState<{
    kind: "series" | "chain";
    created: number;
    skipped: { dateKey: string; message: string; label?: string }[];
  } | null>(null);
  const [extras, setExtras] = useState<Extra[]>([]);
  // «Guardar e criar nova»: depois de guardar, o formulário limpa o cliente e continua.
  const [keepOpen, setKeepOpen] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [round, setRound] = useState(0);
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

  // Salas cheias num horário (com o que a agenda tem carregado; o servidor confirma).
  function roomsBusyAt(s: number, e: number) {
    const busy = new Set<string>();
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
  }
  const busyRooms = useMemo(
    () =>
      service && isTime(time)
        ? roomsBusyAt(toMin(time), toMin(time) + service.durationMin)
        : new Set<string>(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data.appointments, data.resources, dateKey, time, service, editing?.id],
  );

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

  // Serviços seguidos: hora de cada um e sala sugerida.
  const chainOn = !editing && !repeat && extras.length > 0;
  const extraServices = extras.map((x) =>
    catalog.services.find((sv) => sv.id === x.serviceId),
  );
  const starts =
    service && extraServices.every(Boolean)
      ? chainStarts(time, [
          service.durationMin,
          ...extraServices.map((sv) => sv!.durationMin),
        ])
      : null;
  const extraPlan = extras.map((x, i) => {
    const sv = extraServices[i];
    const start = starts?.[i + 1] ?? null;
    const roomIds = sv ? (catalog.serviceRooms[sv.id] ?? []) : [];
    const room =
      sv && start && roomIds.length
        ? suggestResource({
            allowed: data.resources
              .filter((r) => roomIds.includes(r.id))
              .map((r) => ({
                id: r.id,
                autoAssign: r.autoAssign,
                sort: r.sort,
              })),
            preferences: catalog.roomPrefs[x.staffId] ?? [],
            busy: roomsBusyAt(toMin(start), toMin(start) + sv.durationMin),
          })
        : null;
    const disc =
      chosenDiscount && sv
        ? discountUsable(chosenDiscount, dateKey, sv.disciplineId ?? null)
        : false;
    return {
      start,
      end: sv && start ? endTimeLabel(start, sv.durationMin) : null,
      needsRoom: roomIds.length > 0,
      roomId: room ?? "",
      roomName: data.resources.find((r) => r.id === room)?.name ?? null,
      discountId: disc && chosenDiscount ? chosenDiscount.id : "",
    };
  });
  const extrasReady = extras.every(
    (x, i) => x.serviceId && x.staffId && extraPlan[i].start,
  );

  function addExtra() {
    setExtras((xs) => [
      ...xs,
      {
        key: Date.now() + xs.length,
        serviceId: "",
        staffId: staffId || (manageAll ? "" : data.myStaffId) || "",
      },
    ]);
  }
  function updateExtra(key: number, patch: Partial<Extra>) {
    setExtras((xs) => xs.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  }

  /** «Guardar e criar nova»: limpa o cliente e começa à hora em que esta acaba. */
  function startNext(lastEnd: string | null, who: string) {
    setSavedMsg(
      `Marcação de ${who} guardada. Preenche a seguinte${lastEnd ? ` (começa às ${lastEnd})` : ""}.`,
    );
    setClient(null);
    setNote("");
    setDiscountId("");
    setWaitlistId("");
    setExtras([]);
    setRepeat(false);
    setRoomTouched(false);
    if (lastEnd) setTime(lastEnd);
    setRound((r) => r + 1);
    onSavedKeepOpen?.();
  }

  function submit(
    force?: "overlap" | "outside_hours",
    stay: boolean = keepOpen,
  ) {
    setResult(null);
    setSavedMsg(null);
    setKeepOpen(stay);
    const payload = {
      clientId: client?.id,
      serviceId,
      staffId,
      resourceId: allowedRoomIds.length ? effectiveRoom : "",
      dateKey,
      time,
      internalNote: note,
      notifyClient: notify && !(standby && !editing),
      standby: standby && !editing,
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
          : chainOn
            ? await createAppointmentChain(
                payload,
                extras.map((x, i) => ({
                  serviceId: x.serviceId,
                  staffId: x.staffId,
                  resourceId: extraPlan[i].roomId,
                  discountId: extraPlan[i].discountId,
                })),
              )
            : await createAppointment(payload);
      if (!r.ok) setResult(r);
      else if (r.skipped?.length)
        setSeriesDone({
          kind: chainOn ? "chain" : "series",
          created: r.created ?? 1,
          skipped: r.skipped,
        });
      else if (stay && !editing) {
        const last = chainOn
          ? extraPlan[extraPlan.length - 1].end
          : service && isTime(time)
            ? endTimeLabel(time, service.durationMin)
            : null;
        startNext(last && last > time ? last : null, client?.name ?? "cliente");
      } else onSaved();
    });
  }

  const repeatDates =
    repeat && dateKey ? seriesDates(dateKey, frequency, until) : [];
  const canSave =
    !pending &&
    Boolean(client && serviceId && staffId && dateKey) &&
    isTime(time) &&
    !(repeat && repeatDates.length < 2) &&
    !(chainOn && !extrasReady);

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
      className="glass-scrim fixed inset-0 z-50 flex items-start justify-center overflow-y-auto px-4 py-8"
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
              {seriesDone.kind === "chain"
                ? `Ficaram marcados ${seriesDone.created} ${seriesDone.created === 1 ? "serviço" : "serviços"}.`
                : `Ficaram marcadas ${seriesDone.created} sessões.`}
            </p>
            <p className="text-sm font-semibold">
              Não foi possível marcar{" "}
              {seriesDone.kind === "chain"
                ? seriesDone.skipped.length === 1
                  ? "este serviço"
                  : "estes serviços"
                : seriesDone.skipped.length === 1
                  ? "este dia"
                  : "estes dias"}{" "}
              (marca-os à mão):
            </p>
            <ul
              className="flex flex-col gap-1 text-sm"
              aria-label={
                seriesDone.kind === "chain"
                  ? "Serviços que não deu"
                  : "Dias que não deu"
              }
            >
              {seriesDone.skipped.map((s) => (
                <li key={s.label ?? s.dateKey}>
                  <strong>{s.label ?? formatDateKey(s.dateKey)}</strong> —{" "}
                  {s.message}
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

              {savedMsg ? (
                <p
                  role="status"
                  data-testid="booking-saved"
                  className="rounded-xl bg-[#e8f4ee] p-3 text-sm text-[#1f5139]"
                >
                  {savedMsg}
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
                    key={round}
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
                                {e.clientPhone
                                  ? ` · ${formatPhone(e.clientPhone)}`
                                  : ""}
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
                  {isDateKey(dateKey) ? (
                    <span
                      className="text-xs font-normal text-[#5b6b7a] first-letter:uppercase"
                      data-testid="booking-date-long"
                    >
                      {formatLongDate(dateKey)}
                    </span>
                  ) : null}
                </label>
                <label className={label}>
                  Hora de início
                  <TimeInput
                    className={field}
                    value={time}
                    onChange={(t) => setTime(t)}
                  />
                  {service && isTime(time) ? (
                    <span className="text-muted text-xs">
                      Termina às {endTimeLabel(time, service.durationMin)} ·{" "}
                      {formatEuros(service.priceCents)}
                    </span>
                  ) : null}
                </label>
                <NextSlots
                  serviceId={serviceId}
                  staffId={staffId}
                  staffName={(id) =>
                    data.staff.find((s) => s.id === id)?.name ?? ""
                  }
                  onPick={(s) => {
                    setDateKey(s.dateKey);
                    setTime(s.time);
                    if (s.staffId !== staffId) {
                      setStaffId(s.staffId);
                      setRoomTouched(false);
                    }
                  }}
                />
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

              {!editing && !repeat && service ? (
                <div className="flex flex-col gap-3" data-testid="chain">
                  {extras.map((x, i) => {
                    const n = i + 2;
                    const plan = extraPlan[i];
                    const sv = extraServices[i];
                    const xStaffOptions = data.staff.filter(
                      (m) =>
                        (manageAll || m.id === data.myStaffId) &&
                        (!x.serviceId ||
                          (catalog.staffServices[m.id] ?? []).includes(
                            x.serviceId,
                          )),
                    );
                    const xServiceOptions = catalog.services.filter(
                      (sv2) =>
                        !x.staffId ||
                        (catalog.staffServices[x.staffId] ?? []).includes(
                          sv2.id,
                        ),
                    );
                    return (
                      <div
                        key={x.key}
                        data-testid="chain-extra"
                        className="grid grid-cols-1 gap-3 rounded-xl bg-[#f6f5f1] p-3 sm:grid-cols-2"
                      >
                        <div className="flex items-center justify-between gap-2 sm:col-span-2">
                          <p className="text-sm font-semibold">
                            {n}.º serviço
                            {plan.start
                              ? ` · ${plan.start}–${plan.end}`
                              : sv && !starts
                                ? " · passa da meia-noite"
                                : ""}
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              setExtras((xs) =>
                                xs.filter((y) => y.key !== x.key),
                              )
                            }
                            className="h-9 rounded-lg bg-white px-3 text-sm font-semibold text-[#083050]"
                            aria-label={`Tirar o ${n}.º serviço`}
                          >
                            Tirar
                          </button>
                        </div>
                        <label className={label}>
                          Serviço
                          <select
                            className={field}
                            aria-label={`${n}.º serviço`}
                            value={x.serviceId}
                            onChange={(e) => {
                              const next = e.target.value;
                              updateExtra(x.key, {
                                serviceId: next,
                                staffId:
                                  next &&
                                  x.staffId &&
                                  !(
                                    catalog.staffServices[x.staffId] ?? []
                                  ).includes(next)
                                    ? ""
                                    : x.staffId,
                              });
                            }}
                          >
                            <option value="">Escolher…</option>
                            {xServiceOptions.map((o) => (
                              <option key={o.id} value={o.id}>
                                {o.specLabel ? `${o.specLabel} · ` : ""}
                                {o.name} ({o.durationMin} min)
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className={label}>
                          Profissional
                          <select
                            className={field}
                            aria-label={`Profissional do ${n}.º serviço`}
                            value={x.staffId}
                            onChange={(e) =>
                              updateExtra(x.key, { staffId: e.target.value })
                            }
                          >
                            <option value="">Escolher…</option>
                            {xStaffOptions.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name}
                              </option>
                            ))}
                          </select>
                        </label>
                        {sv ? (
                          <p className="text-muted text-xs sm:col-span-2">
                            {formatEuros(sv.priceCents)}
                            {plan.needsRoom
                              ? plan.roomName
                                ? ` · Sala: ${plan.roomName} (sugerida)`
                                : " · Sem sala livre a essa hora"
                              : ""}
                            {plan.discountId ? " · com o mesmo desconto" : ""}
                          </p>
                        ) : null}
                      </div>
                    );
                  })}
                  {extras.length < 5 ? (
                    <button
                      type="button"
                      onClick={addExtra}
                      data-testid="add-chain-service"
                      className="h-10 self-start rounded-lg bg-[#f1f4f8] px-4 text-sm font-semibold text-[#083050]"
                    >
                      + Outro serviço a seguir
                    </button>
                  ) : null}
                </div>
              ) : null}

              {!editing ? (
                <div className="flex flex-col gap-3 rounded-xl bg-[#f6f5f1] p-3">
                  <label className="flex items-center gap-2 text-sm font-semibold">
                    <input
                      type="checkbox"
                      className="size-5"
                      checked={repeat}
                      disabled={extras.length > 0}
                      onChange={(e) => setRepeat(e.target.checked)}
                    />
                    Repetir
                  </label>
                  {extras.length > 0 ? (
                    <p className="text-muted text-sm">
                      Com vários serviços seguidos não dá para repetir: marca
                      primeiro e repete cada um depois.
                    </p>
                  ) : null}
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

              {!editing ? (
                <div className="flex items-start gap-3 text-sm">
                  <input
                    id={`${uid}-standby`}
                    type="checkbox"
                    className="mt-0.5 size-5"
                    checked={standby}
                    aria-describedby={`${uid}-standby-help`}
                    onChange={(e) => setStandby(e.target.checked)}
                    data-testid="booking-standby"
                  />
                  <span>
                    <label
                      htmlFor={`${uid}-standby`}
                      className="block font-semibold"
                    >
                      Em stand-by (à espera que o cliente confirme)
                    </label>
                    <span id={`${uid}-standby-help`} className="text-muted">
                      Guarda a hora, mas não envia nada ao cliente. Quando ele
                      confirmar, carrega em «Confirmar» na marcação.
                    </span>
                  </span>
                </div>
              ) : null}

              <div
                className={`flex items-start gap-3 text-sm ${standby && !editing ? "hidden" : ""}`}
              >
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
                        onClick={() => submit("overlap", keepOpen)}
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
                          onClick={() => submit("outside_hours", keepOpen)}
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

            <div className="flex flex-wrap justify-end gap-2 border-t border-[#ece9e2] px-6 py-4">
              <button
                type="button"
                onClick={onClose}
                className="h-11 rounded-[10px] bg-[#f1f4f8] px-4 font-semibold text-[#083050]"
              >
                {savedMsg ? "Fechar" : "Cancelar"}
              </button>
              {!editing && onSavedKeepOpen ? (
                <button
                  type="button"
                  disabled={!canSave}
                  onClick={() => submit(undefined, true)}
                  className="h-11 rounded-xl bg-[#f1f4f8] px-4 font-semibold text-[#083050] disabled:opacity-50"
                >
                  Guardar e criar nova
                </button>
              ) : null}
              <button
                type="button"
                disabled={!canSave}
                onClick={() => submit(undefined, false)}
                className="h-11 rounded-xl bg-[#083050] px-5 font-semibold text-white disabled:opacity-50"
              >
                {pending
                  ? "A guardar…"
                  : editing
                    ? "Guardar novo horário"
                    : repeat && repeatDates.length > 1
                      ? `Marcar ${repeatDates.length} sessões`
                      : chainOn
                        ? `Marcar ${extras.length + 1} serviços`
                        : "Marcar"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
