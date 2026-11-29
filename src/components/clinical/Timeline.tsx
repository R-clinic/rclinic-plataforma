"use client";

import { useState } from "react";
import { buildTimeline, type TimelineEvent } from "@/lib/clinical/timeline";
import {
  CLOSE_REASON_LABEL,
  type ClinicalEntry,
  type ClinicalEpisode,
} from "@/lib/clinical/types";

const INK = "#083050"; // em acompanhamento
const DONE = "#9aabbb"; // terminado (mesmo tom, mais claro; o texto diz o motivo)
const GRID = "#e3e7ec";

const fullFmt = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "Europe/Lisbon",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
const MONTHS = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];
const day = (s: string) => fullFmt.format(new Date(s));

const KIND_LABEL: Record<TimelineEvent["kind"], string> = {
  opened: "Início do acompanhamento",
  assessment: "Avaliação inicial",
  reassessment: "Reavaliação",
  closed: "Fim do acompanhamento",
  reopened: "Reaberto (o mesmo problema voltou)",
};

/** Marcas do eixo: anos (períodos longos) ou meses, no máximo ~6. */
function axisTicks(t0: number, t1: number): { t: number; label: string }[] {
  const out: { t: number; label: string }[] = [];
  const years = (t1 - t0) / (365 * 864e5);
  if (years > 1.5) {
    const step = Math.max(1, Math.ceil(years / 6));
    for (
      let y = new Date(t0).getUTCFullYear() + 1;
      y <= new Date(t1).getUTCFullYear();
      y += step
    )
      out.push({ t: Date.UTC(y, 0, 1), label: String(y) });
    return out;
  }
  const months = Math.max(1, (t1 - t0) / (30 * 864e5));
  const step = Math.max(1, Math.ceil(months / 6));
  const d = new Date(t0);
  let m = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
  while (m <= t1) {
    const n0 = new Date(m);
    // Janeiro (ou a 1.ª marca) leva o ano; os outros meses só o nome.
    const label =
      n0.getUTCMonth() === 0 || !out.length
        ? `${MONTHS[n0.getUTCMonth()]} ${n0.getUTCFullYear()}`
        : MONTHS[n0.getUTCMonth()];
    out.push({ t: m, label });
    const n = new Date(m);
    m = Date.UTC(n.getUTCFullYear(), n.getUTCMonth() + step, 1);
  }
  return out;
}

