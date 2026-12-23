import type { Metadata } from "next";
import Link from "next/link";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { ReportsTabs } from "@/components/reports/ReportsTabs";
import { createClient } from "@/lib/supabase/server";
import { dateKeyOf } from "@/lib/time/lisbon";
import { formatDateKey } from "@/lib/time/format";
import { reportRange } from "@/lib/reports/range";
import {
  share,
  SOURCE_LABEL,
  visitPathLabel,
  type VisitSource,
} from "@/lib/site/visits";

export const metadata: Metadata = { title: "Visitas ao site" };
export const instant = false;

type Stats = {
  views: number;
  book: number;
  call: number;
  by_day: { day: string; views: number | null; book: number | null }[];
  by_path: { path: string; views: number; book: number; call: number }[];
  by_source: Partial<Record<VisitSource, number>>;
  by_device: Partial<Record<"mobile" | "desktop", number>>;
};

const PERIODS = [
  { id: "semana", label: "Semana" },
  { id: "mes", label: "Mês" },
  { id: "ano", label: "Ano" },
] as const;

/** Visitas ao site (sem cookies): páginas vistas, cliques em «Marcar» e no telefone. */
export default async function SiteVisitsPage({
  searchParams,
}: PageProps<"/relatorios/site">) {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const perms = await getMyPermissions();
  if (!perms.has("reports.view"))
    return (
      <main className="flex-1 px-4 py-8 sm:px-6">
        <p>Os relatórios são só para o administrador.</p>
      </main>
    );

  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? sp[k] : undefined);
  const p = one("periodo");
  const range = reportRange(
    {
      periodo: p === "semana" || p === "ano" ? p : "mes",
      data: one("data"),
    },
    dateKeyOf(new Date()),
  );
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("site_visit_stats", {
    p_from: range.from,
    p_to: range.to,
  });
  if (error) throw error;
  const s = data as unknown as Stats;
  const mobile = s.by_device.mobile ?? 0;
  const sources = (Object.keys(SOURCE_LABEL) as (keyof typeof SOURCE_LABEL)[])
    .map((k) => ({ k, n: s.by_source[k] ?? 0 }))
    .sort((a, b) => b.n - a.n);
  const sourceTotal = sources.reduce((t, x) => t + x.n, 0);
  const maxDay = Math.max(1, ...s.by_day.map((d) => d.views ?? 0));
  const href = (over: Record<string, string>) =>
    `/relatorios/site?${new URLSearchParams({ periodo: range.period, data: range.from, ...over })}`;

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6">
      <h1 className="text-2xl font-semibold">Relatórios</h1>
      <ReportsTabs current="site" perms={perms} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Visitas ao site</h2>
          <p className="text-sm text-[#5b6b7a]">
            Só contagens, sem cookies nem dados de quem visita. Robôs não
            contam.
          </p>
        </div>
        <nav
          aria-label="Período"
          className="flex w-fit flex-wrap rounded-[18px] bg-[#f1efe9] p-0.5"
        >
          {PERIODS.map((x) => (
            <Link
              key={x.id}
              href={href({ periodo: x.id })}
              aria-current={range.period === x.id ? "page" : undefined}
              className={`flex h-8 items-center rounded-full px-3 text-[13px] ${
                range.period === x.id
                  ? "glass-pill font-bold text-[#083050]"
                  : "font-semibold text-[#4a5b6b]"
              }`}
            >
              {x.label}
            </Link>
          ))}
        </nav>
      </div>

      <div className="flex items-center gap-3">
        {range.prev ? (
          <Link
            href={href({ data: range.prev })}
            aria-label="Período anterior"
            className="flex size-9 items-center justify-center rounded-[10px] bg-white text-[#33475a] ring-1 ring-[#ece9e2] hover:bg-[#f6f5f1]"
          >
            ‹
          </Link>
        ) : null}
        <h2 className="text-lg font-semibold">{range.label}</h2>
        {range.next ? (
          <Link
            href={href({ data: range.next })}
            aria-label="Período seguinte"
            className="flex size-9 items-center justify-center rounded-[10px] bg-white text-[#33475a] ring-1 ring-[#ece9e2] hover:bg-[#f6f5f1]"
          >
            ›
          </Link>
        ) : null}
      </div>

      <ul
        data-testid="visits-summary"
        className="grid grid-cols-2 gap-3 sm:grid-cols-4"
      >
        <Tile label="Páginas vistas" value={s.views} />
        <Tile
          label="Cliques em «Marcar»"
          value={s.book}
          help={
            s.views
              ? `${share(s.book, s.views)} % das páginas vistas`
              : undefined
          }
        />
        <Tile label="Cliques no telefone" value={s.call} />
        <Tile label="Do telemóvel" value={`${share(mobile, s.views)} %`} />
      </ul>

      {s.views === 0 ? (
        <p className="text-[#5b6b7a]" data-testid="visits-empty">
          Ainda não há visitas neste período.
        </p>
      ) : (
        <>
          <section className="shadow-card rounded-[22px] bg-white p-5">
            <h2 className="mb-3 font-semibold text-[#083050]">Por dia</h2>
            <div
              className="flex h-32 items-end gap-0.5"
              aria-label="Páginas vistas por dia"
              role="img"
            >
              {s.by_day.map((d) => (
                <span
                  key={d.day}
                  title={`${formatDateKey(d.day)}: ${d.views ?? 0} páginas, ${d.book ?? 0} «Marcar»`}
                  className="min-w-0.5 flex-1 rounded-t bg-[#083050]"
                  style={{ height: `${((d.views ?? 0) / maxDay) * 100}%` }}
                />
              ))}
            </div>
          </section>

          <section
            className="shadow-card overflow-x-auto rounded-[22px] bg-white p-5"
            data-testid="visits-pages"
          >
            <h2 className="mb-3 font-semibold text-[#083050]">Por página</h2>
            <table className="w-full text-sm">
              <thead className="text-left text-[#5b6b7a]">
                <tr>
                  <th className="py-1.5 font-semibold">Página</th>
                  <th className="py-1.5 pl-3 text-right font-semibold">
                    Vistas
                  </th>
                  <th className="py-1.5 pl-3 text-right font-semibold">
                    «Marcar»
                  </th>
                  <th className="py-1.5 pl-3 text-right font-semibold">
                    Telefone
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ece9e2]">
                {s.by_path.map((r) => (
                  <tr key={r.path}>
                    <td className="py-1.5">{visitPathLabel(r.path)}</td>
                    <td className="py-1.5 pl-3 text-right tabular-nums">
                      {r.views}
                    </td>
                    <td className="py-1.5 pl-3 text-right tabular-nums">
                      {r.book}
                    </td>
                    <td className="py-1.5 pl-3 text-right tabular-nums">
                      {r.call}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section
            className="shadow-card rounded-[22px] bg-white p-5"
            data-testid="visits-sources"
          >
            <h2 className="mb-3 font-semibold text-[#083050]">
              De onde vêm (1.ª página de cada visita)
            </h2>
            <ul className="flex flex-col gap-2.5">
              {sources.map((x) => (
                <li
                  key={x.k}
                  className="grid gap-1 sm:grid-cols-[16rem_1fr_4rem] sm:items-center sm:gap-4"
                >
                  <span className="text-sm">{SOURCE_LABEL[x.k]}</span>
                  <span className="h-2.5 overflow-hidden rounded-full bg-[#f1eee8]">
                    <span
                      className="block h-full rounded-full bg-[#083050]"
                      style={{ width: `${share(x.n, sourceTotal)}%` }}
                    />
                  </span>
                  <span className="text-right text-sm font-semibold text-[#083050] tabular-nums">
                    {share(x.n, sourceTotal)} %
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </main>
  );
}

function Tile({
  label,
  value,
  help,
}: {
  label: string;
  value: number | string;
  help?: string;
}) {
  return (
    <li className="shadow-card rounded-2xl bg-white px-4 py-3">
      <span className="block text-2xl font-semibold text-[#083050] tabular-nums">
        {typeof value === "number" ? value.toLocaleString("pt-PT") : value}
      </span>
      <span className="block text-xs leading-snug text-[#5b6b7a]">{label}</span>
      {help ? (
        <span className="block text-xs leading-snug text-[#5b6b7a]">
          {help}
        </span>
      ) : null}
    </li>
  );
}
