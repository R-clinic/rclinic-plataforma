import type { Metadata } from "next";
import { AgendaBoard } from "@/components/agenda/AgendaBoard";
import { getStaffSession } from "@/lib/auth/staff";
import { loadAgenda } from "@/lib/agenda/queries";
import {
  parseColumns,
  parseDateKey,
  parseStep,
  parseView,
} from "@/lib/agenda/range";
import { dateKeyOf } from "@/lib/time/lisbon";

export const metadata: Metadata = { title: "Agenda" };
export const instant = false;

export default async function AgendaPage({
  searchParams,
}: PageProps<"/agenda">) {
  const session = await getStaffSession();
  if (session.state !== "ok") return null; // o layout já redirecionou

  const sp = await searchParams;
  const view = parseView(sp.vista);
  const dateKey = parseDateKey(sp.data, dateKeyOf(new Date()));
  const data = await loadAgenda(view, dateKey, session.staff.id);

  return (
    <main className="flex-1 px-4 py-4 sm:px-6">
      <AgendaBoard
        data={data}
        step={parseStep(sp.intervalo)}
        columnsMode={parseColumns(sp.colunas)}
      />
    </main>
  );
}
