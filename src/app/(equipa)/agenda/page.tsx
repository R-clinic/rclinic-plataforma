import type { Metadata } from "next";
import { AgendaBoard } from "@/components/agenda/AgendaBoard";
import { getStaffSession } from "@/lib/auth/staff";
import { loadAgenda } from "@/lib/agenda/queries";
import {
  parseColumns,
  parseDateKey,
  parseStep,
  parseView,
  parseWeekSplit,
} from "@/lib/agenda/range";
import { dateKeyOf } from "@/lib/time/lisbon";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/agenda/booking";
import { loadContacts } from "@/lib/clients/contacts";
import type { ClientHit } from "./actions";

export const metadata: Metadata = { title: "Agenda" };
export const instant = false;

export default async function AgendaPage({
  searchParams,
}: PageProps<"/agenda">) {
  const session = await getStaffSession();
  if (session.state !== "ok") return null; // o layout já redirecionou

  const sp = await searchParams;
  const supabase = await createClient();
  // «Abrir marcação» na ficha do cliente / ficha clínica: a agenda abre no dia da
  // marcação, com a janela dela aberta (o RLS decide se a pessoa a pode ver).
  let openAppointmentId: string | undefined;
  let openDay: string | undefined;
  if (typeof sp.marcacao === "string" && isUuid(sp.marcacao)) {
    const { data: a } = await supabase
      .from("appointments")
      .select("id, starts_at")
      .eq("id", sp.marcacao)
      .maybeSingle();
    if (a) {
      openAppointmentId = a.id;
      openDay = dateKeyOf(new Date(a.starts_at));
    }
  }
  const view = parseView(sp.vista);
  const dateKey = parseDateKey(sp.data, openDay ?? dateKeyOf(new Date()));
  const data = await loadAgenda(view, dateKey, session.staff.id);

  // Marcações feitas no portal que esperam pela receção (o RLS limita ao que a pessoa vê).
  const { count: pendingOnline } = await supabase
    .from("appointments")
    .select("id", { count: "exact", head: true })
    .eq("source", "portal")
    .eq("status", "pending")
    .gte("starts_at", new Date().toISOString());

  // «Nova marcação» na ficha do cliente: a agenda abre já com o cliente escolhido.
  let bookFor: ClientHit | undefined;
  if (typeof sp.cliente === "string" && isUuid(sp.cliente)) {
    const { data: c } = await supabase
      .from("clients")
      .select("id, full_name, discount_id")
      .eq("id", sp.cliente)
      .eq("is_active", true)
      .maybeSingle();
    if (c) {
      const contacts = (await loadContacts(supabase, [c.id])).get(c.id);
      bookFor = {
        id: c.id,
        name: c.full_name,
        phone: contacts?.phone ?? null,
        email: contacts?.email ?? null,
        discountId: c.discount_id,
      };
    }
  }

  return (
    <main className="flex-1 px-3 py-2 sm:px-4">
      {pendingOnline ? (
        <p
          role="status"
          data-testid="pending-online"
          className="mb-3 rounded-xl bg-[#fbf6ec] p-3 text-sm text-[#5c4415]"
        >
          {pendingOnline === 1
            ? "Há 1 marcação online por confirmar"
            : `Há ${pendingOnline} marcações online por confirmar`}{" "}
          (aparecem com contorno tracejado; abre-as e escolhe “Confirmada”).
        </p>
      ) : null}
      <AgendaBoard
        data={data}
        step={parseStep(sp.intervalo)}
        columnsMode={parseColumns(sp.colunas)}
        weekSplit={parseWeekSplit(sp.divisao)}
        pickWaitlistId={typeof sp.espera === "string" ? sp.espera : undefined}
        bookFor={bookFor}
        openAppointmentId={openAppointmentId}
        viewChosen={typeof sp.vista === "string"}
      />
    </main>
  );
}
