"use client";

import Link from "next/link";
import { useState } from "react";
import { grantMakeup, voidMakeup } from "@/app/(equipa)/aulas/actions";
import {
  btnSecondary,
  inputCls,
  SaveMessage,
  useSave,
} from "@/components/settings/useSave";
import { formatDateKey } from "@/lib/time/format";
import { KIND_LABEL } from "@/lib/pilates/labels";
import type { ClientPilates } from "@/lib/pilates/queries";
import type { PlanSuggestion } from "@/lib/pilates/products";
import { PlanSuggestionBox } from "./PlanSuggestionBox";
import { dateKeyOf, formatTime } from "@/lib/time/lisbon";

export function ClientPilatesPanel({
  clientId,
  data,
  canManage,
  planSuggestion,
}: {
  clientId: string;
  data: ClientPilates;
  canManage: boolean;
  planSuggestion?: PlanSuggestion | null;
}) {
  const [hideSuggestion, setHideSuggestion] = useState(false);
  const { msg, pending, run } = useSave();
  const [note, setNote] = useState("");
  const empty =
    !data.memberships.length && !data.credits.length && !data.upcoming.length;
  return (
    <section
      aria-label="Pilates"
      className="shadow-card flex flex-col gap-3 rounded-2xl bg-white p-5"
    >
      <h2 className="text-lg font-semibold">Pilates</h2>
      {empty && <p className="text-muted text-sm">Sem Pilates.</p>}
      {planSuggestion &&
        planSuggestion.action !== "none" &&
        !hideSuggestion && (
          <PlanSuggestionBox
            s={planSuggestion}
            canManage={canManage}
            onClose={() => setHideSuggestion(true)}
          />
        )}
      {data.memberships.length > 0 && (
        <p className="text-sm">
          <span className="font-semibold">Lugar fixo: </span>
          {data.memberships
            .map(
              (m) =>
                `${m.template}${m.endsOn ? ` (até ${formatDateKey(m.endsOn)})` : ""}`,
            )
            .join(" · ")}
        </p>
      )}
      <div className="flex flex-col gap-1 text-sm">
        <span className="font-semibold">
          Reposições por usar: {data.credits.length}
        </span>
        <ul className="flex flex-col gap-1" aria-label="Reposições">
          {data.credits.map((c) => (
            <li key={c.grantId} className="flex flex-wrap items-center gap-2">
              válida até {formatDateKey(dateKeyOf(new Date(c.expiresAt)))}
              {c.note ? <span className="text-muted">· {c.note}</span> : null}
              {canManage && (
                <button
                  type="button"
                  disabled={pending}
                  className="text-sm font-semibold underline"
                  onClick={() => {
                    const why = prompt("Motivo para anular esta reposição?");
                    if (why) run(() => voidMakeup(c.grantId, why));
                  }}
                >
                  Anular
                </button>
              )}
            </li>
          ))}
        </ul>
      </div>
      {data.upcoming.length > 0 && (
        <div className="flex flex-col gap-1 text-sm">
          <span className="font-semibold">Próximas aulas</span>
          <ul className="flex flex-col gap-1">
            {data.upcoming.map((u) => (
              <li key={u.id}>
                <Link href={`/aulas/aula/${u.sessionId}`} className="underline">
                  {formatDateKey(dateKeyOf(new Date(u.startsAt)))}{" "}
                  {formatTime(new Date(u.startsAt))} · {u.name}
                </Link>{" "}
                <span className="text-muted">({KIND_LABEL[u.kind]})</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {canManage && (
        <div className="flex flex-wrap items-end gap-2 text-sm">
          <label className="flex min-w-[14rem] flex-1 flex-col gap-1">
            Dar uma reposição (motivo)
            <input
              className={`${inputCls} h-10`}
              maxLength={200}
              value={note}
              placeholder="Ex.: justificação médica"
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
          <button
            type="button"
            disabled={pending || note.trim().length < 3}
            className={btnSecondary}
            onClick={() =>
              run(async () => {
                const r = await grantMakeup(clientId, note);
                if (r.ok) setNote("");
                return r;
              })
            }
          >
            Dar reposição
          </button>
        </div>
      )}
      <SaveMessage msg={msg} testId="client-pilates-result" />
    </section>
  );
}
