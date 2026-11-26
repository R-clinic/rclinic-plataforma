import type { Metadata } from "next";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { loadMonthlyReport } from "@/lib/hr/report-data";
import { LEAVE_LABELS, type LeaveKind } from "@/lib/hr/leave";
import { formatMinutes } from "@/lib/hr/time";
import { addMonths, dateKeyOf } from "@/lib/time/lisbon";

export const metadata: Metadata = { title: "RH — resumo do mês" };
export const instant = false;

export default async function RhReportPage({
  searchParams,
}: PageProps<"/rh/resumo">) {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  if (!(await getMyPermissions()).has("hr.manage")) return null;
  const sp = await searchParams;
  // Por omissão, o mês anterior (é o que se envia ao contabilista).
  const prev = addMonths(`${dateKeyOf(new Date()).slice(0, 7)}-01`, -1).slice(
    0,
    7,
  );
  const month =
    typeof sp.mes === "string" && /^\d{4}-\d{2}$/.test(sp.mes) ? sp.mes : prev;
  const rows = await loadMonthlyReport(month);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <form action="/rh/resumo" className="flex items-end gap-2 text-sm">
          <label className="flex flex-col gap-1">
            Mês
            <input
              type="month"
              name="mes"
              defaultValue={month}
              className="h-11 rounded-xl border border-[#c3ccd5] px-3"
            />
          </label>
          <button
            type="submit"
            className="h-11 rounded-xl border border-[#083050] px-4 font-semibold text-[#083050]"
          >
            Ver
          </button>
        </form>
        <a
          href={`/rh/resumo/csv?mes=${month}`}
          className="flex h-11 items-center rounded-xl bg-[#083050] px-4 font-semibold text-white"
        >
          Exportar para Excel (contabilista)
        </a>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-[#e3e7ec] bg-white">
        <table className="w-full min-w-[44rem] text-sm">
          <thead>
            <tr className="text-muted text-left">
              <th className="p-3 font-normal">Pessoa</th>
              <th className="p-3 font-normal">Horas feitas</th>
              <th className="p-3 font-normal">Previstas</th>
              <th className="p-3 font-normal">Diferença</th>
              <th className="p-3 font-normal">Dias sem saída</th>
              <th className="p-3 font-normal">Ausências (dias úteis)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e3e7ec]">
            {rows.map((r) => (
              <tr key={r.staffId}>
                <th scope="row" className="p-3 text-left font-semibold">
                  {r.name}
                </th>
                <td className="p-3">{formatMinutes(r.workedMin)}</td>
                <td className="p-3">{formatMinutes(r.expectedMin)}</td>
                <td
                  className="p-3 font-semibold"
                  style={{ color: r.diffMin < 0 ? "#8a1c1c" : "#1f5139" }}
                >
                  {formatMinutes(r.diffMin)}
                </td>
                <td className="p-3">{r.daysMissingOut || "—"}</td>
                <td className="p-3">
                  {Object.entries(r.leaveDays)
                    .map(([k, n]) => `${LEAVE_LABELS[k as LeaveKind]}: ${n}`)
                    .join(" · ") || "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-muted text-xs">
        Previstas = horário de trabalho do mês, sem dias de clínica fechada nem
        ausências aprovadas. Dias sem saída: corrigir em RH → Ponto antes de
        enviar.
      </p>
    </div>
  );
}
