import { NextResponse, type NextRequest } from "next/server";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { dateKeyOf } from "@/lib/time/lisbon";
import { reportRange } from "@/lib/reports/range";
import { occupancyCsv, type OccupancyReport } from "@/lib/reports/occupancy";

/** Exportar a ocupação por profissional (abre no Excel). Só quem vê os relatórios. */
export async function GET(req: NextRequest) {
  const session = await getStaffSession();
  if (session.state !== "ok")
    return new NextResponse("Sem sessão", { status: 401 });
  if (!(await getMyPermissions()).has("reports.view"))
    return new NextResponse("Sem acesso", { status: 403 });
  const q = req.nextUrl.searchParams;
  const periodo = ["semana", "mes", "ano"].includes(q.get("periodo") ?? "")
    ? q.get("periodo")!
    : "mes";
  const today = dateKeyOf(new Date());
  const range = reportRange(
    { periodo, data: q.get("data") ?? undefined },
    today,
  );
  const upTo = range.from <= today && today < range.to ? today : range.to;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("report_occupancy", {
    p_from: range.from,
    p_to: upTo,
  });
  if (error) throw error;
  const r = data as unknown as OccupancyReport;
  return new NextResponse(`\ufeff${occupancyCsv(r.staff)}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="rclinic-ocupacao-${range.from}-${upTo}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
