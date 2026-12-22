"use client";

import { useState, useTransition } from "react";
import { nextFreeSlots, type FreeSlot } from "@/app/(equipa)/agenda/actions";
import { dayOfMonth, formatShortWeekday } from "@/lib/time/lisbon";

/**
 * «Próxima vaga» na janela da marcação: procura as primeiras horas livres para o
 * serviço (com o profissional escolhido ou com qualquer um) e preenche dia, hora e
 * profissional ao carregar numa delas.
 */
export function NextSlots({
  serviceId,
  staffId,
  staffName,
  onPick,
}: {
  serviceId: string;
  /** Vazio = qualquer profissional que faça o serviço. */
  staffId: string;
  staffName: (id: string) => string;
  onPick: (slot: FreeSlot) => void;
}) {
  const [pending, start] = useTransition();
  const [slots, setSlots] = useState<FreeSlot[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Mudou o serviço ou o profissional: a lista antiga deixa de valer.
  const [asked, setAsked] = useState("");
  const key = `${serviceId}|${staffId}`;
  const shown = asked === key ? slots : null;

  return (
    <div className="flex flex-col gap-2 sm:col-span-2">
      <button
        type="button"
        data-testid="next-slots"
        disabled={!serviceId || pending}
        onClick={() =>
          start(async () => {
            setError(null);
            const r = await nextFreeSlots(serviceId, staffId || null);
            setAsked(key);
            if (r.ok) setSlots(r.slots);
            else setError(r.message);
          })
        }
        title={serviceId ? undefined : "Escolhe primeiro o serviço."}
        className="flex h-9 items-center gap-1.5 self-start rounded-[10px] bg-[#f1f4f8] px-3 text-[13px] font-semibold text-[#083050] hover:bg-[#e6ecf3] disabled:opacity-50"
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-3.5-3.5M11 8v3l2 2" />
        </svg>
        {pending ? "A procurar…" : "Próxima vaga"}
      </button>
      {error ? (
        <p role="alert" className="text-sm text-[#b42318]">
          {error}
        </p>
      ) : null}
      {shown ? (
        shown.length ? (
          <ul
            aria-label="Horas livres"
            data-testid="next-slots-list"
            className="flex flex-wrap gap-2"
          >
            {shown.map((s) => (
              <li key={`${s.dateKey}-${s.time}-${s.staffId}`}>
                <button
                  type="button"
                  onClick={() => onPick(s)}
                  className="flex h-9 items-center gap-1.5 rounded-full bg-white px-3 text-[13px] font-semibold text-[#083050] ring-1 ring-[#d9d2c4] hover:bg-[#fbf6ec]"
                >
                  <span className="first-letter:uppercase">
                    {formatShortWeekday(s.dateKey)} {dayOfMonth(s.dateKey)}
                  </span>
                  <span>{s.time}</span>
                  {staffId ? null : (
                    <span className="font-normal text-[#5b6b7a]">
                      · {staffName(s.staffId)}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-[#5b6b7a]">
            Sem horas livres nos próximos 60 dias.
          </p>
        )
      ) : null}
    </div>
  );
}
