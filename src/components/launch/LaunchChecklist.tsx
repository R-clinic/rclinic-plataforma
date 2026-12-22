"use client";

import { useState, useTransition } from "react";
import { setLaunchTask } from "@/app/(equipa)/definicoes/arranque/actions";
import type {
  CheckItem,
  CheckSection,
  CheckState,
} from "@/lib/launch/checklist";

const STATE: Record<CheckState, { label: string; className: string }> = {
  ok: { label: "Pronto", className: "bg-[#e6f4ea] text-[#1e6b34]" },
  todo: { label: "Falta", className: "bg-[#fdecea] text-[#a3261b]" },
  test: { label: "Modo de teste", className: "bg-[#fdf3e1] text-[#7a5310]" },
  info: { label: "Opcional", className: "bg-[#f1f4f8] text-[#083050]" },
};

const GITHUB_DOCS =
  "https://github.com/R-clinic/rclinic-plataforma/blob/main/docs/";

export function LaunchChecklist({
  sections,
  done,
  total,
}: {
  sections: CheckSection[];
  done: number;
  total: number;
}) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <div className="flex flex-col gap-5">
      <div
        className="shadow-card flex flex-col gap-3 rounded-[22px] bg-white p-5"
        data-testid="launch-progress"
      >
        <p className="text-lg font-semibold text-[#083050]">
          {done} de {total} passos prontos
        </p>
        <div
          className="h-2.5 overflow-hidden rounded-full bg-[#f1eee8]"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={done}
          aria-label="Passos prontos"
        >
          <div
            className="h-full rounded-full bg-[#083050]"
            style={{ width: `${pct}%` }}
          />
        </div>
        <p className="text-sm text-[#5b6b7a]">
          Os passos marcados como «Opcional» não contam.
        </p>
      </div>
      {sections.map((s) => (
        <section
          key={s.title}
          aria-label={s.title}
          className="shadow-card flex flex-col rounded-[22px] bg-white p-5"
        >
          <h3 className="mb-2 font-semibold text-[#083050]">{s.title}</h3>
          <ul className="flex flex-col divide-y divide-[#f1eee8]">
            {s.items.map((i) => (
              <Row key={i.key} item={i} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function Row({ item }: { item: CheckItem }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const state = item.optional && item.state !== "ok" ? "info" : item.state;
  const badge = STATE[state];
  return (
    <li
      className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:gap-4"
      data-testid={`launch-${item.key}`}
      data-state={item.state}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`rounded-full px-2 py-0.5 text-xs font-semibold ${badge.className}`}
          >
            {badge.label}
          </span>
          <span className="font-medium">{item.label}</span>
        </div>
        <p className="text-sm text-[#5b6b7a]">{item.detail}</p>
        {msg && (
          <p role="status" className="text-sm text-[#5b6b7a]">
            {msg}
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {item.href && (
          <a
            href={item.href}
            className="inline-flex min-h-10 items-center rounded-xl bg-[#f1f4f8] px-3 text-sm font-semibold text-[#083050] no-underline"
          >
            Abrir
          </a>
        )}
        {item.guide && (
          <a
            href={`${GITHUB_DOCS}${item.guide}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-10 items-center rounded-xl bg-[#f1f4f8] px-3 text-sm font-semibold text-[#083050] no-underline"
          >
            Guia
          </a>
        )}
        {item.manual && (
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await setLaunchTask(
                  item.key,
                  item.state !== "ok",
                  "",
                );
                setMsg(r.ok ? null : r.message);
              })
            }
            className={
              item.state === "ok"
                ? "min-h-10 rounded-xl bg-[#f1f4f8] px-3 text-sm font-semibold text-[#083050] disabled:opacity-60"
                : "min-h-10 rounded-xl bg-[#083050] px-3 text-sm font-semibold text-white disabled:opacity-60"
            }
          >
            {item.state === "ok" ? "Desfazer" : "Feito"}
          </button>
        )}
      </div>
    </li>
  );
}