function describe(e: TimelineEvent) {
  return [
    KIND_LABEL[e.kind],
    day(e.at),
    `«${e.title}»${e.discipline && e.discipline !== e.title ? ` (${e.discipline})` : ""}`,
    e.detail,
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * Linha do tempo do utente: desde a 1.ª vez até hoje, um acompanhamento por linha
 * (aberto a escuro, terminado a claro), com as avaliações e reavaliações.
 */
export function Timeline({
  episodes,
  entries,
  disciplineName,
}: {
  episodes: ClinicalEpisode[];
  entries: ClinicalEntry[];
  disciplineName: (id: string) => string;
}) {
  const [active, setActive] = useState<string | null>(null);
  // "Hoje" fixo enquanto a página está aberta.
  const [now] = useState(() => Date.now());
  const t = buildTimeline(episodes, entries, disciplineName);
  if (!t.first || !t.lanes.length) return null;

  // De 1.ª vez até hoje (pelo menos um mês, para não esticar dias seguidos).
  const t1 = now;
  const t0 = Math.min(Date.parse(t.first), now - 30 * 864e5);
  const pct = (s: string | number) => {
    const v = typeof s === "number" ? s : Date.parse(s);
    // Arredondado: o servidor e o navegador calculam com milissegundos diferentes.
    return (
      Math.round(
        Math.min(100, Math.max(0, ((v - t0) / (t1 - t0)) * 100)) * 10,
      ) / 10
    );
  };
  const ticks = axisTicks(t0, t1);

  return (
    <section aria-labelledby="tl-title" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="tl-title" className="text-lg font-semibold">
          Linha do tempo
        </h2>
        <p className="text-muted text-sm">
          1.ª vez: <strong>{day(t.first)}</strong>
        </p>
      </div>

      <div
        className="rounded-2xl border border-[#e3e7ec] bg-white p-4"
        data-testid="timeline"
      >
        <ul
          aria-label="Legenda"
          className="text-muted mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs"
        >
          <li className="flex items-center gap-1.5">
            <span
              className="inline-block h-2 w-5 rounded-full"
              style={{ background: INK }}
            />
            Em acompanhamento
          </li>
          <li className="flex items-center gap-1.5">
            <span
              className="inline-block h-2 w-5 rounded-full"
              style={{ background: DONE }}
            />
            Terminado
          </li>
          <li className="flex items-center gap-1.5">
            <span
              className="inline-block size-2.5 rounded-full ring-2 ring-white"
              style={{ background: INK }}
            />
            Avaliação inicial
          </li>
          <li className="flex items-center gap-1.5">
            <span
              className="inline-block size-2.5 rotate-45 border-2 bg-white"
              style={{ borderColor: INK }}
            />
            Reavaliação
          </li>
        </ul>

        <div className="relative px-2">
          {/* Linhas de grelha (recessivas) */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-2 inset-y-0"
          >
            {ticks.map((k) => (
              <span
                key={k.t}
                className="absolute inset-y-0 w-px"
                style={{ left: `${pct(k.t)}%`, background: GRID }}
              />
            ))}
          </div>

          <ol
            aria-label="Problemas ao longo do tempo"
            className="relative flex flex-col gap-3"
          >
            {t.lanes.map((l) => {
              const open = l.spans.some((s) => !s.to);
              const last = l.spans.at(-1);
              const status = !l.episodeId
                ? null
                : open
                  ? "Em acompanhamento"
                  : last?.to
                    ? `${last.reason ? CLOSE_REASON_LABEL[last.reason] : "Terminado"} a ${day(last.to)}`
                    : null;
              return (
                <li
                  key={l.episodeId ?? "loose"}
                  className="flex flex-col gap-1"
                >
                  <p className="relative bg-white text-sm">
                    <span className="font-semibold">{l.title}</span>
                    {l.discipline && l.episodeId ? (
                      <span className="text-muted"> · {l.discipline}</span>
                    ) : null}
                    {l.sessions ? (
                      <span className="text-muted">
                        {" "}
                        · {l.sessions} {l.sessions === 1 ? "sessão" : "sessões"}
                      </span>
                    ) : null}
                    {status ? (
                      <span className="text-muted"> · {status}</span>
                    ) : null}
                  </p>
                  <div className="relative h-5">
                    {l.spans.map((s, i) => {
                      const key = `${l.episodeId}-span-${i}`;
                      const left = pct(s.from);
                      const right = s.to ? pct(s.to) : 100;
                      const label = `«${l.title}»: ${day(s.from)} – ${s.to ? `${day(s.to)}${s.reason ? ` (${CLOSE_REASON_LABEL[s.reason]})` : ""}` : "hoje"}`;
                      return (
                        <button
                          key={key}
                          type="button"
                          aria-label={label}
                          onMouseEnter={() => setActive(label)}
                          onFocus={() => setActive(label)}
                          onMouseLeave={() => setActive(null)}
                          onBlur={() => setActive(null)}
                          className="absolute top-0 h-5 cursor-default"
                          style={{
                            left: `${left}%`,
                            width: `max(${right - left}%, 6px)`,
                          }}
                        >
                          <span
                            className="absolute inset-x-0 top-1.5 h-2 rounded-full"
                            style={{ background: s.to ? DONE : INK }}
                          />
                        </button>
                      );
                    })}
                    {l.marks.map((m) => {
                      const label = describe(m);
                      return (
                        <button
                          key={`${m.kind}-${m.at}`}
                          type="button"
                          aria-label={label}
                          onMouseEnter={() => setActive(label)}
                          onFocus={() => setActive(label)}
                          onMouseLeave={() => setActive(null)}
                          onBlur={() => setActive(null)}
                          className="absolute top-0 flex size-5 -translate-x-1/2 cursor-default items-center justify-center"
                          style={{ left: `${pct(m.at)}%` }}
                        >
                          {m.kind === "assessment" ? (
                            <span
                              className="block size-3 rounded-full ring-2 ring-white"
                              style={{ background: INK }}
                            />
                          ) : (
                            <span
                              className="block size-2.5 rotate-45 border-2 bg-white ring-2 ring-white"
                              style={{ borderColor: INK }}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </li>
              );
            })}
          </ol>

          <div aria-hidden className="text-muted relative mt-2 h-4 text-xs">
            {ticks.map((k) => (
              <span
                key={k.t}
                className="absolute -translate-x-1/2 whitespace-nowrap"
                style={{ left: `${pct(k.t)}%` }}
              >
                {k.label}
              </span>
            ))}
            <span className="absolute right-0 translate-x-2 font-semibold">
              hoje
            </span>
          </div>
        </div>

        <p aria-live="polite" className="mt-2 min-h-5 text-sm">
          {active ?? (
            <span className="text-muted">
              Passa o rato (ou toca) numa barra ou numa marca para ver o
              detalhe.
            </span>
          )}
        </p>

        <details className="mt-2 text-sm">
          <summary className="cursor-pointer font-semibold">
            Ver em lista
          </summary>
          <ol aria-label="Cronologia" className="mt-2 flex flex-col gap-1.5">
            {t.events.map((e) => (
              <li
                key={`${e.kind}-${e.episodeId}-${e.at}`}
                className="flex gap-3"
              >
                <span className="text-muted w-24 shrink-0 tabular-nums">
                  {day(e.at)}
                </span>
                <span>
                  <span className="font-semibold">{KIND_LABEL[e.kind]}</span> ·{" "}
                  {e.title}
                  {e.detail ? (
                    <span className="text-muted"> — {e.detail}</span>
                  ) : null}
                </span>
              </li>
            ))}
          </ol>
        </details>
      </div>
    </section>
  );
}
