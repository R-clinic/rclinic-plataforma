import type { Metadata } from "next";
import Link from "next/link";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { listStaff, rolesAndDisciplines } from "@/lib/settings/queries";
import { TeamTable } from "@/components/settings/TeamTable";

export const metadata: Metadata = { title: "Equipa" };
export const instant = false;

export default async function TeamPage() {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const perms = await getMyPermissions();
  if (!perms.has("staff.manage"))
    return <p>Não tens permissão para gerir a equipa.</p>;

  const [staff, { roles }] = await Promise.all([
    listStaff(),
    rolesAndDisciplines(),
  ]);
  return (
    <section aria-labelledby="team-title" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="team-title" className="text-xl font-semibold">
          Equipa
        </h2>
        <Link
          href="/definicoes/equipa/nova"
          className="flex h-11 items-center rounded-xl bg-[#083050] px-4 font-semibold text-white"
        >
          Adicionar pessoa
        </Link>
      </div>
      <p className="text-muted text-sm">
        As alterações nesta lista gravam logo. Carrega no nome para ver o
        horário, os serviços e escolher acesso a acesso.
      </p>
      <TeamTable staff={staff} roles={roles} />
      <details className="rounded-2xl border border-[#e3e7ec] bg-white p-4 text-sm">
        <summary className="cursor-pointer font-semibold">
          O que dá cada nível de acesso?
        </summary>
        <dl className="mt-3 flex flex-col gap-2">
          {roles.map((r) => (
            <div key={r.id}>
              <dt className="font-semibold">{r.name}</dt>
              <dd className="text-[#33475a]">{r.description}</dd>
            </div>
          ))}
        </dl>
      </details>
    </section>
  );
}
