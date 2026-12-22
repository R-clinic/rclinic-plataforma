"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { recordNoShowContact } from "@/app/(equipa)/agenda/contact-actions";
import {
  CONTACT_OUTCOMES,
  OUTCOME_LABELS,
  type ContactOutcome,
} from "@/lib/agenda/no-show-contacts";

/** Botões «Liguei / Mandei mensagem / Remarcou / Não atendeu». */
export function NoShowContactButtons({
  appointmentId,
  onDone,
}: {
  appointmentId: string;
  /** Sem isto, a página volta a ler os dados (ecrã «Hoje»). */
  onDone?: () => void;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function pick(o: ContactOutcome) {
    setError(null);
    start(async () => {
      const r = await recordNoShowContact(appointmentId, o);
      if (!r.ok) {
        setError(r.message);
        return;
      }
      if (onDone) onDone();
      else router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap gap-1.5">
        {CONTACT_OUTCOMES.map((o) => (
          <button
            key={o}
            type="button"
            disabled={pending}
            onClick={() => pick(o)}
            data-testid={`contact-${o}`}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold disabled:opacity-60 ${
              o === "no_answer"
                ? "bg-white text-[#5b6b7a] shadow-[inset_0_0_0_1px_#e6e2d9]"
                : "bg-[#f1f4f8] text-[#083050]"
            }`}
          >
            {OUTCOME_LABELS[o]}
          </button>
        ))}
      </div>
      {error ? (
        <p role="alert" className="text-xs text-[#8a1f1f]">
          {error}
        </p>
      ) : null}
    </div>
  );
}
