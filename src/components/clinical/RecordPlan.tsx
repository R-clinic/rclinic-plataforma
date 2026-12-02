"use client";

import {
  PROGNOSIS_LABEL,
  type ClinicalEntry,
  type ClinicalEpisode,
} from "@/lib/clinical/types";
import { currentSections, diagnosisHistory } from "@/lib/clinical/sections";
import { formatDateKey } from "@/lib/time/format";

export function CurrentPlan({
  entries,
  ep,
}: {
  entries: ClinicalEntry[];
  ep: ClinicalEpisode;
}) {
  const now = currentSections(entries, ep.discipline_id, ep.id);
  const history = diagnosisHistory(entries, ep.discipline_id, ep.id);
  const mine = entries
    .filter((e) => e.episode_id === ep.id)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  const sessions = mine.filter((e) => e.kind === "session").length;
  const pain = mine.filter((e) => e.pain_vas !== null);
  if (!now && !pain.length)
    return (
      <p className="text-muted text-[13px]">
        Ainda sem diagnóstico nem plano (escreve a avaliação inicial).
      </p>
    );
  return (
    <div className="flex flex-wrap gap-x-8 gap-y-4">
      <div
        data-testid="current-plan"
        className="flex min-w-0 flex-[1_1_300px] flex-col gap-1.5"
      >
        {now?.diagnosis_primary ? (
          <p className="text-[19px] leading-snug font-bold tracking-tight text-[#083050]">
            <span className="sr-only">Diagnóstico: </span>
            {now.diagnosis_primary}
          </p>
        ) : null}
        {now?.diagnosis_primary ? (
          <p className="sr-only">
            Diagnóstico: {now.diagnosis_primary}
            {now.prognosis
              ? ` · prognóstico ${PROGNOSIS_LABEL[now.prognosis].toLowerCase()}`
              : ""}
          </p>
        ) : null}
        {now?.goals_short || now?.goals_long ? (
          <p className="leading-relaxed text-[#33475a]">
            Objetivos:{" "}
            {[now.goals_short, now.goals_long].filter(Boolean).join(" · ")}
          </p>
        ) : null}
        {now?.prognosis ? (
          <p className="text-[#33475a]">
            Prognóstico{" "}
            <strong>{PROGNOSIS_LABEL[now.prognosis].toLowerCase()}</strong>
          </p>
        ) : null}
        {now ? <PlanLines now={now} history={history} /> : null}
        {now?.plan_sessions ? (
          <div className="flex items-center gap-3 text-xs font-semibold text-[#4a5b6b]">
            <span className="h-1.5 max-w-60 flex-1 rounded-full bg-[#f0ede6]">
              <span
                className="block h-1.5 rounded-full bg-[#083050]"
                style={{
                  width: `${Math.min(100, (sessions / now.plan_sessions) * 100)}%`,
                }}
              />
            </span>
            {sessions} de {now.plan_sessions} sessões
          </div>
        ) : null}
      </div>
      {pain.length >= 2 ? <PainSpark points={pain} /> : null}
    </div>
  );
}

/** Linha pequena da dor (EVA) no acompanhamento; o gráfico completo e a tabela ficam em "Evolução". */
function PainSpark({ points }: { points: ClinicalEntry[] }) {
  const W = 240;
  const H = 80;
  const xs = (i: number) =>
    8 + (points.length === 1 ? 0 : (i / (points.length - 1)) * (W - 16));
  const ys = (v: number) => 8 + ((10 - v) / 10) * (H - 22);
  const first = points[0].pain_vas!;
  const last = points.at(-1)!.pain_vas!;
  return (
    <figure className="m-0 flex min-w-0 flex-[1_1_220px] flex-col gap-1.5 sm:pl-8 sm:shadow-[inset_1px_0_0_#f0ede6]">
      <figcaption className="text-[11px] font-bold tracking-[0.1em] text-[#5b6b7a] uppercase">
        Dor (EVA) · {first} → {last}
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Dor de ${first} para ${last} em ${points.length} registos`}
        className="h-20 w-full max-w-[280px]"
      >
        <line x1="0" y1={H - 14} x2={W} y2={H - 14} stroke="#f0ede6" />
        <polyline
          points={points.map((p, i) => `${xs(i)},${ys(p.pain_vas!)}`).join(" ")}
          fill="none"
          stroke="#083050"
          strokeWidth="2"
        />
        {points.map((p, i) => (
          <circle
            key={p.id}
            cx={xs(i)}
            cy={ys(p.pain_vas!)}
            r={i === points.length - 1 ? 5 : 4}
            fill={i === points.length - 1 ? "#c89d56" : "#083050"}
            stroke="#ffffff"
            strokeWidth="2"
          >
            <title>{`${formatDateKey(p.created_at.slice(0, 10))}: ${p.pain_vas}/10`}</title>
          </circle>
        ))}
      </svg>
    </figure>
  );
}

function PlanLines({
  now,
  history,
}: {
  now: NonNullable<ReturnType<typeof currentSections>>;
  history: ReturnType<typeof diagnosisHistory>;
}) {
  return (
    <div className="flex flex-col gap-1">
      {now.plan_sessions || now.plan_frequency ? (
        <p className="text-muted">
          Plano:{" "}
          {[
            now.plan_frequency,
            now.plan_sessions ? `${now.plan_sessions} sessões previstas` : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      ) : null}
      {history.length > 1 ? (
        <details>
          <summary className="cursor-pointer text-xs font-semibold">
            Histórico do diagnóstico ({history.length})
          </summary>
          <ul className="mt-1 flex flex-col gap-0.5 text-xs">
            {history.map((h) => (
              <li key={h.at}>
                {formatDateKey(h.at.slice(0, 10))} · {h.text} ({h.author})
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
