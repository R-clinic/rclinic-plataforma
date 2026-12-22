import { formatPhone } from "@/lib/phone";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { isUuid } from "@/lib/agenda/booking";
import {
  getClient,
  listClients,
  type ClientDetail,
} from "@/lib/clients/queries";
import { parseClientFilters } from "@/lib/clients/list";
import {
  mergeErrorMessage,
  mergeSummary,
  parseMergePreview,
  type MergeCounts,
} from "@/lib/clients/merge";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatDateKey } from "@/lib/time/format";
import { MergeForm } from "@/components/clients/MergeForm";

export const metadata: Metadata = { title: "Juntar fichas" };
export const instant = false;

function one(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

export default async function MergePage({
  params,
  searchParams,
}: PageProps<"/clientes/[id]/juntar">) {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const perms = await getMyPermissions();
  const back = (
    <Link href={`/clientes/${id}`} className="text-sm font-semibold underline">
      ← Voltar à ficha
    </Link>
  );
  if (!perms.has("clients.merge") || !perms.has("clients.manage")) {
    return (
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 px-4 py-6 sm:px-6">
        {back}
        <p>Não tens permissão para juntar fichas.</p>
      </main>
    );
  }
  const client = await getClient(id);
  if (!client) notFound();

  const sp = await searchParams;
  const otherId = one(sp.com);
  const q = one(sp.q).trim().slice(0, 60);
  const supabase = await createClient();

  if (client.merged_into) {
    return (
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 px-4 py-6 sm:px-6">
        {back}
        <h1 className="text-2xl font-semibold">Juntar fichas</h1>
        <p>Esta ficha já foi junta a outra.</p>
      </main>
    );
  }

  // 2.º passo: comparar as duas fichas e confirmar.
  if (isUuid(otherId) && otherId !== id) {
    const other = await getClient(otherId);
    if (!other) notFound();
    const [toHere, toThere] = await Promise.all([
      supabase.rpc("client_merge_preview", { p_keep: id, p_merge: otherId }),
      supabase.rpc("client_merge_preview", { p_keep: otherId, p_merge: id }),
    ]);
    const otherCounts = parseMergePreview(toHere.data);
    const ownCounts = parseMergePreview(toThere.data);
    const conflict = otherCounts.conflict ?? ownCounts.conflict;
    return (
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-5 px-4 py-6 sm:px-6">
        <Link
          href={`/clientes/${id}/juntar`}
          className="text-sm font-semibold underline"
        >
          ← Escolher outra ficha
        </Link>
        <h1 className="text-2xl font-semibold">Juntar fichas</h1>
        <div className="grid gap-4 md:grid-cols-2">
          <ClientCard c={client} counts={ownCounts.counts} />
          <ClientCard c={other} counts={otherCounts.counts} />
        </div>
        <MergeForm
          a={{ id, name: client.full_name }}
          b={{ id: otherId, name: other.full_name }}
          blocked={conflict ? mergeErrorMessage(conflict) : null}
        />
      </main>
    );
  }

  // 1.º passo: escolher a outra ficha (parecidas + pesquisa).
  const { data: similar } = await supabase.rpc("client_duplicates", {
    p_phone: client.phone_e164 ?? undefined,
    p_email: client.email ?? undefined,
    p_nif: client.nif ?? undefined,
    p_exclude: id,
  });
  const found = q
    ? (await listClients(parseClientFilters({ q }), { limit: 20 })).rows.filter(
        (r) => r.id !== id,
      )
    : [];
  const MATCH: Record<string, string> = {
    phone: "mesmo telemóvel",
    email: "mesmo email",
    nif: "mesmo NIF",
  };

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-5 px-4 py-6 sm:px-6">
      {back}
      <div>
        <h1 className="text-2xl font-semibold">Juntar fichas</h1>
        <p className="text-sm text-[#5b6b7a]">
          Escolhe a outra ficha de <strong>{client.full_name}</strong>. No passo
          seguinte vês as duas lado a lado antes de juntar.
        </p>
      </div>

      <section aria-label="Fichas parecidas" className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Fichas parecidas</h2>
        {similar?.length ? (
          <ul className="shadow-card divide-y divide-[#ece9e2] rounded-2xl bg-white">
            {similar.map((s) => (
              <li key={s.id}>
                <Link
                  href={`/clientes/${id}/juntar?com=${s.id}`}
                  className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3 hover:bg-[#f6f5f1]"
                >
                  <span className="font-semibold">{s.full_name}</span>
                  <span className="text-sm text-[#5b6b7a]">
                    {(s.matched ?? []).map((m) => MATCH[m] ?? m).join(", ")}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-[#5b6b7a]">
            Nenhuma ficha com o mesmo telemóvel, email ou NIF.
          </p>
        )}
      </section>

      <section
        aria-label="Procurar outra ficha"
        className="flex flex-col gap-2"
      >
        <h2 className="text-lg font-semibold">Procurar outra ficha</h2>
        <form
          key={q}
          role="search"
          action={`/clientes/${id}/juntar`}
          className="flex flex-wrap gap-2"
        >
          <input
            name="q"
            type="search"
            defaultValue={q}
            aria-label="Procurar a outra ficha"
            placeholder="Nome, telemóvel, email, NIF ou n.º do Zappy"
            className="h-11 min-w-0 flex-[1_1_260px] rounded-xl border-0 bg-[#f6f5f1] px-3 shadow-[inset_0_0_0_1px_#e6e2d9] outline-none focus:ring-4 focus:ring-[#083050]/20"
          />
          <button
            type="submit"
            className="h-11 rounded-xl border border-[#083050] bg-white px-4 font-semibold text-[#083050]"
          >
            Procurar
          </button>
        </form>
        {q ? (
          found.length ? (
            <ul
              aria-label="Fichas encontradas"
              className="shadow-card divide-y divide-[#ece9e2] rounded-2xl bg-white"
            >
              {found.map((r) => (
                <li key={r.id}>
                  <Link
                    href={`/clientes/${id}/juntar?com=${r.id}`}
                    className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3 hover:bg-[#f6f5f1]"
                  >
                    <span className="font-semibold">{r.name}</span>
                    <span className="text-sm text-[#5b6b7a]">
                      {[formatPhone(r.phone), r.nif ? `NIF ${r.nif}` : null]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-[#5b6b7a]">Nenhuma ficha encontrada.</p>
          )
        ) : null}
      </section>
    </main>
  );
}

function ClientCard({ c, counts }: { c: ClientDetail; counts: MergeCounts }) {
  const rows: [string, string | null][] = [
    ["Telemóvel", formatPhone(c.phone_e164)],
    ["Email", c.email],
    ["NIF", c.nif],
    ["Data de nascimento", c.birth_date ? formatDateKey(c.birth_date) : null],
    ["N.º do Zappy", c.legacy_ref],
    ["Ficha criada a", formatDate(c.created_at)],
  ];
  const summary = mergeSummary(counts);
  return (
    <section
      aria-label={c.full_name}
      className="shadow-card flex flex-col gap-3 rounded-[22px] bg-white p-5"
    >
      <h2 className="text-lg font-semibold">{c.full_name}</h2>
      {!c.is_active ? (
        <p className="text-sm font-semibold text-[#5b6b7a]">Ficha desativada</p>
      ) : null}
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-[#5b6b7a]">{label}</dt>
            <dd className="font-semibold break-words">{value || "—"}</dd>
          </div>
        ))}
      </dl>
      <div className="text-sm">
        <p className="font-semibold">Tem nesta ficha:</p>
        {summary.length ? (
          <ul className="mt-1 list-disc pl-5 text-[#33475a]">
            {summary.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        ) : (
          <p className="text-[#5b6b7a]">Nada registado.</p>
        )}
      </div>
    </section>
  );
}
