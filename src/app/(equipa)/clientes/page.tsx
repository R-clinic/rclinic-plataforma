import type { Metadata } from "next";
import Link from "next/link";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { listClients, PAGE_SIZE } from "@/lib/clients/queries";
import {
  ageOn,
  CLIENT_STATUS_HINTS,
  CLIENT_STATUS_LABELS,
  clientListHref,
  isBirthday,
  LETTERS,
  parseClientFilters,
  type ClientListFilters,
  type ClientStatus,
} from "@/lib/clients/list";
import { formatDate, formatShortDateTime } from "@/lib/time/format";
import { dateKeyOf } from "@/lib/time/lisbon";

export const metadata: Metadata = { title: "Clientes" };
export const instant = false;

const STATUS_STYLE: Record<ClientStatus, string> = {
  active: "bg-[#e7f3ec] text-[#1d5b3a]",
  lost: "bg-[#fbecea] text-[#8a2a1f]",
  potential: "bg-[#f1f4f8] text-[#083050]",
};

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

  const f = parseClientFilters(await searchParams);
  const { rows, total } = await listClients(f);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const today = dateKeyOf(new Date());
  const filtered = Boolean(f.q || f.status || f.letter || f.birthdays);

  const chips: { label: string; href: string; on: boolean }[] = [
    {
      label: "Todos",
      href: clientListHref(f, {
        status: null,
        inactive: false,
        birthdays: false,
      }),
      on: !f.status && !f.inactive && !f.birthdays,
    },
    ...(
      [
        ["active", "Ativos"],
        ["lost", "Perdidos"],
        ["potential", "Potenciais"],
      ] as const
    ).map(([s, label]) => ({
      label,
      href: clientListHref(f, { status: s, inactive: false }),
      on: f.status === s && !f.inactive,
    })),
    {
      label: "Fazem anos este mês",
      href: clientListHref(f, { birthdays: !f.birthdays }),
      on: f.birthdays,
    },
    {
      label: "Desativados",
      href: clientListHref(f, { inactive: !f.inactive, status: null }),
      on: f.inactive,
    },
  ];

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Clientes</h1>
        <div className="flex flex-wrap gap-2">
          {perms.has("clients.export") && total > 0 ? (
            <a
              href={clientListHref(f, {}, "/clientes/exportar")}
              download
              className="flex h-11 items-center rounded-xl bg-[#f1f4f8] px-4 font-semibold text-[#083050]"
            >
              Exportar (Excel)
            </a>
          ) : null}
          {perms.has("clients.manage") ? (
            <Link
              href="/clientes/novo"
              className="flex h-11 items-center rounded-xl bg-[#083050] px-4 font-semibold text-white"
            >
              Novo cliente
            </Link>
          ) : null}
        </div>
      </div>

      <form
        // Nova chave a cada pesquisa: a caixa mostra sempre o que está na lista.
        key={clientListHref(f)}
        role="search"
        action="/clientes"
        className="flex flex-wrap items-center gap-2"
      >
        <input
          name="q"
          type="search"
          defaultValue={f.q}
          aria-label="Procurar clientes"
          placeholder="Nome, telemóvel, email, NIF ou n.º do Zappy"
          className="h-11 min-w-0 flex-[1_1_260px] rounded-xl border-0 bg-[#f6f5f1] px-3 shadow-[inset_0_0_0_1px_#e6e2d9] outline-none focus:border-[#083050] focus:ring-4 focus:ring-[#083050]/20"
        />
        <HiddenFilters f={f} />
        <button
          type="submit"
          className="h-11 rounded-xl border border-[#083050] bg-white px-4 font-semibold text-[#083050]"
        >
          Procurar
        </button>
      </form>

      <nav aria-label="Filtros" className="flex flex-wrap gap-2">
        {chips.map((c) => (
          <Link
            key={c.label}
            href={c.href}
            aria-current={c.on ? "true" : undefined}
            className={`flex h-9 items-center rounded-full px-3.5 text-sm font-semibold ${
              c.on
                ? "bg-[#083050] text-white"
                : "bg-white text-[#083050] shadow-[inset_0_0_0_1px_#e6e2d9] hover:bg-[#f6f5f1]"
            }`}
          >
            {c.label}
          </Link>
        ))}
      </nav>

      <nav
        aria-label="Primeira letra do nome"
        className="-mx-4 flex gap-0.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0"
      >
        <LetterLink
          label="Todas"
          href={clientListHref(f, { letter: null })}
          on={!f.letter}
        />
        {LETTERS.map((l) => (
          <LetterLink
            key={l}
            label={l}
            href={clientListHref(f, { letter: f.letter === l ? null : l })}
            on={f.letter === l}
          />
        ))}
      </nav>

      <div className="text-sm" aria-live="polite">
        <p className="text-[#33475a]">
          {total === 0
            ? filtered
              ? "Nenhum cliente com estes filtros."
              : f.inactive
                ? "Não há clientes desativados."
                : "Ainda não há clientes."
            : `${total} ${total === 1 ? "cliente" : "clientes"}${f.inactive ? " desativados" : ""}`}
        </p>
        {f.status && !f.inactive ? (
          <p className="text-[#5b6b7a]">
            {CLIENT_STATUS_LABELS[f.status]}: {CLIENT_STATUS_HINTS[f.status]}.
          </p>
        ) : null}
      </div>

      {rows.length ? (
        <div className="shadow-card overflow-hidden rounded-[22px] bg-white">
          <div
            aria-hidden
            className="hidden grid-cols-[minmax(0,2.2fr)_minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1.1fr)_7rem] gap-x-4 border-b border-[#ece9e2] px-4 py-2.5 text-xs font-semibold tracking-wide text-[#5b6b7a] uppercase md:grid"
          >
            <span>Nome</span>
            <span>Contacto</span>
            <span>Última vez</span>
            <span>Próxima</span>
            <span>Estado</span>
          </div>
          <ul
            aria-label="Lista de clientes"
            className="divide-y divide-[#ece9e2]"
          >
            {rows.map((c) => {
              const age = ageOn(c.birthDate, today);
              const birthday = isBirthday(c.birthDate, today);
              return (
                <li key={c.id}>
                  <Link
                    href={`/clientes/${c.id}`}
                    data-testid="client-row"
                    className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-0.5 px-4 py-3 hover:bg-[#f6f5f1] md:grid-cols-[minmax(0,2.2fr)_minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1.1fr)_7rem] md:items-center"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">
                        {c.name}
                      </span>
                      <span className="flex flex-wrap items-center gap-x-2 text-sm text-[#5b6b7a]">
                        {age !== null ? <span>{age} anos</span> : null}
                        {birthday ? (
                          <span className="rounded-full bg-[#c89d56]/20 px-2 text-xs font-semibold text-[#083050]">
                            Faz anos hoje
                          </span>
                        ) : null}
                        {c.nif ? <span>NIF {c.nif}</span> : null}
                      </span>
                    </span>
                    <span
                      className={`row-span-2 self-start justify-self-end rounded-full px-2.5 py-0.5 text-xs font-semibold md:order-last md:row-span-1 md:self-center md:justify-self-start ${STATUS_STYLE[c.status]}`}
                    >
                      {CLIENT_STATUS_LABELS[c.status]}
                    </span>
                    <span className="min-w-0 truncate text-sm text-[#33475a]">
                      {[c.phone, c.email].filter(Boolean).join(" · ") || (
                        <span className="text-[#5b6b7a]">—</span>
                      )}
                    </span>
                    <span className="text-sm text-[#33475a]">
                      <span className="text-[#5b6b7a] md:hidden">
                        Última vez:{" "}
                      </span>
                      {c.lastVisit ? formatDate(c.lastVisit) : "—"}
                    </span>
                    <span className="text-sm text-[#33475a]">
                      <span className="text-[#5b6b7a] md:hidden">
                        Próxima:{" "}
                      </span>
                      {c.nextVisit ? formatShortDateTime(c.nextVisit) : "—"}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      {pages > 1 ? (
        <nav
          aria-label="Páginas"
          className="flex items-center justify-center gap-3 text-sm"
        >
          {f.page > 1 ? (
            <Link
              href={clientListHref(f, { page: f.page - 1 })}
              className="font-semibold underline"
            >
              ← Anterior
            </Link>
          ) : null}
          <span>
            Página {f.page} de {pages}
          </span>
          {f.page < pages ? (
            <Link
              href={clientListHref(f, { page: f.page + 1 })}
              className="font-semibold underline"
            >
              Seguinte →
            </Link>
          ) : null}
        </nav>
      ) : null}
    </main>
  );
}

/** Ao procurar, os filtros escolhidos mantêm-se. */
function HiddenFilters({ f }: { f: ClientListFilters }) {
  const href = clientListHref(f, { q: "" });
  const params = new URLSearchParams(href.split("?")[1] ?? "");
  return [...params].map(([k, v]) => (
    <input key={k} type="hidden" name={k} value={v} />
  ));
}

function LetterLink({
  label,
  href,
  on,
}: {
  label: string;
  href: string;
  on: boolean;
}) {
  return (
    <Link
      href={href}
      aria-current={on ? "true" : undefined}
      aria-label={label === "Todas" ? "Todas as letras" : `Letra ${label}`}
      className={`flex h-8 min-w-8 shrink-0 items-center justify-center rounded-lg px-1.5 text-sm font-semibold ${
        on
          ? "bg-[#083050] text-white"
          : "text-[#33475a] hover:bg-[#f1f4f8] hover:text-[#083050]"
      }`}
    >
      {label}
    </Link>
  );
}
