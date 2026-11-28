import { NextResponse, type NextRequest } from "next/server";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { dateKeyOf } from "@/lib/time/lisbon";
import { loadReport } from "@/lib/reports/data";
import { reportRange } from "@/lib/reports/range";
import { reportCsv, summarize } from "@/lib/reports/summary";

/** Exportar o relatório (abre no Excel). Só quem vê os relatórios. */
export async function GET(req: NextRequest) {
  const session = await getStaffSession();
  if (session.state !== "ok")
    return new NextResponse("Sem sessão", { status: 401 });
  if (!(await getMyPermissions()).has("reports.view"))
    return new NextResponse("Sem acesso", { status: 403 });
  const q = req.nextUrl.searchParams;
  const range = reportRange(
    {
      periodo: q.get("periodo") ?? undefined,
      data: q.get("data") ?? undefined,
      de: q.get("de") ?? undefined,
      ate: q.get("ate") ?? undefined,
    },
    dateKeyOf(new Date()),
  );
  const summary = summarize(await loadReport(range.from, range.to));
  return new NextResponse(`﻿${reportCsv(range.label, summary)}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="rclinic-relatorio-${range.from}-${range.to}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
