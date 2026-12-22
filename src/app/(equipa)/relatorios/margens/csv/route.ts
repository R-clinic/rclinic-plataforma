import { NextResponse, type NextRequest } from "next/server";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { dateKeyOf } from "@/lib/time/lisbon";
import { financeRange } from "@/lib/reports/finance";
import {
  computeCommissions,
  computeMargins,
  marginsCsv,
} from "@/lib/reports/margins";
import { loadMargins } from "@/lib/reports/margins-data";

/** Margens por especialidade e por profissional, e comissões (abre no Excel). Só `finance.manage`. */
export async function GET(req: NextRequest) {
  const session = await getStaffSession();
  if (session.state !== "ok")
    return new NextResponse("Sem sessão", { status: 401 });
  if (!(await getMyPermissions()).has("finance.manage"))
    return new NextResponse("Sem acesso", { status: 403 });
  const q = req.nextUrl.searchParams;
  const range = financeRange(
    {
      periodo: q.get("periodo") ?? undefined,
      data: q.get("data") ?? undefined,
    },
    dateKeyOf(new Date()),
  );
  const data = await loadMargins(range.from, range.to);
  const m = computeMargins(data, range.months);
  return new NextResponse(
    `\ufeff${marginsCsv(m, range.label, computeCommissions(data, range.months))}`,
    {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="rclinic-margens-${range.from}-${range.to}.csv"`,
        "Cache-Control": "private, no-store",
      },
    },
  );
}
