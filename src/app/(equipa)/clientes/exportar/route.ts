import { NextResponse, type NextRequest } from "next/server";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { listClients } from "@/lib/clients/queries";
import { clientsCsv, parseClientFilters } from "@/lib/clients/list";
import { formatDate } from "@/lib/time/format";
import { dateKeyOf } from "@/lib/time/lisbon";

const MAX_ROWS = 5000;

/**
 * Exportar a lista de clientes (com os filtros escolhidos) para o Excel.
 * Só quem tem `clients.export`; os contactos só vão com `clients.contacts`.
 * Cada exportação fica registada (quem e quando).
 */
export async function GET(req: NextRequest) {
  const session = await getStaffSession();
  if (session.state !== "ok")
    return new NextResponse("Sem sessão", { status: 401 });
  const perms = await getMyPermissions();
  if (!perms.has("clients.export") || !perms.has("clients.view"))
    return new NextResponse("Sem acesso", { status: 403 });

  const filters = parseClientFilters(
    Object.fromEntries(req.nextUrl.searchParams),
  );
  const supabase = await createClient();
  const { error } = await supabase.rpc("log_clients_export");
  if (error) return new NextResponse("Sem acesso", { status: 403 });

  const { rows } = await listClients(filters, { limit: MAX_ROWS, offset: 0 });
  const today = dateKeyOf(new Date());
  const csv = clientsCsv(
    rows.map((r) => ({
      name: r.name,
      nif: r.nif,
      legacyRef: r.legacyRef,
      birthDate: r.birthDate,
      phone: r.phone,
      email: r.email,
      status: r.status,
      lastVisit: r.lastVisit ? formatDate(r.lastVisit) : null,
      nextVisit: r.nextVisit ? formatDate(r.nextVisit) : null,
    })),
    perms.has("clients.contacts"),
    today,
  );
  return new NextResponse(`﻿${csv}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="rclinic-clientes-${today}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
