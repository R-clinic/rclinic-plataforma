"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setCallbackRequest } from "@/app/(equipa)/agenda/contact-actions";
import { formatPhone } from "@/lib/phone";
import {
  callbackAttemptsText,
  PREFERRED_LABEL,
  type CallbackPreferred,
} from "@/lib/site/callback";
import { formatShortDateTime } from "@/lib/time/format";

export type CallbackRow = {
  id: string;
  createdAt: string;
  name: string;
  phone: string;
  preferred: CallbackPreferred;
  discipline: string | null;
  attempts: number;
};

const OUTCOMES = [
  ["called", "Liguei"],
  ["booked", "Marcou"],
  ["no_answer", "Não atendeu"],
  ["discarded", "Descartar"],
] as const;

/** Ecrã «Hoje»: pedidos «Ligamos-lhe» do site por tratar. */
export function CallbackRequests({ rows }: { rows: CallbackRow[] }) {
  if (!rows.length) return null;
  return (
    <section
      aria-labelledby="today-callbacks"
      data-testid="today-callbacks"
      className="shadow-card overflow-hidden rounded-[22px] bg-white"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 border-b border-[#ece9e2] px-4 py-3">
        <h2 id="today-callbacks" className="font-semibold text-[#083050]">
          ☎️ Pedem que lhes liguem{" "}
          <span className="text-sm font-normal text-[#5b6b7a]">
            ({rows.length})
          </span>
        </h2>
        <p className="text-xs text-[#5b6b7a]">
          Pedidos do site («Ligamos-lhe»). Saem ao registar o contacto.
        </p>
      </div>
      <ul className="divide-y divide-[#ece9e2]">
        {rows.map((r) => (
          <Row key={r.id} r={r} />
        ))}
      </ul>
    </section>
  );
}

function Row({ r }: { r: CallbackRow }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const tries = callbackAttemptsText(r.attempts);
  return (
    <li
      data-testid="callback-row"
      className="flex flex-col gap-2 px-4 py-3 md:flex-row md:items-center md:justify-between"
    >
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-x-2">
          <span className="font-semibold">{r.name}</span>
          <a
            href={`tel:${r.phone}`}
            className="font-semibold text-[#083050] underline"
          >
            {formatPhone(r.phone)}
          </a>
        </p>
        <p className="text-sm text-[#5b6b7a]">
          {PREFERRED_LABEL[r.preferred]}
          {r.discipline ? ` · ${r.discipline}` : ""} · pedido{" "}
          {formatShortDateTime(r.createdAt)}
          {tries ? ` · ${tries}` : ""}
        </p>
      </div>
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap gap-1.5">
          {OUTCOMES.map(([o, label]) => (
            <button
              key={o}
              type="button"
              disabled={pending}
              data-testid={`callback-${o}`}
              onClick={() => {
                setError(null);
                start(async () => {
                  const res = await setCallbackRequest(r.id, o);
                  if (!res.ok) setError(res.message);
                  else router.refresh();
                });
              }}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold disabled:opacity-60 ${
                o === "no_answer" || o === "discarded"
                  ? "bg-white text-[#5b6b7a] shadow-[inset_0_0_0_1px_#e6e2d9]"
                  : "bg-[#f1f4f8] text-[#083050]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {error ? (
          <p role="alert" className="text-xs text-[#8a1f1f]">
            {error}
          </p>
        ) : null}
      </div>
    </li>
  );
}
