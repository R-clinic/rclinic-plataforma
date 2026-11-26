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
import { LEAVE_LABELS, type LeaveKind } from "@/lib/hr/leave";
import { addDays, addMonths, dateKeyOf, isoWeekday } from "@/lib/time/lisbon";

export const metadata: Metadata = { title: "RH — férias e ausências" };
export const instant = false;

const SHORT: Record<LeaveKind, string> = {
  vacation: "F",
  sick: "B",
  justified: "J",
  unjustified: "I",
  family: "A",
  training: "T",
  other: "O",
};
const COLORS: Record<LeaveKind, string> = {
  vacation: "#2f7d5b",
  sick: "#b5462f",
  justified: "#4b4fb8",
  unjustified: "#8a2a5c",
  family: "#a8551f",
  training: "#0f7b8a",
  other: "#5b6b1f",
};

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
  const first = `${month}-01`;
  const last = addDays(addMonths(first, 1), -1);
  const days: string[] = [];
  for (let d = first; d <= last; d = addDays(d, 1)) days.push(d);

  const supabase = await createClient();
  const [{ data: staffRows }, pending, monthLeaves] = await Promise.all([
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
  ]);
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
        <div className="overflow-x-auto rounded-2xl border border-[#e3e7ec] bg-white">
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
                <tr key={s.id} className="border-t border-[#e3e7ec]">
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
                              ? "#f6f7f9"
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
