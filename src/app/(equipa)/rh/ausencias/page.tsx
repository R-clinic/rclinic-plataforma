import type { Metadata } from "next";
import {
  LeaveList,
  PendingRequests,
  RegisterLeaveForm,
} from "@/components/hr/LeaveAdmin";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { leaveRequests } from "@/lib/hr/queries";
import {
  LEAVE_COLORS,
  LEAVE_LABELS,
  LEAVE_SHORT,
  type LeaveKind,
} from "@/lib/hr/leave";
import { vacationTotals, yearMonths } from "@/lib/hr/year";
import { YearCalendar } from "@/components/hr/YearCalendar";
import { addDays, addMonths, dateKeyOf, isoWeekday } from "@/lib/time/lisbon";

export const metadata: Metadata = { title: "RH — férias e ausências" };
export const instant = false;

const SHORT = LEAVE_SHORT;
const COLORS = LEAVE_COLORS;

export default async function RhLeavePage({
  searchParams,
}: PageProps<"/rh/ausencias">) {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const perms = await getMyPermissions();
  if (!perms.has("hr.manage")) return null;

  const sp = await searchParams;
  const today = dateKeyOf(new Date());
  const month =
    typeof sp.mes === "string" && /^\d{4}-\d{2}$/.test(sp.mes)
      ? sp.mes
      : today.slice(0, 7);
  const year =
    typeof sp.ano === "string" && /^\d{4}$/.test(sp.ano)
      ? Number(sp.ano)
      : Number(today.slice(0, 4));
  const person = typeof sp.pessoa === "string" ? sp.pessoa : "";
  const first = `${month}-01`;
  const last = addDays(addMonths(first, 1), -1);
  const days: string[] = [];
  for (let d = first; d <= last; d = addDays(d, 1)) days.push(d);

  const supabase = await createClient();
  const [{ data: staffRows }, pending, monthLeaves, yearLeaves] =
    await Promise.all([
      supabase
        .from("staff_members")
        .select("id, display_name")
        .eq("is_active", true)
        .order("display_name"),
      leaveRequests({ statuses: ["pending"] }),
      leaveRequests({
        fromDay: first,
        toDay: last,
        statuses: ["approved", "pending"],
      }),
      leaveRequests({
        fromDay: `${year}-01-01`,
        toDay: `${year}-12-31`,
        statuses: ["approved", "pending"],
      }),
    ]);
  const shownYear = person
    ? yearLeaves.filter((l) => l.staffId === person)
    : yearLeaves;
  const totals = vacationTotals(year, yearLeaves);
  const staff = (staffRows ?? []).map((s) => ({
    id: s.id,
    name: s.display_name,
  }));
  const approved = monthLeaves.filter((l) => l.status === "approved");

  const canSeeDocs = perms.has("hr.sensitive");
  const docs: Record<string, { id: string; filename: string }[]> = {};
  if (canSeeDocs) {
    await Promise.all(
      approved
        .filter((l) => l.kind !== "vacation")
        .map(async (l) => {
          const { data } = await supabase.rpc("leave_documents_list", {
            p_leave: l.id,
          });
          docs[l.id] = (data ?? []).map((d) => ({
            id: d.id,
            filename: d.filename,
          }));
        }),
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="pend-title" className="flex flex-col gap-3">
        <h2 id="pend-title" className="text-lg font-semibold">
          Pedidos à espera
        </h2>
        <PendingRequests items={pending} />
      </section>

      <RegisterLeaveForm staff={staff} today={today} />

      <section aria-labelledby="year-title" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="year-title" className="text-lg font-semibold">
            Calendário de {year}
          </h2>
          <form
            action="/rh/ausencias"
            className="flex flex-wrap items-center gap-2 text-sm"
          >
            <input type="hidden" name="mes" value={month} />
            <select
              name="pessoa"
              defaultValue={person}
              aria-label="Pessoa"
              className="h-10 rounded-[10px] bg-[#f6f5f1] px-2 shadow-[inset_0_0_0_1px_#e6e2d9]"
            >
              <option value="">Toda a equipa</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              name="ano"
              min={2020}
              max={2100}
              defaultValue={year}
              aria-label="Ano"
              className="h-10 w-24 rounded-[10px] bg-[#f6f5f1] px-2 shadow-[inset_0_0_0_1px_#e6e2d9]"
            />
            <button
              type="submit"
              className="h-10 rounded-[10px] bg-[#f1f4f8] px-3 font-semibold text-[#083050]"
            >
              Ver
            </button>
          </form>
        </div>
        <YearCalendar months={yearMonths(year, shownYear)} today={today} />
        {totals.length ? (
          <div className="shadow-card max-w-xl overflow-x-auto rounded-2xl bg-white">
            <table className="w-full text-sm">
              <caption className="px-4 pt-3 text-left text-[11px] font-bold tracking-[0.08em] text-[#5b6b7a] uppercase">
                Férias marcadas em {year} (dias úteis)
              </caption>
              <thead>
                <tr className="text-left text-xs text-[#5b6b7a]">
                  <th className="px-4 py-2 font-semibold">Pessoa</th>
                  <th className="px-4 py-2 text-right font-semibold">
                    Aprovadas
                  </th>
                  <th className="px-4 py-2 text-right font-semibold">
                    Por aprovar
                  </th>
                </tr>
              </thead>
              <tbody>
                {totals.map((t) => (
                  <tr key={t.staffId} className="border-t border-[#f0ede6]">
                    <th
                      scope="row"
                      className="px-4 py-2 text-left font-semibold"
                    >
                      {t.name}
                    </th>
                    <td className="px-4 py-2 text-right tabular-nums">
                      {t.approved}
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums">
                      {t.pending}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>

      <section aria-labelledby="map-title" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="map-title" className="text-lg font-semibold">
            Mapa do mês
          </h2>
          <form
            action="/rh/ausencias"
            className="flex items-center gap-2 text-sm"
          >
            <input
              type="month"
              name="mes"
              defaultValue={month}
              aria-label="Mês"
              className="h-10 rounded-lg border border-[#c3ccd5] px-2"
            />
            <button
              type="submit"
              className="h-10 rounded-lg border border-[#083050] px-3 font-semibold text-[#083050]"
            >
              Ver
            </button>
          </form>
        </div>
        <div className="shadow-card overflow-x-auto rounded-2xl bg-white">
          <table className="w-full min-w-[48rem] border-collapse text-xs">
            <thead>
              <tr>
                <th className="sticky left-0 bg-white p-2 text-left">Pessoa</th>
                {days.map((d) => (
                  <th
                    key={d}
                    className="w-7 p-1 text-center font-normal"
                    style={{
                      background: isoWeekday(d) >= 6 ? "#f1f3f6" : undefined,
                    }}
                  >
                    {Number(d.slice(8))}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {staff.map((s) => (
                <tr key={s.id} className="border-t border-[#ece9e2]">
                  <th
                    scope="row"
                    className="sticky left-0 bg-white p-2 text-left font-semibold whitespace-nowrap"
                  >
                    {s.name}
                  </th>
                  {days.map((d) => {
                    const l = monthLeaves.find(
                      (x) => x.staffId === s.id && x.from <= d && x.to >= d,
                    );
                    return (
                      <td
                        key={d}
                        title={
                          l
                            ? `${LEAVE_LABELS[l.kind]}${l.status === "pending" ? " (por aprovar)" : ""}`
                            : undefined
                        }
                        className="h-7 p-0 text-center font-bold text-white"
                        style={{
                          background: l
                            ? l.status === "pending"
                              ? `repeating-linear-gradient(135deg, ${COLORS[l.kind]}55 0 4px, #ffffff 4px 8px)`
                              : COLORS[l.kind]
                            : isoWeekday(d) >= 6
                              ? "#f6f5f1"
                              : undefined,
                          color:
                            l?.status === "pending" ? "#0b1f33" : undefined,
                        }}
                      >
                        {l ? SHORT[l.kind] : ""}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-muted text-xs">
          {(Object.keys(SHORT) as LeaveKind[])
            .map((k) => `${SHORT[k]} = ${LEAVE_LABELS[k]}`)
            .join(" · ")}{" "}
          · tracejado = por aprovar
        </p>
      </section>

      <section aria-labelledby="list-title" className="flex flex-col gap-3">
        <h2 id="list-title" className="text-lg font-semibold">
          Ausências aprovadas neste mês
        </h2>
        <LeaveList items={approved} docs={docs} canSeeDocs={canSeeDocs} />
      </section>
    </div>
  );
}
