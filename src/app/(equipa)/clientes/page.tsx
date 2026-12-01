import type { Metadata } from "next";
import Link from "next/link";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { listClients, PAGE_SIZE } from "@/lib/clients/queries";

export const metadata: Metadata = { title: "Clientes" };
export const instant = false;

function one(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

export default async function ClientsPage({
  searchParams,
}: PageProps<"/clientes">) {
  const session = await getStaffSession();
  if (session.state !== "ok") return null; // o layout já redirecionou
  const perms = await getMyPermissions();
  if (!perms.has("clients.view")) {
    return (
      <main className="flex-1 px-4 py-8 sm:px-6">
        <p>Não tens acesso às fichas de clientes.</p>
      </main>
    );
  }

  const sp = await searchParams;
  const q = one(sp.q).slice(0, 60);
  const inactive = one(sp.estado) === "inativos";
  const page = Math.max(1, Math.min(1000, Number(one(sp.p)) || 1));
  const { rows, total } = await listClients({ q, inactive, page });
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const href = (p: number, showInactive = inactive) => {
    const u = new URLSearchParams();
    if (q) u.set("q", q);
    if (showInactive) u.set("estado", "inativos");
    if (p > 1) u.set("p", String(p));
    const s = u.toString();
    return s ? `/clientes?${s}` : "/clientes";
  };

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Clientes</h1>
        {perms.has("clients.manage") ? (
          <Link
            href="/clientes/novo"
            className="flex h-11 items-center rounded-xl bg-[#083050] px-4 font-semibold text-white"
          >
            Novo cliente
          </Link>
        ) : null}
      </div>

      <form
        // Nova chave a cada pesquisa: a caixa mostra sempre o que está na lista.
        key={`${q}|${inactive}`}
        role="search"
        action="/clientes"
        className="flex flex-wrap items-center gap-2"
      >
        <input
          name="q"
          type="search"
          defaultValue={q}
          aria-label="Procurar clientes"
          placeholder="Nome, telemóvel, email, NIF ou n.º do Zappy"
          className="h-11 min-w-0 flex-[1_1_260px] rounded-xl border-0 bg-[#f6f5f1] px-3 shadow-[inset_0_0_0_1px_#e6e2d9] outline-none focus:border-[#083050] focus:ring-4 focus:ring-[#083050]/20"
        />
        {inactive ? (
          <input type="hidden" name="estado" value="inativos" />
        ) : null}
        <button
          type="submit"
          className="h-11 rounded-xl border border-[#083050] bg-white px-4 font-semibold text-[#083050]"
        >
          Procurar
        </button>
        <Link
          href={href(1, !inactive)}
          className="flex h-11 items-center px-2 text-sm font-semibold text-[#4a5b6b] underline"
        >
          {inactive ? "Ver clientes ativos" : "Ver clientes desativados"}
        </Link>
      </form>

      <p className="text-muted text-sm" aria-live="polite">
        {total === 0
          ? q
            ? "Nenhum cliente encontrado."
            : inactive
              ? "Não há clientes desativados."
              : "Ainda não há clientes."
          : `${total} ${total === 1 ? "cliente" : "clientes"}${inactive ? " desativados" : ""}`}
      </p>

      {rows.length ? (
        <ul
          aria-label="Lista de clientes"
          className="shadow-card divide-y divide-[#ece9e2] overflow-hidden rounded-2xl bg-white"
        >
          {rows.map((c) => (
            <li key={c.id}>
              <Link
                href={`/clientes/${c.id}`}
                className="grid grid-cols-1 gap-x-4 gap-y-0.5 px-4 py-3 hover:bg-[#f6f5f1] sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.5fr)]"
              >
                <span className="truncate font-semibold">{c.name}</span>
                <span className="text-sm text-[#33475a]">{c.phone ?? "—"}</span>
                <span className="text-muted truncate text-sm">
                  {[c.email, c.nif ? `NIF ${c.nif}` : null]
                    .filter(Boolean)
                    .join(" · ") || "—"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}

      {pages > 1 ? (
        <nav
          aria-label="Páginas"
          className="flex items-center justify-center gap-3 text-sm"
        >
          {page > 1 ? (
            <Link href={href(page - 1)} className="font-semibold underline">
              ← Anterior
            </Link>
          ) : null}
          <span>
            Página {page} de {pages}
          </span>
          {page < pages ? (
            <Link href={href(page + 1)} className="font-semibold underline">
              Seguinte →
            </Link>
          ) : null}
        </nav>
      ) : null}
    </main>
  );
}
