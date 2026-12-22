import type { Metadata } from "next";
import Link from "next/link";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { ReportsTabs } from "@/components/reports/ReportsTabs";
import { createClient } from "@/lib/supabase/server";
import { dateKeyOf } from "@/lib/time/lisbon";
import { formatDateKey } from "@/lib/time/format";
import { reportRange, type ReportPeriod } from "@/lib/reports/range";
import {
  type OccupancyReport,
  freestHours,
  halfHoursText,
  noShowShare,
  occupancyGrid,
  occupancyLevel,
  occupancyRate,
  occupancyTotals,
  pctText,
} from "@/lib/reports/occupancy";
import { isUuid } from "@/lib/agenda/booking";

export const metadata: Metadata = { title: "Ocupação da agenda" };
export const instant = false;

const PERIODS: { id: ReportPeriod; label: string }[] = [
  { id: "semana", label: "Semana" },
  { id: "mes", label: "Mês" },
  { id: "ano", label: "Ano" },
];

const LEVEL_BG = {
  none: "bg-[#f6f5f1] text-[#5b6b7a]",
  low: "bg-[#e8eef5] text-[#083050]",
  mid: "bg-[#9fb6cf] text-[#083050]",
  high: "bg-[#083050] text-white",
} as const;

/** Que parte do horário de cada profissional ficou marcada, e as faltas. */
export default async function OccupancyPage({
  searchParams,
}: PageProps<"/relatorios/ocupacao">) {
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
  const periodo = PERIODS.some((p) => p.id === one("periodo"))
    ? one("periodo")
    : "mes";
  const today = dateKeyOf(new Date());
  const range = reportRange({ periodo, data: one("data") }, today);
  // Período a decorrer: conta só até hoje (os dias por vir ainda não se encheram).
  const upTo = range.from <= today && today < range.to ? today : range.to;
  const staffId = isUuid(one("profissional") ?? "")
    ? one("profissional")!
    : null;

  const supabase = await createClient();
  const [all, chosen] = await Promise.all([
    supabase.rpc("report_occupancy", { p_from: range.from, p_to: upTo }),
    staffId
      ? supabase.rpc("report_occupancy", {
          p_from: range.from,
          p_to: upTo,
          p_staff: staffId,
        })
      : null,
  ]);
  if (all.error) throw all.error;
  if (chosen?.error) throw chosen.error;
  const everyone = all.data as unknown as OccupancyReport;
  const r = (chosen?.data ?? all.data) as unknown as OccupancyReport;
  const t = occupancyTotals(r.staff);
  const grid = occupancyGrid(r.grid);
  const free = freestHours(r.grid);
  const chosenName = staffId
    ? everyone.staff.find((s) => s.staff_id === staffId)?.staff_name
    : null;
  const href = (over: Record<string, string | null>) => {
    const p = new URLSearchParams({
      periodo: range.period,
      data: range.from,
    });
    if (staffId) p.set("profissional", staffId);
    for (const [k, v] of Object.entries(over))
      if (v === null) p.delete(k);
      else p.set(k, v);
    return `/relatorios/ocupacao?${p}`;
  };

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6">
      <h1 className="text-2xl font-semibold">Relatórios</h1>
      <ReportsTabs current="ocupacao" perms={perms} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Ocupação da agenda</h2>
          <p className="text-sm text-[#5b6b7a]">
            Que parte do horário ficou marcada, onde sobram horas e quantas
            pessoas faltam.
          </p>
        </div>
        <nav
          aria-label="Período"
          className="flex w-fit flex-wrap rounded-[18px] bg-[#f1efe9] p-0.5"
        >
          {PERIODS.map((p) => (
            <Link
              key={p.id}
              href={href({ periodo: p.id, data: null })}
              aria-current={range.period === p.id ? "page" : undefined}
              className={`flex h-8 items-center rounded-full px-3 text-[13px] ${
                range.period === p.id
                  ? "glass-pill font-bold text-[#083050]"
                  : "font-semibold text-[#4a5b6b]"
              }`}
            >
              {p.label}
            </Link>
          ))}
        </nav>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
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
          <h2 className="text-lg font-semibold">
            {range.label}
            {upTo !== range.to ? (
              <span className="ml-2 text-sm font-normal text-[#5b6b7a]">
                (até hoje)
              </span>
            ) : null}
          </h2>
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
        <div className="flex flex-wrap items-center gap-2">
          <form
            action="/relatorios/ocupacao"
            className="flex items-center gap-2"
          >
            <input type="hidden" name="periodo" value={range.period} />
            <input type="hidden" name="data" value={range.from} />
            <label className="sr-only" htmlFor="occ-staff">
              Profissional
            </label>
            <select
              id="occ-staff"
              name="profissional"
              defaultValue={staffId ?? ""}
              className="h-10 rounded-xl bg-[#f6f5f1] px-3 text-sm ring-1 ring-[#e6e2d9] ring-inset"
            >
              <option value="">Todos os profissionais</option>
              {everyone.staff.map((s) => (
                <option key={s.staff_id} value={s.staff_id}>
                  {s.staff_name}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="h-10 rounded-xl bg-[#f1f4f8] px-4 text-sm font-semibold text-[#083050]"
            >
              Ver
            </button>
          </form>
          <a
            href={`/relatorios/ocupacao/csv?${new URLSearchParams({ periodo: range.period, data: range.from })}`}
            className="flex h-10 items-center rounded-xl bg-[#f1f4f8] px-4 text-sm font-semibold text-[#083050]"
          >
            Exportar (Excel)
          </a>
        </div>
      </div>

      <ul
        data-testid="occupancy-summary"
        className="grid grid-cols-2 gap-3 sm:grid-cols-4"
      >
        <Tile
          label={chosenName ? `Ocupação de ${chosenName}` : "Ocupação"}
          value={pctText(t.rate)}
          help={`${halfHoursText(t.busy)} de ${halfHoursText(t.slots)} do horário`}
        />
        <Tile
          label="Horas livres no horário"
          value={halfHoursText(t.free)}
          help="Podiam ter sido marcadas"
        />
        <Tile
          label="Taxa de faltas"
          value={pctText(t.noShow)}
          help={`${t.no_show} ${t.no_show === 1 ? "falta" : "faltas"} em ${t.due} ${t.due === 1 ? "marcação" : "marcações"}`}
        />
        <Tile
          label="Desmarcações tardias"
          value={String(t.cancelled_late)}
          help={`Ausências e bloqueios: ${halfHoursText(t.off)}`}
        />
      </ul>

      {!staffId ? (
        <section
          className="shadow-card rounded-[22px] bg-white p-5"
          data-testid="occupancy-staff"
        >
          <h2 className="mb-4 font-semibold text-[#083050]">
            Por profissional
          </h2>
          {r.staff.length ? (
            <ul className="flex flex-col gap-3">
              {r.staff.map((s) => {
                const rate = occupancyRate(s.busy, s.slots);
                const ns = noShowShare(s.no_show, s.due);
                return (
                  <li
                    key={s.staff_id}
                    className="grid gap-1 sm:grid-cols-[10rem_1fr_13rem] sm:items-center sm:gap-4"
                  >
                    <Link
                      href={href({ profissional: s.staff_id })}
                      className="flex items-center gap-2 font-semibold underline-offset-2 hover:underline"
                    >
                      <span
                        aria-hidden
                        className="size-2.5 rounded-full"
                        style={{ backgroundColor: s.color }}
                      />
                      {s.staff_name}
                    </Link>
                    <span className="flex items-center gap-2">
                      <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#f1eee8]">
                        <span
                          className="block h-full rounded-full bg-[#083050]"
                          style={{ width: `${(rate ?? 0) * 100}%` }}
                        />
                      </span>
                      <span className="w-12 text-right text-sm font-semibold text-[#083050] tabular-nums">
                        {pctText(rate)}
                      </span>
                    </span>
                    <span className="text-sm text-[#33475a] tabular-nums sm:text-right">
                      {halfHoursText(s.busy)} de {halfHoursText(s.slots)} ·
                      faltas {pctText(ns)}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-[#5b6b7a]">
              Ninguém tem horário neste período.
            </p>
          )}
        </section>
      ) : (
        <p>
          <Link
            href={href({ profissional: null })}
            className="text-sm font-semibold text-[#083050] underline underline-offset-2"
          >
            ← Ver todos os profissionais
          </Link>
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-[1fr_18rem]">
        <section
          className="shadow-card min-w-0 rounded-[22px] bg-white p-5"
          data-testid="occupancy-grid"
        >
          <h2 className="font-semibold text-[#083050]">
            Por dia da semana e hora
          </h2>
          <p className="mb-3 text-xs text-[#5b6b7a]">
            Mais escuro = mais ocupado. Vazio = ninguém tem horário.
          </p>
          {grid.rows.length ? (
            <div className="overflow-x-auto">
              <table className="w-full border-separate border-spacing-1 text-xs">
                <thead>
                  <tr>
                    <th className="sr-only">Dia</th>
                    {grid.hours.map((h) => (
                      <th
                        key={h}
                        scope="col"
                        className="font-semibold text-[#5b6b7a] tabular-nums"
                      >
                        {h}h
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {grid.rows.map((row) => (
                    <tr key={row.weekday}>
                      <th
                        scope="row"
                        className="pr-1 text-left font-semibold text-[#33475a]"
                      >
                        {row.label}
                      </th>
                      {row.cells.map((c) => (
                        <td
                          key={c.hour}
                          title={
                            c.rate === null
                              ? undefined
                              : `${row.label} ${c.hour}h: ${pctText(c.rate)} (${halfHoursText(c.busy)} de ${halfHoursText(c.slots)})`
                          }
                          className={`h-8 min-w-9 rounded-md text-center tabular-nums ${LEVEL_BG[occupancyLevel(c.rate)]}`}
                        >
                          {c.rate === null ? "" : Math.round(c.rate * 100)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-[#5b6b7a]">Sem horário neste período.</p>
          )}
        </section>

        <div className="flex flex-col gap-5">
          <section
            className="shadow-card rounded-[22px] bg-white p-5"
            data-testid="occupancy-free"
          >
            <h2 className="mb-3 font-semibold text-[#083050]">
              Onde há mais vagas
            </h2>
            {free.length ? (
              <ol className="flex flex-col gap-2 text-sm">
                {free.map((f) => (
                  <li key={f.label} className="flex justify-between gap-2">
                    <span className="font-semibold">{f.label}</span>
                    <span className="text-[#33475a] tabular-nums">
                      {halfHoursText(f.free)} livres
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-[#5b6b7a]">Não sobram horas.</p>
            )}
          </section>

          {r.weeks.length > 1 ? (
            <section className="shadow-card rounded-[22px] bg-white p-5">
              <h2 className="mb-3 font-semibold text-[#083050]">Por semana</h2>
              <ul className="flex flex-col gap-1.5 text-xs">
                {r.weeks.map((w) => {
                  const rate = occupancyRate(w.busy, w.slots);
                  return (
                    <li
                      key={w.week}
                      className="grid grid-cols-[4.5rem_1fr_2.5rem] items-center gap-2"
                    >
                      <span className="text-[#5b6b7a] tabular-nums">
                        {formatDateKey(w.week).slice(0, 5)}
                      </span>
                      <span className="h-2 overflow-hidden rounded-full bg-[#f1eee8]">
                        <span
                          className="block h-full bg-[#083050]"
                          style={{ width: `${(rate ?? 0) * 100}%` }}
                        />
                      </span>
                      <span className="text-right font-semibold text-[#083050] tabular-nums">
                        {pctText(rate)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}
        </div>
      </div>

      <p className="text-sm text-[#5b6b7a]">
        Conta só as horas do horário de cada pessoa, sem os dias fechados, as
        ausências e os bloqueios (almoço, reuniões…). Ocupado = marcação ou aula
        de Pilates, incluindo as faltas (a hora esteve reservada); as
        desmarcações não contam. Horas marcadas fora do horário ficam de fora.
      </p>
    </main>
  );
}

function Tile({
  label,
  value,
  help,
}: {
  label: string;
  value: string;
  help?: string;
}) {
  return (
    <li className="shadow-card rounded-2xl bg-white px-4 py-3">
      <span className="block text-2xl font-semibold text-[#083050] tabular-nums">
        {value}
      </span>
      <span className="block text-xs leading-snug text-[#33475a]">{label}</span>
      {help ? (
        <span className="block text-xs leading-snug text-[#5b6b7a]">
          {help}
        </span>
      ) : null}
    </li>
  );
}
