import type { Metadata } from "next";
import Link from "next/link";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { listStaff, rolesAndDisciplines } from "@/lib/settings/queries";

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
  const roleName = new Map(roles.map((r) => [r.id, r.name]));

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
      <ul
        aria-label="Membros da equipa"
        className="divide-y divide-[#e3e7ec] overflow-hidden rounded-2xl border border-[#e3e7ec] bg-white"
      >
        {staff.map((s) => (
          <li key={s.id}>
            <Link
              href={`/definicoes/equipa/${s.id}`}
              className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-[#f6f7f9]"
              style={{ opacity: s.isActive ? 1 : 0.6 }}
            >
              <span
                aria-hidden="true"
                className="size-3 flex-none rounded-full"
                style={{ background: s.color }}
              />
              <span className="min-w-0 flex-[1_1_200px]">
                <span className="block truncate font-semibold">
                  {s.displayName}
                </span>
                <span className="text-muted block truncate text-sm">
                  {s.email}
                </span>
              </span>
              <span className="text-sm text-[#33475a]">
                {roleName.get(s.roleId) ?? s.roleId}
                {s.disciplines.length ? ` · ${s.disciplines.join(", ")}` : ""}
              </span>
              <span className="text-muted text-sm">
                {!s.isActive
                  ? "Desativado"
                  : s.hasAccount
                    ? "Com conta"
                    : "Sem conta"}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
