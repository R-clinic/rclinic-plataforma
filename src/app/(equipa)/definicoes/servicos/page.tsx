import type { Metadata } from "next";
import Link from "next/link";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { formatEuros } from "@/lib/money";
import { listServices } from "@/lib/settings/queries";
import { DisciplinesManager } from "@/components/settings/DisciplinesManager";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Serviços" };
export const instant = false;

export default async function ServicesPage() {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const perms = await getMyPermissions();
  if (!perms.has("catalog.manage"))
    return <p>Não tens permissão para gerir os serviços.</p>;
  const services = await listServices();
  const supabase = await createClient();
  const { data: disciplines } = await supabase
    .from("disciplines")
    .select(
      "id, name, short_label, description, site_slug, site_for_whom, site_approach, is_active, clinical_restricted",
    )
    .order("sort");
  const groups = [...new Set(services.map((s) => s.discipline))];

  return (
    <div className="flex flex-col gap-10">
      <section aria-labelledby="svc-title" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="svc-title" className="text-xl font-semibold">
            Serviços
          </h2>
          <Link
            href="/definicoes/servicos/novo"
            className="flex h-11 items-center rounded-xl bg-[#083050] px-4 font-semibold text-white"
          >
            Novo serviço
          </Link>
        </div>
        {services.length === 0 ? (
          <p className="text-muted">
            Ainda não há serviços. Cria o primeiro (ex.: “Sessão de
            fisioterapia”, 45 min).
          </p>
        ) : null}
        {groups.map((g) => (
          <div key={g} className="flex flex-col gap-2">
            <h3 className="text-muted text-sm font-semibold uppercase">{g}</h3>
            <ul
              aria-label={g}
              className="shadow-card divide-y divide-[#ece9e2] overflow-hidden rounded-2xl bg-white"
            >
              {services
                .filter((s) => s.discipline === g)
                .map((s) => (
                  <li key={s.id}>
                    <Link
                      href={`/definicoes/servicos/${s.id}`}
                      className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 px-4 py-3 hover:bg-[#f6f5f1]"
                      style={{ opacity: s.isActive ? 1 : 0.6 }}
                    >
                      <span className="flex-[1_1_220px] font-semibold">
                        {s.name}
                        {s.isActive ? "" : " (inativo)"}
                      </span>
                      <span className="text-sm">{s.durationMin} min</span>
                      <span className="text-sm">
                        {formatEuros(s.priceCents)}
                      </span>
                      <span className="text-muted text-sm">
                        {s.staff === 0 && s.isActive ? (
                          <span className="font-semibold text-[#8a4b00]">
                            Ninguém o faz: não se pode marcar
                          </span>
                        ) : (
                          <>
                            {s.staff}{" "}
                            {s.staff === 1 ? "profissional" : "profissionais"}
                          </>
                        )}
                        {" · "}
                        {s.rooms
                          ? `${s.rooms} ${s.rooms === 1 ? "sala" : "salas"}`
                          : "sem sala"}
                      </span>
                    </Link>
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </section>
      <DisciplinesManager
        rows={(disciplines ?? []).map((d) => ({
          id: d.id,
          name: d.name,
          shortLabel: d.short_label,
          description: d.description ?? "",
          slug: d.site_slug,
          forWhom: d.site_for_whom ?? "",
          approach: d.site_approach ?? "",
          isActive: d.is_active,
          restricted: d.clinical_restricted,
        }))}
      />
    </div>
  );
}
