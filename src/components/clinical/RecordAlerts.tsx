"use client";

import { btnPrimary, btnSmall, field } from "./styles";
import { useState } from "react";
import {
  addAlert,
  resolveAlert,
} from "@/app/(equipa)/clientes/[id]/clinica/actions";
import {
  ALERT_KIND_LABEL,
  type AlertKind,
  type ClinicalRecord,
} from "@/lib/clinical/types";
import { formatDateKey } from "@/lib/time/format";
import { useAct, Msg } from "./RecordUi";

export function Alerts({
  clientId,
  record,
}: {
  clientId: string;
  record: ClinicalRecord;
}) {
  const [adding, setAdding] = useState(false);
  const [kind, setKind] = useState<AlertKind>("allergy");
  const [text, setText] = useState("");
  const { msg, pending, run } = useAct();
  return (
    <section aria-labelledby="alerts-title" className="flex flex-col gap-2">
      <h2 id="alerts-title" className="sr-only">
        Alertas
      </h2>
      <div className="flex flex-wrap items-center gap-2">
        {record.alerts.length ? (
          <ul aria-label="Alertas" className="flex flex-wrap gap-2">
            {record.alerts.map((a) => (
              <li
                key={a.id}
                title={`${a.author} · ${formatDateKey(a.created_at.slice(0, 10))}`}
                className="flex items-center gap-2 rounded-full bg-[#fbe9e7] py-1 pr-1.5 pl-3 text-[13px] text-[#7a1712]"
              >
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="M12 3l9 16H3z" />
                  <path d="M12 10v4M12 17v.5" />
                </svg>
                <span>
                  <strong>{ALERT_KIND_LABEL[a.kind]}:</strong> {a.text}
                </span>
                {record.can_write ? (
                  <button
                    type="button"
                    className="rounded-full px-2 py-0.5 text-xs font-semibold underline hover:bg-white/60"
                    disabled={pending}
                    onClick={() => run(() => resolveAlert(a.id))}
                  >
                    Já não se aplica
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted text-sm">Sem alertas.</p>
        )}
        {record.can_write && !adding ? (
          <button
            type="button"
            className="h-7 rounded-full px-2.5 text-xs font-bold text-[#7a5a22] hover:bg-white"
            onClick={() => setAdding(true)}
          >
            + Novo alerta
          </button>
        ) : null}
      </div>
      {adding ? (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(
              () => addAlert(clientId, kind, text),
              () => {
                setText("");
                setAdding(false);
              },
            );
          }}
        >
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Tipo
            <select
              className={field}
              value={kind}
              onChange={(e) => setKind(e.target.value as AlertKind)}
            >
              {(Object.keys(ALERT_KIND_LABEL) as AlertKind[]).map((k) => (
                <option key={k} value={k}>
                  {ALERT_KIND_LABEL[k]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex min-w-[14rem] flex-1 flex-col gap-1 text-sm font-semibold">
            Alerta
            <input
              className={field}
              maxLength={300}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Ex.: alergia ao látex"
            />
          </label>
          <button type="submit" className={btnPrimary} disabled={pending}>
            Guardar alerta
          </button>
          <button
            type="button"
            className={btnSmall}
            onClick={() => setAdding(false)}
          >
            Cancelar
          </button>
        </form>
      ) : null}
      <Msg msg={msg} />
    </section>
  );
}
