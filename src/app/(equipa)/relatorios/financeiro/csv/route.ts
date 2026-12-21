import { NextResponse, type NextRequest } from "next/server";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { dateKeyOf } from "@/lib/time/lisbon";
import { fetchSpan, financeCsv, financeRange } from "@/lib/reports/finance";
import { loadFinance } from "@/lib/reports/finance-data";

/** Contas mês a mês (abre no Excel). Só quem tem `finance.manage`. */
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
  const span = fetchSpan(range);
  const data = await loadFinance(span.from, span.to);
  return new NextResponse(`\ufeff${financeCsv(data, range)}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="rclinic-financeiro-${range.from}-${range.to}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
