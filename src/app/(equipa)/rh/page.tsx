import type { Metadata } from "next";
import {
  AddClockForm,
  ResetPinButton,
  VoidButton,
} from "@/components/hr/ClockAdmin";
import { fmtDay } from "@/lib/hr/format";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { clockEvents } from "@/lib/hr/queries";
import { CLOCK_LABELS, dayTotals, formatMinutes } from "@/lib/hr/time";
import { addMonths, dateKeyOf, fromLocal } from "@/lib/time/lisbon";

export const metadata: Metadata = { title: "RH — ponto" };
export const instant = false;

const timeFmt = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "Europe/Lisbon",
  hour: "2-digit",
  minute: "2-digit",
});

export default async function RhClockPage({ searchParams }: PageProps<"/rh">) {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  if (!(await getMyPermissions()).has("hr.manage")) return null;

  const sp = await searchParams;
  const today = dateKeyOf(new Date());
  const month =
    typeof sp.mes === "string" && /^\d{4}-\d{2}$/.test(sp.mes)
      ? sp.mes
      : today.slice(0, 7);
  const monthStart = `${month}-01`;
  const supabase = await createClient();
  const [{ data: list }, events] = await Promise.all([
    supabase.rpc("clock_staff_list"),
    clockEvents(
      fromLocal(monthStart).toISOString(),
      fromLocal(addMonths(monthStart, 1)).toISOString(),
    ),
  ]);
  const staff = list ?? [];
  const person = typeof sp.pessoa === "string" ? sp.pessoa : "";
  const shown = staff.filter((s) => !person || s.id === person);

  return (
    <div className="flex flex-col gap-5">
      <form className="flex flex-wrap items-end gap-3 text-sm" action="/rh">
        <label className="flex flex-col gap-1">
          Mês
          <input
            type="month"
            name="mes"
            defaultValue={month}
            className="h-11 rounded-xl border border-[#c3ccd5] px-3"
          />
        </label>
        <label className="flex flex-col gap-1">
          Pessoa
          <select
            name="pessoa"
            defaultValue={person}
            className="h-11 rounded-xl border-0 bg-[#f6f5f1] px-3 shadow-[inset_0_0_0_1px_#e6e2d9]"
          >
            <option value="">Todos</option>
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          className="h-11 rounded-xl border border-[#083050] px-4 font-semibold text-[#083050]"
        >
          Ver
        </button>
      </form>

      {shown.map((s) => {
        const mine = events.filter((e) => e.staffId === s.id);
        const totals = dayTotals(
          mine.map((e) => ({ kind: e.kind, at: e.at, voided: e.voided })),
          new Date(),
        );
        const sum = totals.reduce((a, t) => a + t.workedMin, 0);
        return (
          <section
            key={s.id}
            aria-label={`Ponto de ${s.name}`}
            className="shadow-card flex flex-col gap-2 rounded-2xl bg-white p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-semibold">
                <span
                  aria-hidden="true"
                  className="size-3 rounded-full"
                  style={{ background: s.color }}
                />
                {s.name}
              </h2>
              <span className="text-sm">
                Total: <strong>{formatMinutes(sum)}</strong> ·{" "}
                {s.has_pin ? (
                  <ResetPinButton staffId={s.id} name={s.name} />
                ) : (
                  <span className="text-muted">sem PIN</span>
                )}
              </span>
            </div>
            {totals.length === 0 ? (
              <p className="text-muted text-sm">Sem registos neste mês.</p>
            ) : (
              <ul className="flex flex-col divide-y divide-[#ece9e2] text-sm">
                {totals.map((t) => (
                  <li
                    key={t.day}
                    className="flex flex-wrap items-start justify-between gap-2 py-2"
                  >
                    <span className="w-28 font-semibold">{fmtDay(t.day)}</span>
                    <span className="flex flex-1 flex-wrap gap-x-4 gap-y-1">
                      {mine
                        .filter((e) => dateKeyOf(new Date(e.at)) === t.day)
                        .map((e) => {
                          const label = `${CLOCK_LABELS[e.kind]} ${timeFmt.format(new Date(e.at))}`;
                          return (
                            <span
                              key={e.id}
                              className={
                                e.voided ? "text-muted line-through" : ""
                              }
                            >
                              {label}
                              {e.source === "manual" ? " (corrigido)" : ""}
                              {e.networkOk === false || e.locationOk === false
                                ? " ⚠ fora da clínica"
                                : ""}
                              {e.voided ? ` — anulado: ${e.voidReason}` : null}{" "}
                              {!e.voided ? (
                                <VoidButton id={e.id} label={label} />
                              ) : null}
                            </span>
                          );
                        })}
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
        );
      })}

      <AddClockForm
        staff={staff.map((s) => ({ id: s.id, name: s.name }))}
        defaultDay={today}
      />
    </div>
  );
}
