"use client";

import { useId, useState } from "react";
import { evolutionMeasures, niceScale } from "@/lib/clinical/evolution";
import { ENTRY_KIND_LABEL, type ClinicalEntry } from "@/lib/clinical/types";

const W = 640;
const H = 240;
const M = { top: 20, right: 56, bottom: 30, left: 44 };
const INK = "#083050"; // cor da marca (uma só série → sem legenda; o título diz o que é)
const GRID = "#ece9e2";
const TEXT = "#4a5b6b";

const dayFmt = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "Europe/Lisbon",
  day: "2-digit",
  month: "2-digit",
});
const fullFmt = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "Europe/Lisbon",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
const dayTimeFmt = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "Europe/Lisbon",
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});
const num = (v: number) =>
  v.toLocaleString("pt-PT", { maximumFractionDigits: 2 });

/** Evolução ao longo do tempo (dor EVA e medidas em número das reavaliações). */
export function EvolutionChart({ entries }: { entries: ClinicalEntry[] }) {
  const uid = useId();
  const measures = evolutionMeasures(entries);
  const [key, setKey] = useState(measures[0]?.key ?? "");
  const [active, setActive] = useState<number | null>(null);
  const m = measures.find((x) => x.key === key) ?? measures[0];
  if (!m) return null;

  const times = m.points.map((p) => Date.parse(p.at));
  const t0 = Math.min(...times);
  const t1 = Math.max(...times);
  const scale = m.fixed
    ? { ...m.fixed, step: 2 }
    : niceScale(m.points.map((p) => p.value));
  const iw = W - M.left - M.right;
  const ih = H - M.top - M.bottom;
  const x = (t: number) =>
    M.left + (t1 === t0 ? iw / 2 : ((t - t0) / (t1 - t0)) * iw);
  const y = (v: number) =>
    M.top + ih - ((v - scale.min) / (scale.max - scale.min)) * ih;
  const ticks: number[] = [];
  for (let v = scale.min; v <= scale.max + 1e-9; v += scale.step) ticks.push(v);
  const pts = m.points.map((p, i) => ({
    ...p,
    cx: x(times[i]),
    cy: y(p.value),
  }));
  const path = pts.map((p, i) => `${i ? "L" : "M"}${p.cx},${p.cy}`).join(" ");
  const last = pts.at(-1)!;
  const unit = m.unit && m.unit !== "/10" ? ` ${m.unit}` : m.unit;
  const hovered = active !== null ? pts[active] : null;
  // Registos no mesmo dia: mostrar também a hora.
  const xFmt = t1 - t0 < 86_400_000 ? dayTimeFmt : dayFmt;

  return (
    <section aria-labelledby={`${uid}-t`} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={`${uid}-t`} className="text-lg font-semibold">
          Evolução — {m.label}
          {m.unit ? (
            <span className="text-muted font-normal">
              {" "}
              ({m.unit.replace("/", "0–")})
            </span>
          ) : null}
        </h2>
        {measures.length > 1 ? (
          <select
            aria-label="Medida no gráfico"
            className="h-10 rounded-[10px] border-0 bg-[#f6f5f1] px-2 text-sm shadow-[inset_0_0_0_1px_#e6e2d9]"
            value={m.key}
            onChange={(e) => {
              setKey(e.target.value);
              setActive(null);
            }}
          >
            {measures.map((x) => (
              <option key={x.key} value={x.key}>
                {x.label}
              </option>
            ))}
          </select>
        ) : null}
      </div>
      <div className="shadow-card relative rounded-2xl bg-white p-3">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full"
          role="img"
          aria-label={`Evolução de ${m.label}: de ${num(m.points[0].value)} a ${num(last.value)}${unit}`}
          onMouseLeave={() => setActive(null)}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line
                x1={M.left}
                x2={W - M.right}
                y1={y(t)}
                y2={y(t)}
                stroke={GRID}
                strokeWidth={1}
              />
              <text
                x={M.left - 8}
                y={y(t) + 4}
                textAnchor="end"
                fontSize="11"
                fill={TEXT}
              >
                {num(t)}
              </text>
            </g>
          ))}
          <text x={M.left} y={H - 8} fontSize="11" fill={TEXT}>
            {xFmt.format(new Date(t0))}
          </text>
          {t1 !== t0 ? (
            <text
              x={W - M.right}
              y={H - 8}
              textAnchor="end"
              fontSize="11"
              fill={TEXT}
            >
              {xFmt.format(new Date(t1))}
            </text>
          ) : null}
          {hovered ? (
            <line
              x1={hovered.cx}
              x2={hovered.cx}
              y1={M.top}
              y2={M.top + ih}
              stroke={GRID}
              strokeWidth={1}
            />
          ) : null}
          <path
            d={path}
            fill="none"
            stroke={INK}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {pts.map((p, i) => (
            <circle
              key={i}
              cx={p.cx}
              cy={p.cy}
              r={4}
              fill={INK}
              stroke="#fff"
              strokeWidth={2}
            />
          ))}
          {/* Valor só no fim (o resto no toque/rato e na tabela). */}
          <text
            x={last.cx + 10}
            y={last.cy + 4}
            fontSize="12"
            fontWeight="600"
            fill="#0b1f33"
          >
            {num(last.value)}
          </text>
          {pts.map((p, i) => (
            <circle
              key={`hit-${i}`}
              cx={p.cx}
              cy={p.cy}
              r={14}
              fill="transparent"
              tabIndex={0}
              aria-label={`${fullFmt.format(new Date(p.at))}: ${num(p.value)}${unit}`}
              onMouseEnter={() => setActive(i)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
            />
          ))}
        </svg>
        {hovered ? (
          <div
            role="tooltip"
            className="pointer-events-none absolute rounded-lg border border-[#ece9e2] bg-white px-2 py-1 text-xs shadow"
            style={{
              left: `${(hovered.cx / W) * 100}%`,
              top: `${(hovered.cy / H) * 100}%`,
              transform: `translate(${
                hovered.cx < W * 0.25
                  ? "-8%"
                  : hovered.cx > W * 0.75
                    ? "-92%"
                    : "-50%"
              }, calc(-100% - 12px))`,
            }}
          >
            <span className="block font-semibold">
              {num(hovered.value)}
              {unit}
            </span>
            <span className="text-muted">
              {fullFmt.format(new Date(hovered.at))} ·{" "}
              {ENTRY_KIND_LABEL[hovered.kind]}
            </span>
          </div>
        ) : null}
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer font-semibold">
          Ver em tabela
        </summary>
        <table
          aria-label={`Valores de ${m.label}`}
          className="mt-2 w-full max-w-md"
        >
          <thead>
            <tr className="text-left text-[#33475a]">
              <th className="py-1 font-semibold">Data</th>
              <th className="py-1 font-semibold">Registo</th>
              <th className="py-1 text-right font-semibold">Valor</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#ece9e2]">
            {m.points.map((p, i) => (
              <tr key={i}>
                <td className="py-1">{fullFmt.format(new Date(p.at))}</td>
                <td className="py-1">{ENTRY_KIND_LABEL[p.kind]}</td>
                <td className="py-1 text-right tabular-nums">
                  {num(p.value)}
                  {unit}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}
