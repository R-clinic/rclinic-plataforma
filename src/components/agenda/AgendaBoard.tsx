"use client";

import { standbyBackground } from "@/lib/agenda/standby";
import { discountUsable } from "@/lib/settings/discounts";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { AppointmentDialog } from "./AppointmentDialog";
import { AppointmentQuickMenu } from "./AppointmentQuickMenu";
import { SlotMenu } from "./SlotMenu";
import { BlockDialog, type BlockDialogMode } from "./BlockDialog";
import { SaleDialog } from "@/components/billing/SaleDialog";
import { BookingDialog, type BookingMode } from "./BookingDialog";
import type { ClientHit } from "@/app/(equipa)/agenda/actions";
import { MonthGrid } from "./MonthGrid";
import { defaultMobileDay, weekStaffColumns } from "@/lib/agenda/week-staff";
import { type CardStyle, type GridColumn, TimeGrid } from "./TimeGrid";
import { offHours } from "@/lib/agenda/off-hours";
import {
  type AgendaColumns,
  type WeekSplit,
  type AgendaStep,
  type AgendaView,
  shiftDate,
} from "@/lib/agenda/range";
import type {
  AgendaAppointment,
  AgendaBlock,
  AgendaData,
} from "@/lib/agenda/types";
import {
  entryState,
  slotCandidates,
  URGENCY_LABELS,
} from "@/lib/agenda/waitlist";
import Link from "next/link";
import {
  dateKeyOf,
  dayOfMonth,
  localMinutes,
  minutesToTime,
  formatLongDate,
  formatMonth,
  formatShortWeekday,
} from "@/lib/time/lisbon";

const HIDDEN_KEY = "rclinic.agenda.ocultos";
const CANCELLED = new Set(["cancelled_on_time", "cancelled_late"]);

