import type { Metadata } from "next";
import Link from "next/link";
import { ClockKiosk } from "@/components/hr/ClockKiosk";
import { LeaveRequestForm, MyLeaveList, PinForm } from "@/components/hr/MyHr";
import { fmtDay } from "@/lib/hr/format";
import { yearMonths } from "@/lib/hr/year";
import { YearCalendar } from "@/components/hr/YearCalendar";
import { getStaffSession } from "@/lib/auth/staff";
import { createClient } from "@/lib/supabase/server";
import { clockEvents, leaveAllowance, leaveRequests } from "@/lib/hr/queries";
import {
  CLOCK_LABELS,
  dayTotals,
  formatMinutes,
  type ClockKind,
} from "@/lib/hr/time";
import { addMonths, dateKeyOf, fromLocal } from "@/lib/time/lisbon";

export const metadata: Metadata = { title: "O meu ponto" };
export const instant = false;

const timeFmt = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "Europe/Lisbon",
  hour: "2-digit",
  minute: "2-digit",
});

export default async function MyClockPage() {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const me = session.staff;
  const now = new Date();
  const today = dateKeyOf(now);
  const monthStart = `${today.slice(0, 7)}-01`;
  const year = today.slice(0, 4);

  const supabase = await createClient();
  const [{ data: list }, { data: settings }, events, leaves, allowance] =
    await Promise.all([
      supabase.rpc("clock_staff_list"),
      supabase.from("hr_settings").select("require_location").single(),
      clockEvents(
        fromLocal(monthStart).toISOString(),
        fromLocal(addMonths(monthStart, 1)).toISOString(),
        me.id,
      ),
      leaveRequests({ staffId: me.id }),
      leaveAllowance(me.id),
    ]);
  const mine = (list ?? []).find((p) => p.id === me.id);
  const totals = dayTotals(
    events.map((e) => ({ kind: e.kind, at: e.at, voided: e.voided })),
    now,
  );
  const usedVacation = leaves
    .filter(
      (l) =>
        l.kind === "vacation" &&
        l.status === "approved" &&
        l.from.startsWith(year),
    )
    .reduce((a, l) => a + l.workingDays, 0);

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">O meu ponto e férias</h1>
        <Link href="/ponto" className="text-sm font-semibold underline">
          Ecrã de picar da clínica
        </Link>
      </div>

      <section aria-labelledby="pick-title" className="flex flex-col gap-3">
        <h2 id="pick-title" className="text-lg font-semibold">
          Picar agora
        </h2>
        {mine ? (
          <ClockKiosk
            mode="self"
            requireLocation={settings?.require_location ?? false}
            people={[
              {
                id: mine.id,
                name: mine.name,
                color: mine.color,
                hasPin: mine.has_pin,
                lastKind: (mine.last_kind as ClockKind | null) ?? null,
                lastAt: mine.last_at,
              },
            ]}
          />
        ) : null}
      </section>

      <section
        aria-labelledby="month-title"
        className="shadow-card flex flex-col gap-3 rounded-2xl bg-white p-5"
      >
        <h2 id="month-title" className="text-lg font-semibold">
          Este mês
        </h2>
        {totals.length === 0 ? (
          <p className="text-muted text-sm">Ainda sem registos este mês.</p>
        ) : (
          <ul
            aria-label="Os meus dias"
            className="flex flex-col divide-y divide-[#ece9e2] text-sm"
          >
            {totals
              .slice()
              .reverse()
              .map((t) => (
                <li
                  key={t.day}
                  className="flex flex-wrap items-center justify-between gap-2 py-2"
                >
                  <span className="font-semibold">{fmtDay(t.day)}</span>
                  <span className="text-muted">
                    {events
                      .filter(
                        (e) => !e.voided && dateKeyOf(new Date(e.at)) === t.day,
                      )
                      .map(
                        (e) =>
                          `${CLOCK_LABELS[e.kind]} ${timeFmt.format(new Date(e.at))}`,
                      )
                      .join(" · ")}
                  </span>
                  <span>
                    {formatMinutes(t.workedMin)}
                    {t.open && t.day !== today ? " · falta a saída" : ""}
                  </span>
                </li>
              ))}
          </ul>
        )}
      </section>

      <section
        aria-labelledby="leave-title"
        className="shadow-card flex flex-col gap-3 rounded-2xl bg-white p-5"
      >
        <h2 id="leave-title" className="text-lg font-semibold">
          Férias e ausências
        </h2>
        <p className="text-sm" data-testid="vacation-balance">
          Férias em {year}: {usedVacation} de {allowance} dias úteis gozados ou
          marcados ·{" "}
          <strong>faltam {Math.max(allowance - usedVacation, 0)}</strong>
        </p>
        <LeaveRequestForm today={today} />
        <MyLeaveList items={leaves} />
        <details
          open={leaves.some(
            (l) =>
              (l.status === "approved" || l.status === "pending") &&
              l.to >= `${year}-01-01` &&
              l.from <= `${year}-12-31`,
          )}
          className="mt-2"
        >
          <summary className="cursor-pointer text-sm font-bold text-[#083050]">
            Calendário de {year}
          </summary>
          <div className="mt-3">
            <YearCalendar
              months={yearMonths(Number(year), leaves)}
              today={today}
            />
          </div>
        </details>
      </section>

      <section
        aria-labelledby="pin-title"
        className="shadow-card flex flex-col gap-3 rounded-2xl bg-white p-5"
      >
        <h2 id="pin-title" className="text-lg font-semibold">
          O meu PIN
        </h2>
        <PinForm hasPin={mine?.has_pin ?? false} />
      </section>
    </main>
  );
}
