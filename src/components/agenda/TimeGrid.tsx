"use client";

import { useEffect, useRef, useState } from "react";
import { assignLanes, limitLanes } from "@/lib/agenda/layout";
import { snapMinutes } from "@/lib/agenda/booking";
import {
  isStandby,
  STANDBY_LABEL,
  standbyBackground,
} from "@/lib/agenda/standby";
import {
  type AgendaAppointment,
  type AgendaBlock,
  DAY_END_MIN as DEFAULT_END_MIN,
  DAY_START_MIN as DEFAULT_START_MIN,
} from "@/lib/agenda/types";
import type { AgendaStep } from "@/lib/agenda/range";
import { dateKeyOf, localMinutes, minutesToTime } from "@/lib/time/lisbon";
import { AppointmentHoverCard, type HoverInfo } from "./AppointmentHoverCard";
import { MoreMenu } from "./MoreMenu";

export type GridColumn = {
  key: string;
  title: string;
  subtitle?: string;
  dot?: string;
  headBg?: string;
  /** Dia desta coluna (a linha de "agora" é mais forte no dia de hoje). */
  dateKey: string;
  closedReason?: string;
  /** Partes do dia fora do horário (cinzento; continua a poder carregar-se). */
  offHours?: { startMin: number; endMin: number }[];
  /** Hoje (cabeçalho com sublinhado dourado) e fim de semana (fundo mais suave). */
  today?: boolean;
  weekend?: boolean;
  items: AgendaAppointment[];
  blocks: AgendaBlock[];
  /** Coluna de um profissional (dia por profissional ou semana por profissional). */
  staffId?: string;
  /** Semana por profissional: o dia (por cima das colunas) e se é a 1.ª coluna do dia. */
  group?: string;
  groupStart?: boolean;
};

export type CardStyle = { bg: string; dot: string; meta: string };

const DRAG_TYPE = "application/x-rclinic-appointment";
const GRAB_TYPE = "application/x-rclinic-grab";

const SLOT_PX: Record<AgendaStep, number> = { 15: 22, 30: 28, 60: 44 };
/** Altura do cabeçalho dos dias e espaço para a legenda por baixo da grelha. */
const HEAD_PX = 40;
/** Linha com o nome do dia por cima das colunas (semana por profissional). */
const GROUP_PX = 28;
const BELOW_PX = 30;
/** Mais pequeno do que isto, as marcações deixam de se ler: aí desliza-se. */
const MIN_SLOT_PX: Record<AgendaStep, number> = { 15: 22, 30: 15, 60: 28 };
/** Largura mínima de uma marcação lado a lado; mais estreita, vai para o «+N». */
const MIN_CARD_PX = 90;
const STATUS_ICON: Partial<Record<AgendaAppointment["status"], string>> = {
  arrived: " ✓",
  completed: " ✓✓",
  no_show: " ✕",
};

/** Etiqueta «Stand-by»: a hora está guardada até o cliente confirmar. */
function StandbyBadge({ a }: { a: AgendaAppointment }) {
  if (!isStandby(a)) return null;
  return (
    <span
      data-testid="standby-badge"
      title="Em stand-by: nada foi enviado ao cliente"
      className="flex-none rounded-[4px] bg-[#fdf1dc] px-1 text-[10px] leading-[14px] font-bold text-[#7a4e0e]"
    >
      {STANDBY_LABEL}
    </span>
  );
}

/** Etiqueta «OK»: o cliente confirmou pelo link do lembrete. */
function ConfirmedBadge({ a }: { a: AgendaAppointment }) {
  if (
    !a.clientConfirmedAt ||
    (a.status !== "pending" && a.status !== "confirmed")
  )
    return null;
  return (
    <span
      data-testid="client-confirmed"
      title="O cliente confirmou pelo lembrete"
      className="flex-none rounded-[4px] bg-[#e3f1e7] px-1 text-[10px] leading-[14px] font-bold text-[#1d6b3a]"
    >
      OK
      <span className="sr-only"> (o cliente confirmou)</span>
    </span>
  );
}

