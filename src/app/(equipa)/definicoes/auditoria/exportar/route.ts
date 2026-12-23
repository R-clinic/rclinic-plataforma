import { NextResponse, type NextRequest } from "next/server";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { auditCsv, parseAuditFilters } from "@/lib/audit/labels";
import { loadAudit } from "@/lib/audit/queries";
import { formatDateTime } from "@/lib/time/format";
import { dateKeyOf } from "@/lib/time/lisbon";

const MAX_ROWS = 5000;

/** Exportar o registo de auditoria (com os filtros escolhidos) para o Excel. Só `audit.view`. */
export async function GET(req: NextRequest) {
  const session = await getStaffSession();
  if (session.state !== "ok")
    return new NextResponse("Sem sessão", { status: 401 });
  const perms = await getMyPermissions();
  if (!perms.has("audit.view"))
    return new NextResponse("Sem acesso", { status: 403 });

  const today = dateKeyOf(new Date());
  const f = parseAuditFilters(
    Object.fromEntries(req.nextUrl.searchParams),
    today,
  );
  const all = [];
  for (let offset = 0; offset < MAX_ROWS; offset += 500) {
    const { rows, total } = await loadAudit(f, { limit: 500, offset });
    all.push(...rows);
    if (offset + 500 >= total) break;
  }
  const csv = auditCsv(all, formatDateTime);
  return new NextResponse(`\uFEFF${csv}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="rclinic-auditoria-${f.from}-a-${f.to}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
