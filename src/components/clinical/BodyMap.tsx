"use client";

import { useState } from "react";
import type { BodyPoint } from "@/lib/clinical/types";

const W = 100;
const H = 220;

/** Silhueta simples (frente ou costas). */
function Silhouette() {
  const c = { fill: "#eef2f6", stroke: "#8a9bad", strokeWidth: 1 };
  return (
    <g {...c}>
      <circle cx="50" cy="18" r="12" />
      <rect x="45" y="29" width="10" height="7" rx="2" />
      <path d="M30 38 Q50 32 70 38 L74 100 Q50 108 26 100 Z" />
      <path d="M30 40 L16 92 L22 94 L36 50 Z" />
      <path d="M70 40 L84 92 L78 94 L64 50 Z" />
      <path d="M28 100 L46 104 L44 170 L45 206 L36 206 L34 170 Z" />
      <path d="M72 100 L54 104 L56 170 L55 206 L64 206 L66 170 Z" />
    </g>
  );
}

function Figure({
  view,
  points,
  onAdd,
  readOnly,
}: {
  view: "front" | "back";
  points: BodyPoint[];
  onAdd?: (p: { x: number; y: number }) => void;
  readOnly: boolean;
}) {
  const mine = points
    .map((p, i) => ({ ...p, n: i + 1 }))
    .filter((p) => p.view === view);
  return (
    <figure className="flex flex-col items-center gap-1">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className={`h-56 w-auto ${readOnly ? "" : "cursor-crosshair"}`}
        role={readOnly ? "img" : "button"}
        aria-label={`Mapa do corpo — ${view === "front" ? "frente" : "costas"}`}
        onClick={(e) => {
          if (readOnly || !onAdd) return;
          const r = e.currentTarget.getBoundingClientRect();
          onAdd({
            x: ((e.clientX - r.left) / r.width) * 100,
            y: ((e.clientY - r.top) / r.height) * 100,
          });
        }}
      >
        <Silhouette />
        {mine.map((p) => (
          <g key={p.n}>
            <circle
              cx={(p.x / 100) * W}
              cy={(p.y / 100) * H}
              r="4.5"
              fill="#b42318"
              stroke="#fff"
              strokeWidth="1"
            />
            <text
              x={(p.x / 100) * W}
              y={(p.y / 100) * H + 2}
              fontSize="5.5"
              textAnchor="middle"
              fill="#fff"
              fontWeight="700"
            >
              {p.n}
            </text>
          </g>
        ))}
      </svg>
      <figcaption className="text-muted text-xs">
        {view === "front" ? "Frente" : "Costas"}
      </figcaption>
    </figure>
  );
}

/** Mapa do corpo: carregar na figura marca um ponto (com nome opcional). */
export function BodyMap({
  value,
  onChange,
  readOnly = false,
}: {
  value: BodyPoint[];
  onChange?: (v: BodyPoint[]) => void;
  readOnly?: boolean;
}) {
  const [label, setLabel] = useState("");
  const add = (view: "front" | "back") => (p: { x: number; y: number }) => {
    if (value.length >= 30) return;
    onChange?.([...value, { view, x: p.x, y: p.y, label: label.trim() }]);
    setLabel("");
  };
  if (readOnly && !value.length) return null;
  return (
    <div className="flex flex-col gap-2 text-sm">
      {!readOnly ? (
        <label className="flex flex-col gap-1">
          <span className="text-muted">
            Nome do próximo ponto (opcional) e depois carrega na figura
          </span>
          <input
            className="h-10 max-w-xs rounded-[10px] border-0 bg-[#f6f5f1] px-2 shadow-[inset_0_0_0_1px_#e6e2d9]"
            maxLength={60}
            placeholder="Ex.: dor irradiada"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
        </label>
      ) : null}
      <div className="flex flex-wrap gap-6">
        <Figure
          view="front"
          points={value}
          onAdd={add("front")}
          readOnly={readOnly}
        />
        <Figure
          view="back"
          points={value}
          onAdd={add("back")}
          readOnly={readOnly}
        />
      </div>
      {value.length ? (
        <ol className="flex flex-col gap-1">
          {value.map((p, i) => (
            <li key={i} className="flex items-center gap-2">
              <span className="flex size-5 items-center justify-center rounded-full bg-[#b42318] text-xs font-bold text-white">
                {i + 1}
              </span>
              <span>
                {p.label || "(sem nome)"} ·{" "}
                {p.view === "front" ? "frente" : "costas"}
              </span>
              {!readOnly ? (
                <button
                  type="button"
                  className="text-xs underline"
                  aria-label={`Tirar ponto ${i + 1}`}
                  onClick={() => onChange?.(value.filter((_, j) => j !== i))}
                >
                  tirar
                </button>
              ) : null}
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}
