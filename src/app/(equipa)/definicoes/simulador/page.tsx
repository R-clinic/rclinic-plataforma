import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { BookingWizard } from "@/components/portal/BookingWizard";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { formatEuros } from "@/lib/money";
import { bookingDays } from "@/lib/portal/rules";
import { dateKeyOf } from "@/lib/time/lisbon";

export const metadata: Metadata = { title: "Simulador da área de cliente" };
export const instant = false;

const AUDIENCE: Record<string, string> = {
  everyone: "Todos os clientes",
  existing_clients: "Só quem já veio à clínica",
};

/** Ver o portal como um cliente o vê: serviços, profissionais e horas livres verdadeiras. */
export default async function SimulatorPage() {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  if (!(await getMyPermissions()).has("catalog.manage"))
    return <p>Não tens permissão para usar o simulador.</p>;

  const supabase = await createClient();
  const [{ data: rules }, { data: rows }] = await Promise.all([
    supabase.from("portal_settings").select("*").maybeSingle(),
    supabase.rpc("portal_preview_services"),
  ]);
  const services = (rows ?? []).map((s) => ({
    id: s.id,
    name: s.name,
    discipline: s.discipline,
    durationMin: s.duration_min,
    priceCents: s.price_cents,
    requiresConfirmation: s.requires_confirmation,
    audience: s.audience,
    staff: Array.isArray(s.staff)
      ? (s.staff as { id: string; name: string }[])
      : [],
  }));
  const maxDays = rules?.max_days_ahead ?? 60;

  return (
    <div className="flex flex-col gap-6">
      <section
        aria-labelledby="sim-title"
        className="flex flex-col gap-2 rounded-2xl border border-[#e3e7ec] bg-white p-5"
      >
        <h2 id="sim-title" className="text-xl font-semibold">
          Simulador da área de cliente
        </h2>
        <p className="text-sm text-[#33475a]">
          Aqui vês o portal como um cliente o vê: os mesmos serviços,
          profissionais e horas livres. Podes ir até ao fim, mas{" "}
          <strong>nada fica marcado</strong>.
        </p>
        <p
          data-testid="portal-state"
          className={`rounded-xl p-3 text-sm ${rules?.is_open ? "bg-[#e8f4ee] text-[#1f5139]" : "bg-[#fff4dd] text-[#5c3a00]"}`}
        >
          {rules?.is_open
            ? "O portal está aberto: os clientes já podem marcar."
            : "O portal está fechado: os clientes ainda não veem isto."}{" "}
          <Link href="/definicoes/portal" className="font-semibold underline">
            Regras do portal
          </Link>
        </p>
        {rules ? (
          <ul className="text-muted list-disc pl-5 text-sm">
            <li>
              Marcam com pelo menos {Math.round(rules.min_lead_minutes / 60)} h
              e até {rules.max_days_ahead} dias de antecedência.
            </li>
            <li>
              Cancelam ou mudam online até {rules.cancel_cutoff_hours} h antes.
            </li>
            <li>
              No máximo {rules.max_future_bookings} marcações futuras por
              cliente.
            </li>
          </ul>
        ) : null}
      </section>

      <section aria-labelledby="sim-svc" className="flex flex-col gap-2">
        <h2 id="sim-svc" className="text-lg font-semibold">
          Serviços que aparecem online
        </h2>
        {services.length ? (
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {services.map((s) => (
              <li
                key={s.id}
                className="rounded-xl border border-[#e3e7ec] bg-white px-4 py-3 text-sm"
              >
                <span className="block font-semibold">
                  {s.name} · {formatEuros(s.priceCents)}
                </span>
                <span className="text-muted block">
                  {AUDIENCE[s.audience] ?? s.audience} ·{" "}
                  {s.staff.length
                    ? s.staff.map((p) => p.name).join(", ")
                    : "nenhum profissional aceita marcações online"}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted text-sm">
            Nenhum serviço está para marcação online. Muda isso em Definições →
            Serviços.
          </p>
        )}
      </section>

      <section
        aria-labelledby="sim-try"
        className="flex flex-col gap-3 rounded-2xl border-2 border-dashed border-[#c3ccd5] bg-[#f6f7f9] p-4"
      >
        <h2 id="sim-try" className="text-lg font-semibold">
          Experimentar como cliente
        </h2>
        <div className="mx-auto w-full max-w-md rounded-2xl bg-white p-4 shadow-sm">
          <BookingWizard
            key={randomUUID()}
            services={services}
            days={bookingDays(dateKeyOf(new Date()), maxDays)}
            simulate
          />
        </div>
      </section>
    </div>
  );
}
