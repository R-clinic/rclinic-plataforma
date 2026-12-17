import type { Metadata } from "next";
import { ClientImport } from "@/components/settings/ClientImport";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { listClientImports } from "@/lib/migration/queries";
import { dateKeyOf } from "@/lib/time/lisbon";
import { formatDateTime } from "@/lib/time/format";

export const metadata: Metadata = { title: "Importar do Zappy" };
export const instant = false;

export default async function ImportPage() {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const perms = await getMyPermissions();
  if (!perms.has("clients.import"))
    return <p>Não tens permissão para importar clientes.</p>;
  const imports = await listClientImports();
  return (
    <section aria-labelledby="import-title" className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h2 id="import-title" className="text-xl font-semibold">
          Importar do Zappy
        </h2>
        <p className="text-muted text-sm">
          Parte 1: a lista de clientes. As marcações futuras, os packs e as
          fichas de tratamento vêm a seguir.
        </p>
      </div>
      <ClientImport today={dateKeyOf(new Date())} />
      {imports.length ? (
        <section
          aria-label="Importações anteriores"
          className="flex flex-col gap-2"
        >
          <h3 className="text-lg font-semibold">Importações anteriores</h3>
          <ul className="flex flex-col divide-y divide-[#ece9e2] text-sm">
            {imports.map((i) => (
              <li key={i.id} className="py-2" data-testid="import-history">
                {formatDateTime(i.createdAt)}
                {i.byName ? ` · ${i.byName}` : ""} · {i.created} fichas criadas
                de {i.totalRows} linhas
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </section>
  );
}
