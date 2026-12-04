import type { Metadata } from "next";
import { WaitlistDeadlinesForm } from "@/components/agenda/WaitlistDeadlinesForm";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { loadDeadlines } from "@/lib/agenda/waitlist-data";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Lista de espera" };
export const instant = false;

export default async function WaitlistSettingsPage() {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  if (!(await getMyPermissions()).has("catalog.manage"))
    return <p>Não tens permissão para mudar a lista de espera.</p>;
  const d = await loadDeadlines(await createClient());
  return (
    <section aria-labelledby="wl-title" className="flex flex-col gap-4">
      <h2 id="wl-title" className="text-xl font-semibold">
        Lista de espera das consultas
      </h2>
      <p className="text-sm text-[#4a5b6b]">
        Quantos dias cada pessoa pode esperar, conforme a urgência. Passado o
        prazo, a pessoa sobe para o topo da lista e o número no botão “Lista de
        espera” da agenda fica vermelho.
      </p>
      <WaitlistDeadlinesForm
        initial={{
          very_urgent: String(d.very_urgent ?? ""),
          urgent: String(d.urgent ?? ""),
          normal: String(d.normal ?? ""),
          low: d.low == null ? "" : String(d.low),
        }}
      />
    </section>
  );
}
