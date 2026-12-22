import type { Metadata } from "next";
import Link from "next/link";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { ensureSessions, loadWeek } from "@/lib/pilates/queries";
import {
  addDays,
  dateKeyOf,
  formatLongDate,
  formatTime,
  isDateKey,
  isoWeekday,
} from "@/lib/time/lisbon";
import { formatDateKey } from "@/lib/time/format";
import { PilatesAgendaGrid } from "@/components/pilates/PilatesAgendaGrid";
import {
  buildColumns,
  classHours,
  type PilatesAgendaMode,
} from "@/lib/pilates/agenda";
import { formatShortWeekday, localMinutes } from "@/lib/time/lisbon";

type View = "semana" | "dia" | "lista";
const navBtn =
  "flex h-8 items-center rounded-lg px-2.5 text-[13px] font-semibold text-[#33475a] no-underline hover:bg-[#f6f5f1]";
const seg = (on: boolean) =>
  `flex h-8 items-center rounded-full px-3 text-[13px] no-underline ${on ? "glass-pill font-bold text-[#083050]" : "font-semibold text-[#4a5b6b]"}`;

export const metadata: Metadata = { title: "Pilates — aulas" };
export const instant = false;

export default async function PilatesWeekPage({
  searchParams,
}: PageProps<"/aulas">) {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const perms = await getMyPermissions();
  if (!perms.has("pilates.attendance") && !perms.has("pilates.manage"))
    return null;

  const sp = await searchParams;
  const today = dateKeyOf(new Date());
  const view: View =
    sp.vista === "dia" || sp.vista === "lista" ? sp.vista : "semana";
  const by = sp.por === "sala" ? "sala" : "instrutor";
  const dayParam =
    typeof sp.dia === "string" && isDateKey(sp.dia) ? sp.dia : null;
  const ref =
    dayParam ??
    (typeof sp.semana === "string" && isDateKey(sp.semana) ? sp.semana : today);
  const monday = addDays(ref, 1 - isoWeekday(ref));
  const problems = await ensureSessions();
  const sessions = await loadWeek(monday);

  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const byDay = new Map(
    days.map((d) => [
      d,
      sessions.filter((s) => dateKeyOf(new Date(s.startsAt)) === d),
    ]),
  );

  // Agenda: semana (colunas = dias) ou um dia (colunas = instrutores ou salas).
  const day =
    dayParam ??
    (monday <= today && today <= addDays(monday, 6) ? today : monday);
  const mode: PilatesAgendaMode =
    view === "dia" ? (by === "sala" ? "room" : "staff") : "week";
  const columns =
    view === "lista"
      ? []
      : buildColumns(sessions, {
          mode,
          days: view === "dia" ? [day] : days,
          dayLabel: (d) =>
            `${formatShortWeekday(d)} ${d.slice(8)}/${d.slice(5, 7)}`,
        });
  // Quem gere o Pilates vê a grelha mesmo sem aulas, para carregar numa hora livre.
  const canManage = perms.has("pilates.manage");
  const gridColumns =
    columns.length || !canManage || view === "lista"
      ? columns
      : [
          {
            key: "-",
            label: `${formatShortWeekday(day)} ${day.slice(8)}/${day.slice(5, 7)}`,
            items: [],
          },
        ];
  const hours = classHours(columns.flatMap((c) => c.items));
  const step = view === "dia" ? 1 : 7;
  const base = view === "dia" ? day : monday;
  const link = (p: Record<string, string>) => {
    const q = new URLSearchParams({
      ...(view !== "semana" ? { vista: view } : {}),
      ...(view === "dia" ? { dia: base, por: by } : { semana: monday }),
      ...p,
    });
    return `/aulas?${q.toString()}`;
  };
  const title =
    view === "dia"
      ? formatLongDate(day)
      : `Semana de ${formatDateKey(monday)} a ${formatDateKey(addDays(monday, 6))}`;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold first-letter:uppercase">
          {title}
        </h2>
        <div className="flex items-center gap-0.5 rounded-[10px] bg-white p-0.5 ring-1 ring-[#ece9e2]">
          <Link
            href={link(
              view === "dia"
                ? { dia: addDays(base, -step) }
                : { semana: addDays(monday, -7) },
            )}
            className={navBtn}
          >
            <span aria-hidden>‹</span>
            <span className="sr-only">Anterior</span>
          </Link>
          <Link
            href={link(view === "dia" ? { dia: today } : { semana: today })}
            className={navBtn}
          >
            {view === "dia" ? "Hoje" : "Esta semana"}
          </Link>
          <Link
            href={link(
              view === "dia"
                ? { dia: addDays(base, step) }
                : { semana: addDays(monday, 7) },
            )}
            className={navBtn}
          >
            <span aria-hidden>›</span>
            <span className="sr-only">Seguinte</span>
          </Link>
        </div>
      </div>
      <nav
        aria-label="Vista das aulas"
        className="flex flex-wrap items-center gap-2"
      >
        <span className="flex rounded-[18px] bg-[#f1efe9] p-0.5">
          <Link
            href={`/aulas?semana=${monday}`}
            className={seg(view === "semana")}
            aria-current={view === "semana" ? "page" : undefined}
          >
            Semana
          </Link>
          <Link
            href={`/aulas?vista=dia&dia=${day}&por=${by}`}
            className={seg(view === "dia")}
            aria-current={view === "dia" ? "page" : undefined}
          >
            Dia
          </Link>
          <Link
            href={`/aulas?vista=lista&semana=${monday}`}
            className={seg(view === "lista")}
            aria-current={view === "lista" ? "page" : undefined}
          >
            Lista
          </Link>
        </span>
        {view === "dia" && (
          <span className="ml-auto flex items-center gap-1 text-[13px] font-semibold text-[#4a5b6b]">
            Colunas:
            <span className="flex rounded-[18px] bg-[#f1efe9] p-0.5">
              <Link
                href={`/aulas?vista=dia&dia=${day}&por=instrutor`}
                className={seg(by === "instrutor")}
              >
                Instrutores
              </Link>
              <Link
                href={`/aulas?vista=dia&dia=${day}&por=sala`}
                className={seg(by === "sala")}
              >
                Salas
              </Link>
            </span>
          </span>
        )}
      </nav>

      {problems.length > 0 && (
        <div
          role="alert"
          className="rounded-xl bg-[#fff4dd] p-3 text-sm text-[#6b4b12]"
        >
          <p className="font-semibold">Algumas aulas não foram criadas:</p>
          <ul className="list-disc pl-5">
            {problems.slice(0, 5).map((p) => (
              <li key={`${p.templateId}-${p.day}`}>
                {formatDateKey(p.day)}: {p.problem}
              </li>
            ))}
          </ul>
        </div>
      )}

      {view !== "lista" && (sessions.length > 0 || canManage) ? (
        <>
          {canManage && (
            <p className="text-sm text-[#5b6b7a]">
              {sessions.length === 0 ? "Não há aulas nesta semana. " : ""}
              Carregue numa hora livre para criar uma turma ou uma aula só nesse
              dia.
            </p>
          )}
          {gridColumns.length ? (
            <PilatesAgendaGrid
              columns={gridColumns}
              hours={hours}
              mode={mode}
              todayKey={today}
              nowMin={localMinutes(new Date())}
              day={day}
              canCreate={canManage}
            />
          ) : (
            <p className="text-muted">Não há aulas neste dia.</p>
          )}
        </>
      ) : sessions.length === 0 ? (
        <p className="text-muted">
          Não há aulas nesta semana.
          {perms.has("pilates.manage") && (
            <>
              {" "}
              Cria uma turma em{" "}
              <Link href="/aulas/turmas" className="font-semibold underline">
                Turmas e lugares fixos
              </Link>
              .
            </>
          )}
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          {days
            .filter((d) => byDay.get(d)!.length)
            .map((d) => (
              <section
                key={d}
                aria-label={formatLongDate(d)}
                className="flex flex-col gap-2"
              >
                <h3
                  className={`font-semibold first-letter:uppercase ${d === today ? "text-[#083050]" : ""}`}
                >
                  {formatLongDate(d)}
                  {d === today && " · hoje"}
                </h3>
                <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {byDay.get(d)!.map((s) => {
                    const full = s.booked >= s.capacity;
                    return (
                      <li key={s.id}>
                        <Link
                          href={`/aulas/aula/${s.id}`}
                          className={`flex flex-col gap-1 rounded-xl border p-3 ${s.cancelled ? "border-[#ece9e2] bg-[#f6f5f1] text-[#6b7a89]" : "border-[#d5dbe2] bg-white hover:border-[#083050]"}`}
                        >
                          <span className="flex items-baseline justify-between gap-2">
                            <span className="font-semibold">
                              {formatTime(new Date(s.startsAt))} · {s.name}
                            </span>
                            {s.cancelled ? (
                              <span className="text-xs font-semibold">
                                Cancelada
                              </span>
                            ) : (
                              <span
                                className={`rounded-full px-2 py-0.5 text-xs font-semibold ${full ? "bg-[#fdecec] text-[#8a1c1c]" : "bg-[#e8f4ee] text-[#1f5139]"}`}
                              >
                                {s.booked}/{s.capacity}
                                {full ? " cheia" : ""}
                              </span>
                            )}
                          </span>
                          <span className="text-muted text-sm">
                            {s.room} · {s.instructor}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
        </div>
      )}
    </div>
  );
}
