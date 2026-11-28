"use client";

import { useId } from "react";

/** Escala visual analógica da dor (EVA): 0 = sem dor, 10 = pior dor imaginável. */
export function VasScale({
  value,
  onChange,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
}) {
  const uid = useId();
  return (
    <fieldset className="flex flex-col gap-1 text-sm">
      <legend className="font-semibold">Dor (escala EVA)</legend>
      <div
        role="radiogroup"
        aria-label="Dor (escala EVA)"
        className="flex flex-wrap gap-1"
      >
        {Array.from({ length: 11 }, (_, n) => {
          const on = value === n;
          // Verde → amarelo → vermelho (texto sempre escuro ou branco com contraste).
          const hue = 130 - n * 13;
          return (
            <label
              key={n}
              htmlFor={`${uid}-${n}`}
              className={`flex size-10 cursor-pointer items-center justify-center rounded-lg border-2 font-semibold ${on ? "border-[#0b1f33]" : "border-transparent"}`}
              style={{
                background: `hsl(${hue} 70% ${on ? 45 : 85}%)`,
                color: on ? "#fff" : "#0b1f33",
              }}
            >
              <input
                id={`${uid}-${n}`}
                type="radio"
                name={`${uid}-vas`}
                className="sr-only"
                checked={on}
                onChange={() => onChange(n)}
                aria-label={`EVA ${n}`}
              />
              {n}
            </label>
          );
        })}
        {value !== null ? (
          <button
            type="button"
            className="ml-1 text-sm underline"
            onClick={() => onChange(null)}
          >
            Limpar
          </button>
        ) : null}
      </div>
      <span className="text-muted text-xs">
        0 = sem dor · 10 = pior dor imaginável
      </span>
    </fieldset>
  );
}
