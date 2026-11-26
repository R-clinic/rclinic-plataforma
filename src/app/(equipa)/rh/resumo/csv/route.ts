import { NextResponse, type NextRequest } from "next/server";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { loadMonthlyReport } from "@/lib/hr/report-data";
import { reportCsv } from "@/lib/hr/report";

/** Exportar o resumo do mês (Excel/contabilista). Só quem gere o RH. */
export async function GET(req: NextRequest) {
  const session = await getStaffSession();
  if (session.state !== "ok")
    return new NextResponse("Sem sessão", { status: 401 });
  if (!(await getMyPermissions()).has("hr.manage"))
    return new NextResponse("Sem acesso", { status: 403 });
  const month = req.nextUrl.searchParams.get("mes") ?? "";
  if (!/^\d{4}-\d{2}$/.test(month))
    return new NextResponse("Mês inválido", { status: 400 });
  const rows = await loadMonthlyReport(month);
  return new NextResponse(`﻿${reportCsv(month, rows)}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="rclinic-rh-${month}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
