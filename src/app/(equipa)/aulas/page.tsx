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
  const ref =
    typeof sp.semana === "string" && isDateKey(sp.semana) ? sp.semana : today;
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

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">
          Semana de {formatDateKey(monday)} a{" "}
          {formatDateKey(addDays(monday, 6))}
        </h2>
        <div className="flex gap-2">
          <Link
            href={`/aulas?semana=${addDays(monday, -7)}`}
            className="flex h-10 items-center rounded-[10px] bg-[#f1f4f8] px-3 text-sm font-semibold text-[#083050]"
          >
            ← Anterior
          </Link>
          <Link
            href="/aulas"
            className="flex h-10 items-center rounded-[10px] bg-[#f1f4f8] px-3 text-sm font-semibold text-[#083050]"
          >
            Esta semana
          </Link>
          <Link
            href={`/aulas?semana=${addDays(monday, 7)}`}
            className="flex h-10 items-center rounded-[10px] bg-[#f1f4f8] px-3 text-sm font-semibold text-[#083050]"
          >
            Seguinte →
          </Link>
        </div>
      </div>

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

      {sessions.length === 0 ? (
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
