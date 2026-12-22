"use client";

import { useCallback, useEffect, useState } from "react";
import { loadNoShowContacts } from "@/app/(equipa)/agenda/contact-actions";
import {
  attemptsText,
  contactState,
  recordText,
  type ContactRecord,
} from "@/lib/agenda/no-show-contacts";
import { NoShowContactButtons } from "./NoShowContactButtons";

/**
 * Janela da marcação: numa falta ou desmarcação tardia, lembra a receção de contactar
 * o cliente (lista «Contactar») ou mostra quem já o fez. Só com `agenda.manage`.
 */
export function NoShowContactBox({
  appointmentId,
  status,
  startsAt,
}: {
  appointmentId: string;
  status: string;
  startsAt: string;
}) {
  const applies = status === "no_show" || status === "cancelled_late";
  const [records, setRecords] = useState<ContactRecord[] | null>(null);

  const reload = useCallback(
    () => loadNoShowContacts(appointmentId).then(setRecords),
    [appointmentId],
  );
  useEffect(() => {
    if (!applies) return;
    let live = true;
    loadNoShowContacts(appointmentId).then((r) => live && setRecords(r));
    return () => {
      live = false;
    };
  }, [appointmentId, applies]);

  if (!applies || !records) return null;
  const now = new Date();
  const s = contactState(status, startsAt, records, now);
  if (s.done)
    return (
      <p
        data-testid="appt-contact-done"
        className="rounded-xl bg-[#e3f1e6] p-3 text-sm text-[#1d5b2c]"
      >
        ✓ {recordText(s.done, now)}.
      </p>
    );
  if (!s.open) return null;
  const tries = records.filter((r) => r.outcome === "no_answer");
  const last = tries.at(-1);
  return (
    <div
      data-testid="appt-contact"
      className="flex flex-col gap-2 rounded-xl bg-[#fbf6ec] p-3 text-sm text-[#5c4415]"
    >
      <p>
        <span className="font-semibold">📞 Por contactar.</span>{" "}
        {status === "no_show" ? "Faltou" : "Desmarcou tarde"}: ligue ou mande
        mensagem para saber se quer remarcar.
      </p>
      {last ? (
        <p className="text-xs">
          {attemptsText(tries.length, last.createdAt, last.createdBy, now)}
        </p>
      ) : null}
      <NoShowContactButtons
        appointmentId={appointmentId}
        onDone={() => void reload()}
      />
    </div>
  );
}