export function TimeGrid({
  columns,
  step,
  minColWidth,
  styleFor,
  onOpen,
  onSlotClick,
  onBlockClick,
  onMove,
  canMove,
  hours,
  hoverInfo,
}: {
  columns: GridColumn[];
  step: AgendaStep;
  minColWidth: number;
  styleFor: (a: AgendaAppointment) => CardStyle;
  /** Carregar numa marcação: `rect` é onde ela está no ecrã (para o menu rápido). */
  onOpen: (a: AgendaAppointment, rect: DOMRect) => void;
  /** Clique num espaço vazio da coluna (minutos desde a meia-noite, já arredondados). */
  /** Carregar num espaço vazio: coluna, minuto e onde (no ecrã) se carregou. */
  onSlotClick?: (
    col: GridColumn,
    minute: number,
    at: { x: number; y: number },
  ) => void;
  /** Carregar num tempo bloqueado (reunião, tempo pessoal…). */
  onBlockClick?: (
    block: AgendaBlock,
    col: GridColumn,
    minute: number,
    at: { x: number; y: number },
  ) => void;
  /** Arrastar uma marcação para outra hora (no computador). */
  onMove?: (appointmentId: string, col: GridColumn, minute: number) => void;
  canMove?: (a: AgendaAppointment) => boolean;
  /** Horas visíveis (minutos desde a meia-noite); por omissão 7:00–21:00. */
  hours?: { startMin: number; endMin: number };
  /** Profissional e sala para o resumo que aparece ao passar o rato. */
  hoverInfo?: (a: AgendaAppointment) => HoverInfo;
}) {
  // Resumo ao passar o rato (só com rato: nos ecrãs táteis abre-se a marcação).
  const [hover, setHover] = useState<{
    appt: AgendaAppointment;
    rect: DOMRect;
  } | null>(null);
  const hoverTimer = useRef<number | null>(null);
  const clearHover = () => {
    if (hoverTimer.current) window.clearTimeout(hoverTimer.current);
    hoverTimer.current = null;
    setHover(null);
  };
  useEffect(() => {
    if (!hover) return;
    const close = () => setHover(null);
    window.addEventListener("scroll", close, true);
    return () => window.removeEventListener("scroll", close, true);
  }, [hover]);
  useEffect(
    () => () => {
      if (hoverTimer.current) window.clearTimeout(hoverTimer.current);
    },
    [],
  );
  const DAY_START_MIN = hours?.startMin ?? DEFAULT_START_MIN;
  const DAY_END_MIN = hours?.endMin ?? DEFAULT_END_MIN;
  // De 30 em 30 min (e de hora a hora) o dia inteiro cabe no ecrã, sem deslizar
  // (como no Zappy). De 15 em 15 min, ou em ecrãs pequenos, desliza-se.
  const wrapRef = useRef<HTMLDivElement>(null);
  const [fitPx, setFitPx] = useState<number | null>(null);
  const [measured, setMeasured] = useState(false);
  // Largura de cada coluna (para saber quantas marcações cabem lado a lado).
  const [colPx, setColPx] = useState<number | null>(null);
  const [more, setMore] = useState<{
    items: AgendaAppointment[];
    rect: DOMRect;
  } | null>(null);
  const closeMore = () => setMore(null);
  const grouped = columns.some((c) => c.group);
  // Dias por cima das colunas: um bloco por dia, com a largura das suas colunas.
  const groups: { label: string; count: number; today: boolean }[] = [];
  if (grouped)
    for (const c of columns) {
      if (c.groupStart || !groups.length)
        groups.push({ label: c.group ?? "", count: 0, today: !!c.today });
      groups[groups.length - 1].count++;
    }
  useEffect(() => {
    const slots = (DAY_END_MIN - DAY_START_MIN) / step;
    const calc = () => {
      setMeasured(true);
      const el = wrapRef.current;
      if (el && columns.length)
        setColPx(Math.max(minColWidth, (el.clientWidth - 60) / columns.length));
      if (!el || step === 15 || window.innerWidth < 768) {
        setFitPx(null);
        return;
      }
      const top = el.getBoundingClientRect().top + window.scrollY;
      const avail =
        window.innerHeight -
        top -
        HEAD_PX -
        BELOW_PX -
        (grouped ? GROUP_PX : 0);
      const px = Math.floor(avail / slots);
      setFitPx(px >= MIN_SLOT_PX[step] ? Math.min(px, 60) : null);
    };
    const id = requestAnimationFrame(calc);
    window.addEventListener("resize", calc);
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener("resize", calc);
    };
  }, [step, DAY_START_MIN, DAY_END_MIN, columns.length, minColWidth, grouped]);
  const slotPx = fitPx ?? SLOT_PX[step];
  const pxPerMin = slotPx / step;
  const height = (DAY_END_MIN - DAY_START_MIN) * pxPerMin;
  const y = (min: number) => (min - DAY_START_MIN) * pxPerMin;

  const ticks: number[] = [];
  for (let m = DAY_START_MIN; m < DAY_END_MIN; m += step) ticks.push(m);

  // Linha da hora atual (só depois de abrir no navegador, para não variar entre servidor e cliente).
  const [now, setNow] = useState<{ day: string; min: number } | null>(null);
  useEffect(() => {
    const tick = () => {
      const d = new Date();
      setNow({ day: dateKeyOf(d), min: localMinutes(d) });
    };
    tick();
    const t = setInterval(tick, 60_000);
    return () => clearInterval(t);
  }, []);

  return (
    <div
      ref={wrapRef}
      className={fitPx ? "overflow-x-auto" : "max-h-[72vh] overflow-auto"}
      data-fit={fitPx ? "true" : undefined}
      data-ready={measured ? "true" : undefined}
      data-hours={`${minutesToTime(DAY_START_MIN)}-${minutesToTime(DAY_END_MIN)}`}
    >
      {grouped ? (
        <div
          className="sticky top-0 z-[45] flex border-b border-[#ece9e2] bg-white"
          style={{
            minWidth: 60 + columns.length * minColWidth,
            height: GROUP_PX,
          }}
          data-testid="week-day-groups"
        >
          <div className="sticky left-0 z-10 w-[60px] flex-none bg-white" />
          {groups.map((g, i) => (
            <div
              key={`${g.label}-${i}`}
              className="flex items-center justify-center border-l-2 border-[#d9d2c4] text-[13px] font-bold first-letter:uppercase"
              style={{
                flex: g.count,
                minWidth: g.count * minColWidth,
                boxShadow: g.today ? "inset 0 -2px 0 #c89d56" : undefined,
                background: g.today ? "#fbf6ec" : undefined,
              }}
            >
              {g.label}
            </div>
          ))}
        </div>
      ) : null}
      <div
        className="flex"
        style={{ minWidth: 60 + columns.length * minColWidth }}
      >
        <div className="sticky left-0 z-30 w-[60px] flex-none border-r border-[#f0ede6] bg-white">
          <div
            className="sticky z-40 h-10 border-b border-[#ece9e2] bg-white"
            style={{ top: grouped ? GROUP_PX : 0 }}
          />
          <div className="relative" style={{ height }}>
            {now && now.min >= DAY_START_MIN && now.min < DAY_END_MIN ? (
              <span
                className="absolute right-1 z-10 -translate-y-1/2 rounded-md bg-[#c89d56] px-1.5 py-0.5 text-[10px] font-extrabold text-[#0b1f33]"
                style={{ top: y(now.min) }}
              >
                {minutesToTime(now.min)}
              </span>
            ) : null}
            {ticks
              // Com a grelha apertada (agenda a caber no ecrã) só as horas certas.
              .filter((m) => slotPx >= 22 || m % 60 === 0)
              .map((m) => (
                <div
                  key={m}
                  className={`absolute right-2 left-0 text-right text-xs ${m === DAY_START_MIN ? "translate-y-0.5" : "-translate-y-[7px]"}`}
                  style={{
                    top: y(m),
                    color: m % 60 === 0 ? "#4a5b6b" : "#66737f",
                    fontWeight: m % 60 === 0 ? 600 : 400,
                    fontSize: m % 60 === 0 ? 11 : 10,
                  }}
                >
                  {minutesToTime(m)}
                </div>
              ))}
          </div>
        </div>

        {columns.map((col) => {
          const visible = col.items.filter(
            (a) => a.endMin > DAY_START_MIN && a.startMin < DAY_END_MIN,
          );
          const placed = assignLanes(
            visible.map((a) => ({
              id: a.id,
              start: a.startMin,
              end: a.endMin,
            })),
          );
          // Coluna estreita: as que cabem lado a lado e um «+N» com as outras.
          const { shown, overflow } = colPx
            ? limitLanes(placed, colPx / MIN_CARD_PX)
            : { shown: placed, overflow: [] };
          const lanes = new Map(shown.map((p) => [p.id, p]));
          const byId = new Map(visible.map((a) => [a.id, a]));
          return (
            <section
              key={col.key}
              aria-label={col.group ? `${col.title} · ${col.group}` : col.title}
              className={`flex-1 border-r border-[#f0ede6] ${col.groupStart ? "border-l-2 border-l-[#d9d2c4]" : ""}`}
              style={{ minWidth: minColWidth }}
            >
              <div
                className={`sticky z-20 flex h-10 items-center justify-center border-b border-[#ece9e2] ${col.group ? "gap-1 px-1" : "gap-2 px-2.5"}`}
                style={{
                  top: grouped ? GROUP_PX : 0,
                  background:
                    col.headBg ?? (col.weekend ? "#faf9f6" : "#ffffff"),
                  boxShadow: col.today ? "inset 0 -2px 0 #c89d56" : undefined,
                }}
              >
                {col.dot ? (
                  <span
                    aria-hidden="true"
                    className={`flex-none rounded-full ${col.group ? "size-2" : "size-2.5"}`}
                    style={{ background: col.dot }}
                  />
                ) : null}
                <span className="min-w-0">
                  <span
                    className={`block truncate font-bold tracking-wide first-letter:uppercase ${col.group ? "text-[12px]" : "text-[13px]"}`}
                  >
                    {col.title}
                  </span>
                  {col.subtitle ? (
                    <span className="text-muted block truncate text-xs">
                      {col.subtitle}
                    </span>
                  ) : null}
                </span>
              </div>
              <div
                className="relative"
                data-testid="grid-column"
                data-slot-px={slotPx}
                onClick={(e) => {
                  if (!onSlotClick || e.target !== e.currentTarget) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const minute =
                    DAY_START_MIN + (e.clientY - rect.top) / pxPerMin;
                  onSlotClick(col, snapMinutes(minute, step), {
                    x: e.clientX,
                    y: e.clientY,
                  });
                }}
                onDragOver={(e) => {
                  if (onMove && e.dataTransfer.types.includes(DRAG_TYPE))
                    e.preventDefault();
                }}
                onDrop={(e) => {
                  const id = e.dataTransfer.getData(DRAG_TYPE);
                  if (!onMove || !id) return;
                  e.preventDefault();
                  const rect = e.currentTarget.getBoundingClientRect();
                  // Topo do cartão onde se largou (desconta onde se agarrou nele).
                  const grabbed =
                    Number(e.dataTransfer.getData(GRAB_TYPE)) || 0;
                  const minute =
                    DAY_START_MIN + (e.clientY - grabbed - rect.top) / pxPerMin;
                  // Ao largar, arredonda para a hora mais próxima (não para baixo).
                  onMove(id, col, snapMinutes(minute + step / 2, step));
                }}
                style={{
                  cursor: onSlotClick ? "pointer" : undefined,
                  height,
                  backgroundColor: col.today
                    ? "#fffdf8"
                    : col.weekend
                      ? "#fcfbf9"
                      : undefined,
                  // Linha da hora certa mais grossa e escura (2 px) do que as de 30/15 min (1 px).
                  backgroundImage:
                    "linear-gradient(to bottom, #d9d2c4 2px, transparent 2px), linear-gradient(to bottom, #f1eee8 1px, transparent 1px)",
                  backgroundSize: `100% ${60 * pxPerMin}px, 100% ${slotPx}px`,
                }}
              >
                {col.offHours?.map((o) => (
                  <div
                    key={o.startMin}
                    aria-hidden
                    data-testid="off-hours"
                    className="pointer-events-none absolute inset-x-0"
                    style={{
                      top: y(o.startMin),
                      height: (o.endMin - o.startMin) * pxPerMin,
                      backgroundColor: "rgb(91 107 122 / 0.1)",
                      backgroundImage:
                        "repeating-linear-gradient(135deg, rgb(91 107 122 / 0.1) 0 1px, transparent 1px 8px)",
                    }}
                  />
                ))}
                {col.closedReason ? (
                  <div className="absolute inset-0 z-10 flex items-start justify-center bg-[#f1f3f6]/80 p-3 text-center text-sm text-[#4a5b6b]">
                    Clínica fechada — {col.closedReason}
                  </div>
                ) : null}
                {col.blocks.map((b) => {
                  // Bloqueios ao mesmo tempo (várias pessoas na semana) ficam lado a lado.
                  const same = col.blocks.filter(
                    (o) =>
                      o.kind === "timeblock" &&
                      o.startMin < b.endMin &&
                      b.startMin < o.endMin,
                  );
                  const share = Math.max(same.length, 1);
                  const at = Math.max(same.indexOf(b), 0);
                  return b.kind === "timeblock" ? (
                    <button
                      key={b.id}
                      type="button"
                      aria-haspopup="menu"
                      data-testid="time-block"
                      title={b.note ?? undefined}
                      disabled={!onBlockClick}
                      onClick={(e) => {
                        if (!onBlockClick) return;
                        const rect =
                          e.currentTarget.parentElement!.getBoundingClientRect();
                        const minute =
                          DAY_START_MIN + (e.clientY - rect.top) / pxPerMin;
                        onBlockClick(b, col, snapMinutes(minute, step), {
                          x: e.clientX,
                          y: e.clientY,
                        });
                      }}
                      className="absolute overflow-hidden rounded-md border-l-[3px] border-[#8a98a6] bg-[#eceef1] px-1.5 py-1 text-left text-xs leading-tight text-[#3d4b59] hover:bg-[#e3e7ec] disabled:cursor-default"
                      style={{
                        left: `calc(${(100 / share) * at}% + 4px)`,
                        width: `calc(${100 / share}% - 8px)`,
                        top: y(b.startMin) + 1,
                        height: Math.max(
                          (b.endMin - b.startMin) * pxPerMin - 2,
                          16,
                        ),
                      }}
                    >
                      <span className="font-semibold">{b.reason}</span>{" "}
                      <span className="text-[#5b6b7a]">
                        {minutesToTime(b.realStartMin ?? b.startMin)}–
                        {minutesToTime(b.realEndMin ?? b.endMin)}
                      </span>
                      {b.note ? (
                        <span className="block truncate">{b.note}</span>
                      ) : null}
                    </button>
                  ) : (
                    <div
                      key={b.id}
                      data-testid={
                        b.kind === "pilates" ? "pilates-block" : "absence-block"
                      }
                      className="absolute right-1 left-1 rounded-md p-1.5 text-xs text-[#4a5b6b]"
                      style={{
                        top: y(b.startMin) + 1,
                        height: Math.max(
                          (b.endMin - b.startMin) * pxPerMin - 2,
                          16,
                        ),
                        background:
                          b.kind === "pilates"
                            ? "#eceef1"
                            : "repeating-linear-gradient(135deg, #f3f0ea 0 8px, #e2e7ec 8px 16px)",
                      }}
                    >
                      {b.kind === "pilates" ? (
                        <span className="font-semibold">Pilates</span>
                      ) : (
                        <>Ausência — {b.reason}</>
                      )}
                    </div>
                  );
                })}
                {overflow.map((o) => {
                  const items = o.ids
                    .map((id) => byId.get(id))
                    .filter((a): a is AgendaAppointment => Boolean(a))
                    .sort((a, b) => a.startMin - b.startMin);
                  const start = Math.max(
                    Math.min(...items.map((a) => a.startMin)),
                    DAY_START_MIN,
                  );
                  const end = Math.min(
                    Math.max(...items.map((a) => a.endMin)),
                    DAY_END_MIN,
                  );
                  const w = 100 / o.lanes;
                  return (
                    <button
                      key={`more-${o.group}`}
                      type="button"
                      aria-haspopup="menu"
                      aria-label={`Mais ${items.length} marcações`}
                      data-testid="more-appointments"
                      onClick={(e) => {
                        clearHover();
                        setMore({
                          items,
                          rect: e.currentTarget.getBoundingClientRect(),
                        });
                      }}
                      className="absolute z-[5] flex items-center justify-center rounded-[9px] bg-[#083050] text-sm font-bold text-white hover:bg-[#0b3d66] focus-visible:ring-2 focus-visible:ring-[#c89d56]"
                      style={{
                        top: y(start) + 2,
                        height: Math.max((end - start) * pxPerMin - 3, 18),
                        left: `calc(${o.lane * w}% + 3px)`,
                        width: `calc(${w}% - 6px)`,
                      }}
                    >
                      +{items.length}
                    </button>
                  );
                })}
                {visible
                  .filter((a) => lanes.has(a.id))
                  .map((a) => {
                    const overBlock = (x: typeof a) =>
                      col.blocks.some(
                        (b) =>
                          b.kind === "timeblock" &&
                          b.startMin < x.endMin &&
                          x.startMin < b.endMin,
                      );
                    const lane = lanes.get(a.id) ?? { lane: 0, lanes: 1 };
                    const w = 100 / lane.lanes;
                    const s = styleFor(a);
                    const top = y(Math.max(a.startMin, DAY_START_MIN)) + 1;
                    const h = Math.max(
                      (Math.min(a.endMin, DAY_END_MIN) -
                        Math.max(a.startMin, DAY_START_MIN)) *
                        pxPerMin -
                        2,
                      18,
                    );
                    return (
                      <button
                        key={a.id}
                        type="button"
                        aria-haspopup="menu"
                        onClick={(e) => {
                          clearHover();
                          onOpen(a, e.currentTarget.getBoundingClientRect());
                        }}
                        onMouseEnter={(e) => {
                          if (
                            !window.matchMedia(
                              "(hover: hover) and (pointer: fine)",
                            ).matches
                          )
                            return;
                          const el = e.currentTarget;
                          if (hoverTimer.current)
                            window.clearTimeout(hoverTimer.current);
                          hoverTimer.current = window.setTimeout(() => {
                            setHover({
                              appt: a,
                              rect: el.getBoundingClientRect(),
                            });
                          }, 350);
                        }}
                        onMouseLeave={clearHover}
                        onMouseDown={clearHover}
                        draggable={Boolean(onMove && canMove?.(a))}
                        onDragStart={(e) => {
                          clearHover();
                          e.dataTransfer.setData(DRAG_TYPE, a.id);
                          e.dataTransfer.setData(
                            GRAB_TYPE,
                            String(
                              e.clientY -
                                e.currentTarget.getBoundingClientRect().top,
                            ),
                          );
                          e.dataTransfer.effectAllowed = "move";
                        }}
                        data-testid="appointment-card"
                        data-standby={isStandby(a) ? "true" : undefined}
                        className="absolute z-[5] cursor-pointer overflow-hidden rounded-[9px] py-0.5 pr-1.5 pl-2.5 text-left leading-tight text-[#0b1f33] transition-shadow hover:ring-2 hover:ring-[#083050]/30 focus-visible:ring-2 focus-visible:ring-[#083050]"
                        style={{
                          top: top + 1,
                          height: h - 1,
                          left: `calc(${lane.lane * w}% + 3px)`,
                          // Por cima de um tempo bloqueado, deixa uma faixa à
                          // direita para se poder carregar no bloqueio.
                          width: `calc(${w}% - ${overBlock(a) && lane.lane === lane.lanes - 1 ? 26 : 6}px)`,
                          background: isStandby(a)
                            ? standbyBackground(s.dot)
                            : a.status === "pending"
                              ? "#ffffff"
                              : s.bg,
                          border:
                            a.status === "pending"
                              ? `1.5px dashed ${s.dot}`
                              : "0",
                          boxShadow:
                            a.status === "pending"
                              ? undefined
                              : `inset 3px 0 0 ${s.dot}, 0 1px 2px rgba(11,31,51,0.06), 0 4px 10px rgba(11,31,51,0.05)`,
                          opacity:
                            a.status === "completed" || a.status === "no_show"
                              ? 0.75
                              : 1,
                        }}
                      >
                        {h < 30 ? (
                          // Marcação curta numa grelha apertada: uma só linha.
                          <span className="flex h-full items-center gap-1 overflow-hidden text-[11px] whitespace-nowrap">
                            {/* Coluna estreita: a hora vê-se na régua; o nome é o que importa. */}
                            <span
                              className={
                                (colPx ?? 999) < 100
                                  ? "sr-only"
                                  : "text-[#33475a]"
                              }
                            >
                              {minutesToTime(a.startMin)}
                            </span>
                            <span className="truncate font-semibold">
                              {a.clientName}
                            </span>
                            <span className="text-[#33475a]">
                              {STATUS_ICON[a.status] ?? ""}
                            </span>
                            <StandbyBadge a={a} />
                            <ConfirmedBadge a={a} />
                          </span>
                        ) : (
                          <>
                            <span className="flex items-center gap-1 overflow-hidden text-[11px] whitespace-nowrap text-[#33475a]">
                              <span
                                aria-hidden="true"
                                className="size-[7px] flex-none rounded-full"
                                style={{ background: s.dot }}
                              />
                              {minutesToTime(a.startMin)}
                              {/* A cor do profissional fica no ponto; o texto fica escuro para se ler bem. */}
                              <span className="font-bold tracking-wide text-[#0b1f33]">
                                {a.specLabel}
                              </span>
                              {STATUS_ICON[a.status] ?? ""}
                              <StandbyBadge a={a} />
                              <ConfirmedBadge a={a} />
                            </span>
                            <span className="block truncate text-xs font-semibold">
                              {a.clientName}
                            </span>
                            {h >= 44 ? (
                              <span className="text-muted block truncate text-[11px]">
                                {s.meta}
                              </span>
                            ) : null}
                          </>
                        )}
                      </button>
                    );
                  })}
                {/* A linha da hora atravessa todos os dias; no dia de hoje é mais forte. */}
                {now && now.min >= DAY_START_MIN && now.min < DAY_END_MIN ? (
                  <div
                    aria-hidden="true"
                    data-testid="now-line"
                    data-today={now.day === col.dateKey ? "true" : undefined}
                    className={`pointer-events-none absolute right-0 left-0 z-[6] border-[#c89d56] ${now.day === col.dateKey ? "border-t-2" : "border-t opacity-70"}`}
                    style={{ top: y(now.min) }}
                  />
                ) : null}
              </div>
            </section>
          );
        })}
      </div>
      {more ? (
        <MoreMenu
          anchor={more.rect}
          items={more.items}
          dotFor={(a) => styleFor(a).dot}
          onPick={(a, rect) => {
            setMore(null);
            onOpen(a, rect);
          }}
          onClose={closeMore}
        />
      ) : null}
      {hover ? (
        <AppointmentHoverCard
          appt={hover.appt}
          anchor={hover.rect}
          info={hoverInfo?.(hover.appt) ?? {}}
        />
      ) : null}
    </div>
  );
}