function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex rounded-full bg-[#f1efe9] p-0.5"
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            className={`h-7 rounded-full px-2.5 text-[13px] font-semibold ${on ? "glass-pill" : ""}`}
            style={
              on
                ? {
                    color: "#083050",
                    fontWeight: 700,
                  }
                : { color: "#4a5b6b" }
            }
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function AgendaBoard({
  data,
  step,
  columnsMode,
  weekSplit = "juntos",
  pickWaitlistId,
  bookFor,
  openAppointmentId,
  viewChosen = false,
}: {
  data: AgendaData;
  step: AgendaStep;
  columnsMode: AgendaColumns;
  /** Semana: todos juntos em cada dia ou uma coluna por profissional. */
  weekSplit?: WeekSplit;
  /** "Marcar" na lista de espera: escolher uma hora livre para esta pessoa. */
  pickWaitlistId?: string;
  /** «Nova marcação» na ficha do cliente: escolher a hora para este cliente. */
  bookFor?: ClientHit;
  /** «Abrir marcação» na ficha do cliente / ficha clínica: abre esta marcação. */
  openAppointmentId?: string;
  /** A vista veio no endereço (escolhida); sem ela, o telemóvel abre no dia. */
  viewChosen?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  // Telemóvel (< 768 px): a semana por profissional mostra um dia de cada vez.
  const [narrow, setNarrow] = useState(false);
  const [mobileDay, setMobileDay] = useState<string | null>(null);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const on = () => setNarrow(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  // Telemóvel sem vista escolhida: abre no dia (na semana as colunas ficam apertadas).
  useEffect(() => {
    if (viewChosen || data.view !== "semana") return;
    if (!window.matchMedia("(max-width: 767px)").matches) return;
    const q = new URLSearchParams(window.location.search);
    q.set("vista", "dia");
    router.replace(`${pathname}?${q.toString()}`);
    // Só ao abrir a agenda.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [moreOpts, setMoreOpts] = useState(false);
  const optsId = useId();
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuAlign, setMenuAlign] = useState<"left" | "right">("right");
  const [openId, setOpenId] = useState<string | null>(null);
  const [openCancel, setOpenCancel] = useState(false);
  // Menu rápido: a marcação e onde ela está no ecrã.
  const [quick, setQuick] = useState<{ id: string; rect: DOMRect } | null>(
    null,
  );
  const closeQuick = useCallback(() => setQuick(null), []);
  // Caixa: `true` = botão redondo (escolhe o cliente); objeto = a partir de uma marcação.
  const [selling, setSelling] = useState<
    boolean | { clientId: string; clientName: string; appointmentId: string }
  >(false);
  const [booking, setBooking] = useState<BookingMode | null>(null);
  // Copiar/cortar e colar: a marcação fica "na mão" até se clicar numa hora.
  const [clip, setClip] = useState<{
    mode: "copy" | "cut";
    appt: AgendaAppointment;
  } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  // Menu do espaço vazio: coluna, minuto e onde se carregou.
  const [slot, setSlot] = useState<{
    col: GridColumn;
    minute: number;
    x: number;
    y: number;
    /** Carregou-se num tempo bloqueado. */
    block?: AgendaBlock;
  } | null>(null);
  const [blockDialog, setBlockDialog] = useState<BlockDialogMode | null>(null);
  const closeSlot = useCallback(() => setSlot(null), []);
  // Vindo da ficha (`?marcacao=`): abre a janela da marcação e tira o parâmetro do
  // endereço, para que fechar a janela (ou atualizar a página) não a volte a abrir.
  useEffect(() => {
    if (!openAppointmentId) return;
    if (data.appointments.some((a) => a.id === openAppointmentId))
      // eslint-disable-next-line react-hooks/set-state-in-effect -- abrir a marcação pedida no endereço
      setOpenId(openAppointmentId);
    const q = new URLSearchParams(window.location.search);
    q.delete("marcacao");
    q.set("data", data.dateKey);
    router.replace(`${pathname}?${q.toString()}`, { scroll: false });
    // Só quando chega um pedido novo; os dados mudam a cada atualização.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openAppointmentId]);
  const picking = pickWaitlistId
    ? data.waitlist.entries.find((e) => e.id === pickWaitlistId)
    : undefined;

  useEffect(() => {
    // Com um menu aberto, o Esc fecha o menu (a marcação continua na mão).
    if (!clip || slot || quick) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setClip(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [clip, slot, quick]);

  // Preferência de cada pessoa neste computador: que colaboradores esconder.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(HIDDEN_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- ler preferência guardada no navegador
      if (raw) setHidden(new Set(JSON.parse(raw) as string[]));
    } catch {
      /* sem acesso ao armazenamento local: mostra todos */
    }
  }, []);
  const saveHidden = (next: Set<string>) => {
    setHidden(next);
    try {
      localStorage.setItem(HIDDEN_KEY, JSON.stringify([...next]));
    } catch {
      /* ignora */
    }
  };

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node))
        setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) =>
      e.key === "Escape" && setMenuOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const go = useCallback(
    (
      patch: Partial<{
        vista: AgendaView;
        data: string;
        intervalo: AgendaStep;
        colunas: AgendaColumns;
        divisao: WeekSplit;
      }>,
    ) => {
      const q = new URLSearchParams({
        vista: data.view,
        data: data.dateKey,
        intervalo: String(step),
        colunas: columnsMode,
        divisao: weekSplit,
      });
      for (const [k, v] of Object.entries(patch)) q.set(k, String(v));
      if (picking) q.set("espera", picking.id);
      if (bookFor) q.set("cliente", bookFor.id);
      router.push(`${pathname}?${q.toString()}`);
    },
    [
      data.view,
      data.dateKey,
      step,
      columnsMode,
      weekSplit,
      pathname,
      router,
      picking,
      bookFor,
    ],
  );

  const stopPicking = () => {
    const q = new URLSearchParams({
      vista: data.view,
      data: data.dateKey,
      intervalo: String(step),
      colunas: columnsMode,
      divisao: weekSplit,
    });
    router.replace(`${pathname}?${q.toString()}`);
  };

  // Lista de espera: quantas pessoas e quantas precisam de atenção hoje.
  const waitingCount = data.waitlist.entries.length;
  const waitingAttention = data.waitlist.entries.filter(
    (e) => entryState(e, data.waitlist.deadlines, data.todayKey).attention,
  ).length;

  const staffById = useMemo(
    () => new Map(data.staff.map((s) => [s.id, s])),
    [data.staff],
  );
  const resById = useMemo(
    () => new Map(data.resources.map((r) => [r.id, r])),
    [data.resources],
  );
  const closures = useMemo(
    () => new Map(data.closures.map((c) => [c.day, c.reason])),
    [data.closures],
  );
  const visibleStaff = data.staff.filter((s) => !hidden.has(s.id));
  const visibleIds = new Set(visibleStaff.map((s) => s.id));
  const shown = data.appointments.filter(
    (a) =>
      !CANCELLED.has(a.status) &&
      (visibleIds.has(a.staffId) || !staffById.has(a.staffId)),
  );

  const canBook =
    data.permissions.includes("agenda.manage") ||
    (data.permissions.includes("agenda.manage_own") &&
      staffById.has(data.myStaffId));

  // Agendas onde esta pessoa pode bloquear tempo (todas, ou só a sua).
  const blockStaff = data.staff
    .filter(
      (m) =>
        data.permissions.includes("agenda.manage") ||
        (data.permissions.includes("agenda.manage_own") &&
          m.id === data.myStaffId),
    )
    .map((m) => ({ id: m.id, name: m.name }));

  // Para quem é o bloqueio novo: a coluna (vista do dia), a pessoa à vista na semana,
  // a própria (se estiver à vista) ou a primeira à vista onde se pode bloquear.
  function blockStaffFor(col: GridColumn): string {
    if (col.staffId) return col.staffId;
    const can = new Set(blockStaff.map((s) => s.id));
    const seen = visibleStaff.filter((s) => can.has(s.id));
    if (seen.length === 1) return seen[0].id;
    if (seen.some((s) => s.id === data.myStaffId)) return data.myStaffId;
    return seen[0]?.id ?? blockStaff[0]?.id ?? data.myStaffId;
  }

  const canManage = (a: AgendaAppointment) =>
    data.permissions.includes("agenda.manage") ||
    (data.permissions.includes("agenda.manage_own") &&
      a.staffId === data.myStaffId);

  const styleFor =
    (meta: (a: AgendaAppointment) => string) =>
    (a: AgendaAppointment): CardStyle => {
      const s = staffById.get(a.staffId);
      return {
        bg: s?.tint ?? "#f3f0ea",
        dot: s?.color ?? "#4a5b6b",
        meta: meta(a),
      };
    };

  let columns: GridColumn[] = [];
  let minColWidth = 150;
  let cardMeta: (a: AgendaAppointment) => string = () => "";
  if (data.view === "dia") {
    const day = data.dateKey;
    const items = shown.filter((a) => a.dateKey === day);
    if (columnsMode === "profissional") {
      cardMeta = (a) =>
        a.resourceId ? (resById.get(a.resourceId)?.name ?? "") : "";
      columns = visibleStaff.map((s) => ({
        key: s.id,
        staffId: s.id,
        title: s.name,
        subtitle: s.specs.join(" · "),
        dot: s.color,
        headBg: s.tint,
        dateKey: day,
        closedReason: closures.get(day),
        items: items.filter((a) => a.staffId === s.id),
        blocks: data.blocks.filter(
          (b) => b.staffId === s.id && b.dateKey === day,
        ),
      }));
    } else {
      cardMeta = (a) => staffById.get(a.staffId)?.name ?? "";
      minColWidth = 130;
      columns = data.resources.map((r) => ({
        key: r.id,
        title: r.name,
        subtitle: r.capacity > 1 ? `até ${r.capacity} pessoas` : undefined,
        dateKey: day,
        closedReason: closures.get(day),
        items: items.filter((a) => a.resourceId === r.id),
        blocks: data.blocks.filter(
          (b) => b.resourceId === r.id && b.dateKey === day,
        ),
      }));
    }
  } else if (data.view === "semana" && weekSplit === "profissional") {
    // Uma coluna por profissional em cada dia; no telemóvel, um dia de cada vez.
    minColWidth = narrow ? 110 : 64;
    cardMeta = (a) =>
      a.resourceId ? (resById.get(a.resourceId)?.name ?? "") : "";
    const staffOf = new Map(visibleStaff.map((m) => [m.id, m]));
    const days = narrow
      ? [
          mobileDay && data.days.includes(mobileDay)
            ? mobileDay
            : defaultMobileDay(data.days, data.todayKey),
        ]
      : data.days;
    columns = weekStaffColumns(
      days,
      visibleStaff.map((m) => m.id),
      shown,
      data.blocks,
    ).map((c) => {
      const m = staffOf.get(c.staffId)!;
      return {
        key: `${c.day}|${c.staffId}`,
        staffId: c.staffId,
        title: m.name,
        dot: m.color,
        group: `${formatShortWeekday(c.day)} ${dayOfMonth(c.day)}`,
        groupStart: c.first,
        today: c.day === data.todayKey,
        weekend: new Date(`${c.day}T12:00:00Z`).getUTCDay() % 6 === 0,
        dateKey: c.day,
        closedReason: closures.get(c.day),
        items: c.items,
        blocks: c.blocks,
      };
    });
  } else if (data.view === "semana") {
    minColWidth = 180;
    cardMeta = (a) =>
      [
        staffById.get(a.staffId)?.name,
        a.resourceId ? resById.get(a.resourceId)?.name : null,
      ]
        .filter(Boolean)
        .join(" · ");
    columns = data.days.map((day) => ({
      key: day,
      title: `${formatShortWeekday(day)} ${dayOfMonth(day)}`,
      subtitle: day === data.todayKey ? "Hoje" : undefined,
      headBg: day === data.todayKey ? "#fbf6ec" : undefined,
      today: day === data.todayKey,
      weekend: new Date(`${day}T12:00:00Z`).getUTCDay() % 6 === 0,
      dateKey: day,
      closedReason: closures.get(day),
      items: shown.filter((a) => a.dateKey === day),
      // Com uma só pessoa à vista (a própria agenda, ou escolhida em "Colaboradores"),
      // a semana mostra as ausências e as aulas de Pilates dela. Com várias, mostra só o
      // tempo bloqueado (reunião, tempo pessoal…) de cada uma, com o nome.
      blocks:
        visibleStaff.length === 1
          ? data.blocks.filter(
              (b) => b.staffId === visibleStaff[0].id && b.dateKey === day,
            )
          : data.blocks
              .filter(
                (b) =>
                  b.kind === "timeblock" &&
                  b.dateKey === day &&
                  b.staffId !== null &&
                  visibleIds.has(b.staffId),
              )
              .map((b) => ({
                ...b,
                reason: `${b.reason} · ${staffById.get(b.staffId!)?.name ?? ""}`,
              })),
    }));
  }

  // Horas fora do horário (ninguém à vista trabalha) ficam a cinzento.
  if (data.view !== "mes") {
    const allIds = visibleStaff.map((m) => m.id);
    columns = columns.map((c) => ({
      ...c,
      offHours: offHours(
        data.catalog.workingHours,
        c.staffId ? [c.staffId] : allIds,
        c.dateKey,
        data.hours.startMin,
        data.hours.endMin,
      ),
    }));
  }

  const title =
    data.view === "dia"
      ? formatLongDate(data.dateKey)
      : data.view === "semana"
        ? `${dayOfMonth(data.days[0])} – ${formatLongDate(data.days.at(-1)!).replace(/^[^,]+, /, "")}`
        : formatMonth(data.dateKey);

  const opened = openId
    ? data.appointments.find((a) => a.id === openId)
    : undefined;
  const quickAppt = quick
    ? data.appointments.find((a) => a.id === quick.id)
    : undefined;

  // Espaço vazio → colar a marcação "na mão" ou abrir uma nova, já com o dia,
  // a hora e o profissional (ou a sala) da coluna.
  function bookSlot(
    col: GridColumn,
    minute: number,
    action: "new" | "paste",
    staffOverride?: string | null,
  ) {
    const isStaffCol = !!col.staffId;
    const isRoomCol = data.view === "dia" && columnsMode === "sala";
    const time = minutesToTime(minute);
    if (action === "paste" && clip?.mode === "copy") {
      setBooking({
        kind: "new",
        dateKey: col.dateKey,
        time,
        staffId: col.staffId ?? clip.appt.staffId,
        copyOf: clip.appt,
      });
      return;
    }
    if (action === "paste" && clip?.mode === "cut") {
      setBooking({
        kind: "edit",
        appt: clip.appt,
        moveTo: {
          dateKey: col.dateKey,
          time,
          staffId: col.staffId,
        },
      });
      return;
    }
    setBooking({
      kind: "new",
      dateKey: col.dateKey,
      time,
      staffId: staffOverride
        ? staffOverride
        : isStaffCol
          ? col.staffId
          : picking
            ? undefined
            : staffById.has(data.myStaffId)
              ? data.myStaffId
              : undefined,
      resourceId: isRoomCol ? col.key : undefined,
      fromWaitlist: picking,
      client: picking ? undefined : bookFor,
    });
  }

  // Lista de espera a partir de um espaço vazio: profissional e dia/hora na nota.
  function waitlistHref(col: GridColumn, minute: number) {
    const q = new URLSearchParams({
      novo: "1",
      quando: `${col.dateKey}T${minutesToTime(minute)}`,
    });
    if (col.staffId) q.set("profissional", col.staffId);
    return `/agenda/espera?${q.toString()}`;
  }
  // Marcação cancelada que ainda não passou: quem da lista de espera pode vir?
  const freedSlotWaiting =
    canBook &&
    opened &&
    CANCELLED.has(opened.status) &&
    new Date(opened.startsAt) > new Date()
      ? slotCandidates(
          data.waitlist.entries,
          {
            staffId: opened.staffId,
            dateKey: opened.dateKey,
            busyClientIds: new Set(
              data.appointments
                .filter(
                  (a) =>
                    a.dateKey === opened.dateKey && !CANCELLED.has(a.status),
                )
                .map((a) => a.clientId),
            ),
          },
          data.catalog,
          data.waitlist.deadlines,
          data.todayKey,
        ).length
      : 0;
  const hiddenCount = data.staff.length - visibleStaff.length;

  // Nova marcação a começar na próxima hora livre (de 15 em 15 min) do dia aberto.
  function startNewBooking() {
    const now = new Date();
    const today = dateKeyOf(now);
    const day = data.view === "dia" ? data.dateKey : today;
    const next = Math.ceil((localMinutes(now) + 1) / 15) * 15;
    setBooking({
      kind: "new",
      dateKey: day,
      time: day === today && next < 20 * 60 ? minutesToTime(next) : "09:00",
      staffId: staffById.has(data.myStaffId) ? data.myStaffId : undefined,
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <section
        aria-label="Agenda"
        className="shadow-card overflow-hidden rounded-[22px] bg-white"
      >
        <div className="flex flex-wrap items-center gap-x-2 gap-y-2 border-b border-[#f0ede6] px-2 py-1 sm:px-3">
          <div className="flex items-center gap-0.5 rounded-[10px] p-0.5 ring-1 ring-[#ece9e2]">
            <button
              type="button"
              aria-label="Anterior"
              onClick={() =>
                go({ data: shiftDate(data.view, data.dateKey, -1) })
              }
              className="flex size-8 items-center justify-center rounded-lg hover:bg-[#f6f5f1]"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#33475a"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M15 18l-6-6 6-6" />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => go({ data: data.todayKey })}
              className="h-8 rounded-lg px-2.5 text-sm font-bold text-[#083050] hover:bg-[#f6f5f1]"
            >
              Hoje
            </button>
            <button
              type="button"
              aria-label="Seguinte"
              onClick={() =>
                go({ data: shiftDate(data.view, data.dateKey, 1) })
              }
              className="flex size-8 items-center justify-center rounded-lg hover:bg-[#f6f5f1]"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#33475a"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M9 18l6-6-6-6" />
              </svg>
            </button>
          </div>
          <h1
            className="mr-2 ml-1 text-[15px] font-bold tracking-tight first-letter:uppercase"
            data-testid="agenda-title"
          >
            {title}
          </h1>
          <div className="flex-1" />
          <div ref={menuRef} className="relative">
            <button
              type="button"
              aria-haspopup="true"
              aria-expanded={menuOpen}
              onClick={(e) => {
                // Abre para o lado onde há espaço (o botão pode estar à esquerda quando a barra parte em duas linhas).
                const r = e.currentTarget.getBoundingClientRect();
                setMenuAlign(
                  r.left + 288 > window.innerWidth ? "right" : "left",
                );
                setMenuOpen((o) => !o);
              }}
              className="flex h-8 items-center gap-2 rounded-[10px] px-2.5 text-sm font-semibold text-[#33475a] hover:bg-[#f6f5f1]"
            >
              {/* No telemóvel só o ícone, para a barra caber em menos linhas. */}
              <svg
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="sm:hidden"
              >
                <circle cx="9" cy="8" r="3.5" />
                <path d="M2.5 20c0-3.6 2.9-6.5 6.5-6.5s6.5 2.9 6.5 6.5M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20c0-2.8-1.7-5.1-4-6" />
              </svg>
              <span className="sr-only sm:not-sr-only">Colaboradores</span>
              <span
                className={`text-muted font-normal ${hiddenCount ? "" : "hidden sm:inline"}`}
              >
                {hiddenCount
                  ? `${visibleStaff.length} de ${data.staff.length}`
                  : "todos"}
              </span>
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#0b1f33"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                style={{ transform: menuOpen ? "rotate(180deg)" : undefined }}
              >
                <path d="M6 9l6 6 6-6" />
              </svg>
            </button>
            {menuOpen ? (
              <div
                className={`shadow-card absolute top-11 z-[60] max-h-[min(60vh,440px)] w-72 overflow-y-auto rounded-2xl bg-white p-2 shadow-xl ${menuAlign === "right" ? "right-0" : "left-0"}`}
              >
                <div className="mb-1 flex gap-2 border-b border-[#ece9e2] px-1 pt-1 pb-2">
                  <button
                    type="button"
                    onClick={() => saveHidden(new Set())}
                    className="h-9 rounded-lg border border-[#d5dbe2] px-3 text-sm font-semibold"
                  >
                    Mostrar todos
                  </button>
                  {staffById.has(data.myStaffId) ? (
                    <button
                      type="button"
                      onClick={() =>
                        saveHidden(
                          new Set(
                            data.staff
                              .filter((s) => s.id !== data.myStaffId)
                              .map((s) => s.id),
                          ),
                        )
                      }
                      className="h-9 rounded-lg border border-[#d5dbe2] px-3 text-sm font-semibold"
                    >
                      Só a minha
                    </button>
                  ) : null}
                </div>
                {data.staff.map((s) => {
                  const on = !hidden.has(s.id);
                  return (
                    <label
                      key={s.id}
                      className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-[#f6f5f1]"
                    >
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() => {
                          const next = new Set(hidden);
                          if (on) next.add(s.id);
                          else next.delete(s.id);
                          saveHidden(next);
                        }}
                        className="size-5"
                        style={{ accentColor: s.color }}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">{s.name}</span>
                        <span className="text-muted block text-xs">
                          {s.specs.join(" · ")}
                        </span>
                      </span>
                      <span
                        aria-hidden="true"
                        className="size-3 rounded-full"
                        style={{ background: s.color }}
                      />
                    </label>
                  );
                })}
              </div>
            ) : null}
          </div>
          <Segmented<AgendaView>
            label="Período"
            value={data.view}
            onChange={(v) => go({ vista: v })}
            options={[
              { value: "dia", label: "Dia" },
              { value: "semana", label: "Semana" },
              { value: "mes", label: "Mês" },
            ]}
          />
          {data.view !== "mes" ? (
            <button
              type="button"
              aria-expanded={moreOpts}
              aria-controls={optsId}
              data-testid="agenda-more-options"
              onClick={() => setMoreOpts((o) => !o)}
              className={`flex h-8 items-center gap-1.5 rounded-[10px] px-2.5 text-[13px] font-semibold text-[#083050] sm:hidden ${moreOpts ? "bg-[#e6ecf3]" : "bg-[#f1f4f8]"}`}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
                <circle cx="16" cy="7" r="2" />
                <circle cx="10" cy="17" r="2" />
              </svg>
              <span className="sr-only">Mais opções</span>
            </button>
          ) : null}
          {/* Telemóvel: intervalo e colunas só com «Opções»; no computador ficam sempre à vista. */}
          <div
            id={optsId}
            className={`${moreOpts ? "flex" : "hidden"} w-full flex-wrap items-center gap-2 max-sm:order-last sm:contents`}
          >
            {data.view !== "mes" ? (
              <Segmented<AgendaStep>
                label="Intervalo"
                value={step}
                onChange={(v) => go({ intervalo: v })}
                options={[
                  { value: 15, label: "15 min" },
                  { value: 30, label: "30 min" },
                  { value: 60, label: "1 h" },
                ]}
              />
            ) : null}
            {data.view === "semana" ? (
              <Segmented<WeekSplit>
                label="Profissionais na semana"
                value={weekSplit}
                onChange={(v) => go({ divisao: v })}
                options={[
                  { value: "juntos", label: "Juntos" },
                  { value: "profissional", label: "Por profissional" },
                ]}
              />
            ) : null}
            {data.view === "dia" ? (
              <Segmented<AgendaColumns>
                label="Colunas"
                value={columnsMode}
                onChange={(v) => go({ colunas: v })}
                options={[
                  { value: "profissional", label: "Profissional" },
                  { value: "sala", label: "Sala" },
                ]}
              />
            ) : null}
          </div>
          {canBook ? (
            <Link
              href="/agenda/espera"
              data-testid="waitlist-link"
              className="flex h-8 items-center gap-1.5 rounded-[10px] bg-[#f1f4f8] px-2.5 text-[13px] font-semibold text-[#083050] sm:px-3"
              title={
                waitingAttention
                  ? `${waitingAttention} a precisar de atenção hoje`
                  : undefined
              }
            >
              {/* No telemóvel só o ícone, para caber na linha de cima. */}
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="sm:hidden"
              >
                <circle cx="9" cy="7" r="3.5" />
                <path d="M2.5 20c0-3.6 2.9-6.5 6.5-6.5M15 12h6.5M15 16h6.5M15 20h6.5" />
              </svg>
              <span className="sr-only sm:not-sr-only">Lista de espera</span>
              {waitingCount ? (
                <span
                  data-testid="waitlist-badge"
                  className={`flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold ${waitingAttention ? "bg-[#b42318] text-white" : "bg-white text-[#083050]"}`}
                >
                  {waitingCount}
                  <span className="sr-only">
                    {" "}
                    {waitingCount === 1 ? "pessoa" : "pessoas"}
                    {waitingAttention
                      ? `, ${waitingAttention} a precisar de atenção`
                      : ""}
                  </span>
                </span>
              ) : null}
            </Link>
          ) : null}
        </div>
        {picking ? (
          <div
            role="status"
            data-testid="waitlist-picking"
            className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ece9e2] bg-[#fbf6ec] px-4 py-2.5 text-sm text-[#5c4415]"
          >
            <span>
              <strong>Lista de espera:</strong> {picking.clientName} ·{" "}
              {picking.serviceName ?? picking.disciplineName} (
              {URGENCY_LABELS[picking.urgency]}). Clica numa hora livre para
              marcar.
            </span>
            <button
              type="button"
              onClick={stopPicking}
              className="h-9 rounded-lg border border-[#d9b86a] bg-white px-3 font-semibold"
            >
              Cancelar
            </button>
          </div>
        ) : null}
        {bookFor && !picking ? (
          <div
            role="status"
            data-testid="booking-for-client"
            className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ece9e2] bg-[#fbf6ec] px-4 py-2.5 text-sm text-[#5c4415]"
          >
            <span>
              <strong>Nova marcação para {bookFor.name}.</strong> Carrega numa
              hora livre para marcar.
            </span>
            <button
              type="button"
              onClick={stopPicking}
              className="h-9 rounded-lg border border-[#d9b86a] bg-white px-3 font-semibold"
            >
              Cancelar
            </button>
          </div>
        ) : null}
        {clip ? (
          <div
            role="status"
            data-testid="clipboard"
            className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ece9e2] bg-[#fff4dd] px-4 py-2.5 text-sm text-[#5c3a00]"
          >
            <span>
              <strong>{clip.mode === "copy" ? "Copiada" : "Cortada"}:</strong>{" "}
              {clip.appt.clientName} · {clip.appt.serviceName}.{" "}
              {clip.mode === "copy"
                ? "Carrega num espaço livre e escolhe «Colar aqui» (podes colar várias vezes)."
                : "Carrega no espaço livre da nova hora e escolhe «Colar aqui»."}
            </span>
            <button
              type="button"
              onClick={() => setClip(null)}
              className="h-9 rounded-lg border border-[#d9b86a] bg-white px-3 font-semibold"
            >
              {clip.mode === "copy" ? "Terminar" : "Cancelar"}
            </button>
          </div>
        ) : null}
        {data.view === "semana" && weekSplit === "profissional" && narrow ? (
          <div
            role="group"
            aria-label="Dia da semana"
            className="flex gap-1.5 overflow-x-auto border-b border-[#ece9e2] px-3 py-2"
          >
            {data.days.map((day) => {
              const on =
                day ===
                (mobileDay && data.days.includes(mobileDay)
                  ? mobileDay
                  : defaultMobileDay(data.days, data.todayKey));
              return (
                <button
                  key={day}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setMobileDay(day)}
                  className={`h-9 flex-none rounded-full px-3 text-[13px] font-semibold first-letter:uppercase ${on ? "bg-[#083050] text-white" : "bg-[#f1f4f8] text-[#083050]"}`}
                >
                  {formatShortWeekday(day)} {dayOfMonth(day)}
                </button>
              );
            })}
          </div>
        ) : null}
        {data.view === "mes" ? (
          <MonthGrid
            days={data.days}
            monthPrefix={data.dateKey.slice(0, 7)}
            todayKey={data.todayKey}
            staff={visibleStaff}
            appointments={shown}
            closures={closures}
            onPickDay={(day) => go({ vista: "dia", data: day })}
          />
        ) : columns.length === 0 ? (
          <p className="text-muted p-8 text-center">
            Não há colaboradores para mostrar. Escolhe-os no menu
            “Colaboradores”.
          </p>
        ) : (
          <TimeGrid
            columns={columns}
            hours={data.hours}
            step={step}
            minColWidth={minColWidth}
            styleFor={styleFor(cardMeta)}
            onOpen={(a, rect) => setQuick({ id: a.id, rect })}
            hoverInfo={(a) => ({
              staffName: staffById.get(a.staffId)?.name,
              roomName: a.resourceId
                ? resById.get(a.resourceId)?.name
                : undefined,
            })}
            onSlotClick={
              canBook
                ? (col, minute, at) => {
                    // A escolher hora para alguém da lista de espera (ou para
                    // o cliente vindo da ficha): marca logo.
                    if (picking || bookFor) {
                      bookSlot(col, minute, "new");
                      return;
                    }
                    setSlot({ col, minute, x: at.x, y: at.y });
                  }
                : undefined
            }
            onBlockClick={
              canBook
                ? (block, col, minute, at) =>
                    setSlot({ col, minute, x: at.x, y: at.y, block })
                : undefined
            }
            onMove={(id, col, minute) => {
              const appt = data.appointments.find((a) => a.id === id);
              if (!appt || !canManage(appt)) return;
              setBooking({
                kind: "edit",
                appt,
                moveTo: {
                  dateKey: col.dateKey,
                  time: minutesToTime(minute),
                  staffId: col.staffId,
                },
              });
            }}
            canMove={(a) => canManage(a)}
          />
        )}
        <div className="text-muted flex flex-wrap gap-x-5 gap-y-1 border-t border-[#ece9e2] px-4 py-1 text-[11px]">
          <span>Cor = profissional · etiqueta = especialidade</span>
          <span className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2.5 w-4 rounded-sm border-[1.5px] border-dashed border-[#4a5b6b]"
            />
            Por confirmar
          </span>
          <span className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2.5 w-4 rounded-sm border-[1.5px] border-dashed border-[#4a5b6b]"
              style={{ background: standbyBackground("#4a5b6b") }}
            />
            Stand-by (nada enviado ao cliente)
          </span>
          <span className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2.5 w-4 rounded-sm"
              style={{
                backgroundColor: "rgb(91 107 122 / 0.14)",
                backgroundImage:
                  "repeating-linear-gradient(135deg, rgb(91 107 122 / 0.2) 0 1px, transparent 1px 4px)",
              }}
            />
            Fora do horário
          </span>
          <span>
            ✓ chegou · ✓✓ concluída · ✕ faltou ·{" "}
            <strong className="text-[#1d6b3a]">OK</strong> cliente confirmou
          </span>
        </div>
      </section>

      {slot ? (
        <SlotMenu
          key={`${slot.col.key}-${slot.col.dateKey}-${slot.minute}-${slot.x}-${slot.y}`}
          anchor={{ left: slot.x, top: slot.y, bottom: slot.y }}
          dateKey={slot.col.dateKey}
          minute={slot.minute}
          who={
            data.view === "dia" || slot.col.staffId ? slot.col.title : undefined
          }
          clip={
            clip ? { mode: clip.mode, clientName: clip.appt.clientName } : null
          }
          waitlistHref={waitlistHref(slot.col, slot.minute)}
          onPaste={() => {
            setSlot(null);
            bookSlot(slot.col, slot.minute, "paste");
          }}
          onNew={() => {
            setSlot(null);
            bookSlot(slot.col, slot.minute, "new", slot.block?.staffId);
          }}
          block={slot.block}
          onBlockTime={
            blockStaff.length
              ? () => {
                  setSlot(null);
                  setBlockDialog({
                    kind: "new",
                    dateKey: slot.col.dateKey,
                    time: minutesToTime(slot.minute),
                    staffId: blockStaffFor(slot.col),
                  });
                }
              : undefined
          }
          onEditBlock={
            slot.block && blockStaff.some((s) => s.id === slot.block?.staffId)
              ? () => {
                  setSlot(null);
                  setBlockDialog({ kind: "edit", block: slot.block! });
                }
              : undefined
          }
          onClose={closeSlot}
        />
      ) : null}
      {blockDialog ? (
        <BlockDialog
          key={blockDialog.kind === "edit" ? blockDialog.block.id : "new"}
          mode={blockDialog}
          staff={blockStaff}
          onClose={() => setBlockDialog(null)}
          onSaved={() => {
            setBlockDialog(null);
            router.refresh();
          }}
        />
      ) : null}
      {quickAppt && quick ? (
        <AppointmentQuickMenu
          key={quickAppt.id}
          appt={quickAppt}
          anchor={quick.rect}
          canManage={canManage(quickAppt)}
          canViewClient={data.permissions.includes("clients.view")}
          canViewClinical={data.permissions.includes("clinical.access")}
          canPay={data.permissions.includes("payments.manage")}
          onCheckout={() => {
            setQuick(null);
            setSelling({
              clientId: quickAppt.clientId,
              clientName: quickAppt.clientName,
              appointmentId: quickAppt.id,
            });
          }}
          onOpen={() => {
            setQuick(null);
            setOpenCancel(false);
            setOpenId(quickAppt.id);
          }}
          onCancel={() => {
            setQuick(null);
            setOpenCancel(true);
            setOpenId(quickAppt.id);
          }}
          onCopy={() => {
            setQuick(null);
            setClip({ mode: "copy", appt: quickAppt });
          }}
          onCut={() => {
            setQuick(null);
            setClip({ mode: "cut", appt: quickAppt });
          }}
          onClose={closeQuick}
          onChanged={() => router.refresh()}
        />
      ) : null}
      {opened ? (
        <AppointmentDialog
          key={`${opened.id}-${openCancel}`}
          startCancel={openCancel}
          appt={opened}
          staff={staffById.get(opened.staffId)}
          resource={
            opened.resourceId ? resById.get(opened.resourceId) : undefined
          }
          canManage={canManage(opened)}
          canViewClient={data.permissions.includes("clients.view")}
          canViewClinical={data.permissions.includes("clinical.access")}
          canPay={data.permissions.includes("payments.manage")}
          discounts={data.catalog.discounts.filter((d) =>
            discountUsable(
              d,
              opened.dateKey,
              data.catalog.services.find((s) => s.id === opened.serviceId)
                ?.disciplineId ?? null,
            ),
          )}
          onClose={() => setOpenId(null)}
          onChanged={() => router.refresh()}
          onReschedule={() => {
            setOpenId(null);
            setBooking({ kind: "edit", appt: opened });
          }}
          onCopy={() => {
            setOpenId(null);
            setClip({ mode: "copy", appt: opened });
          }}
          onCut={() => {
            setOpenId(null);
            setClip({ mode: "cut", appt: opened });
          }}
          freedSlotWaiting={freedSlotWaiting}
          onFillSlot={() => {
            setOpenId(null);
            setBooking({
              kind: "new",
              dateKey: opened.dateKey,
              time: minutesToTime(opened.startMin),
              staffId: opened.staffId,
            });
          }}
        />
      ) : null}
      {canBook ? (
        // "Nova marcação" é um botão redondo no canto (não ocupa uma linha da agenda).
        <button
          type="button"
          aria-label="Nova marcação"
          title="Nova marcação"
          data-testid="new-booking-fab"
          onClick={startNewBooking}
          className={`glass-fab fixed right-5 z-40 flex size-14 items-center justify-center rounded-full bg-[#c89d56]/[0.86] text-[#083050] hover:bg-[#d4ad6c] focus-visible:ring-4 focus-visible:ring-[#083050]/30 ${data.permissions.includes("payments.manage") ? "bottom-[92px]" : "bottom-5"}`}
        >
          <svg
            width="26"
            height="26"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
      ) : null}
      {data.permissions.includes("payments.manage") ? (
        <button
          type="button"
          aria-label="Caixa: nova venda"
          title="Caixa: nova venda"
          data-testid="sale-fab"
          onClick={() => setSelling(true)}
          className="glass-fab fixed right-5 bottom-5 z-40 flex size-14 items-center justify-center rounded-full bg-[#083050]/[0.84] text-white hover:bg-[#0b3d66] focus-visible:ring-4 focus-visible:ring-[#083050]/30"
        >
          <svg
            width="26"
            height="26"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="2.5" y="6" width="19" height="12" rx="2" />
            <circle cx="12" cy="12" r="2.6" />
            <path d="M6 9.5v5M18 9.5v5" />
          </svg>
        </button>
      ) : null}
      {selling ? (
        <SaleDialog
          key={typeof selling === "object" ? selling.appointmentId : "new"}
          client={
            typeof selling === "object"
              ? { id: selling.clientId, name: selling.clientName }
              : null
          }
          appointmentId={
            typeof selling === "object" ? selling.appointmentId : undefined
          }
          canCreateClient={data.permissions.includes("clients.manage")}
          onClose={() => setSelling(false)}
          onDone={() => router.refresh()}
        />
      ) : null}
      {booking ? (
        <BookingDialog
          mode={booking}
          data={data}
          onClose={() => setBooking(null)}
          onSaved={() => {
            // Cortar e colar: depois de mudar, a marcação sai da "mão".
            if (booking.kind === "edit" && clip?.mode === "cut") setClip(null);
            setBooking(null);
            if (
              booking.kind === "new" &&
              (booking.fromWaitlist || booking.client)
            )
              stopPicking();
            else router.refresh();
          }}
          onSavedKeepOpen={
            booking.kind === "new" && !booking.fromWaitlist && !booking.client
              ? () => router.refresh()
              : undefined
          }
        />
      ) : null}
    </div>
  );
}
