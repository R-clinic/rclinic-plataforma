"use client";

import { formatPhone } from "@/lib/phone";
import { useState, useTransition } from "react";
import {
  affectedAppointments,
  cancelLeave,
  decideLeave,
  registerLeave,
  uploadLeaveDocument,
  type Affected,
} from "@/app/(equipa)/rh/actions";
import { LEAVE_LABELS, type LeaveKind } from "@/lib/hr/leave";
import { formatDateKey } from "@/lib/time/format";
import type { LeaveRow } from "@/lib/hr/queries";
import {
  btnPrimary,
  btnSecondary,
  inputCls,
  SaveMessage,
  useSave,
} from "@/components/settings/useSave";

const whenFmt = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "Europe/Lisbon",
  weekday: "short",
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

const period = (l: LeaveRow) =>
  `${formatDateKey(l.from)}${l.to !== l.from ? ` a ${formatDateKey(l.to)}` : ""} · ${l.workingDays} ${l.workingDays === 1 ? "dia útil" : "dias úteis"}`;

function AffectedList({ leaveId }: { leaveId: string }) {
  const [items, setItems] = useState<Affected[] | null>(null);
  const [pending, start] = useTransition();
  if (items === null)
    return (
      <button
        type="button"
        className="self-start text-sm font-semibold underline"
        disabled={pending}
        onClick={() =>
          start(async () => setItems(await affectedAppointments(leaveId)))
        }
      >
        Ver marcações a mudar
      </button>
    );
  if (items.length === 0)
    return (
      <p className="text-sm text-[#1f5139]">Não há marcações nestes dias.</p>
    );
  return (
    <div className="rounded-xl bg-[#fbf6ec] p-3 text-sm" data-testid="affected">
      <p className="font-semibold">
        {items.length}{" "}
        {items.length === 1 ? "marcação a mudar" : "marcações a mudar"} (avisar
        os clientes):
      </p>
      <ul className="mt-1 flex flex-col gap-0.5">
        {items.map((a) => (
          <li key={a.id}>
            {whenFmt.format(new Date(a.startsAt))} · {a.client}
            {a.phone ? ` · ${formatPhone(a.phone)}` : ""} · {a.service}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Documents({
  leaveId,
  docs,
}: {
  leaveId: string;
  docs: { id: string; filename: string }[];
}) {
  const { msg, pending, run } = useSave();
  return (
    <div className="flex flex-col gap-2 text-sm">
      {docs.length ? (
        <ul className="flex flex-col gap-1">
          {docs.map((d) => (
            <li key={d.id}>
              <a
                href={`/rh/comprovativo/${d.id}`}
                target="_blank"
                rel="noreferrer"
                className="font-semibold underline"
              >
                {d.filename}
              </a>
            </li>
          ))}
        </ul>
      ) : null}
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          fd.set("leaveId", leaveId);
          const form = e.currentTarget;
          run(async () => {
            const r = await uploadLeaveDocument(fd);
            if (r.ok) form.reset();
            return r;
          });
        }}
      >
        <input
          type="file"
          name="file"
          accept="application/pdf,image/jpeg,image/png"
          aria-label="Comprovativo"
          className="text-sm"
        />
        <button type="submit" disabled={pending} className={btnSecondary}>
          Anexar comprovativo
        </button>
      </form>
      <SaveMessage msg={msg} />
    </div>
  );
}

export function PendingRequests({ items }: { items: LeaveRow[] }) {
  const { msg, pending, run } = useSave();
  const [notes, setNotes] = useState<Record<string, string>>({});
  if (!items.length)
    return (
      <div className="flex flex-col gap-2">
        <p className="text-muted text-sm">Sem pedidos à espera.</p>
        <SaveMessage msg={msg} testId="decision-result" />
      </div>
    );
  return (
    <div className="flex flex-col gap-2">
      <ul aria-label="Pedidos à espera" className="flex flex-col gap-2">
        {items.map((l) => (
          <li
            key={l.id}
            className="shadow-card flex flex-col gap-2 rounded-xl bg-white p-3 text-sm"
          >
            <span>
              <strong>{l.staffName}</strong> ·{" "}
              {LEAVE_LABELS[l.kind as LeaveKind]} · {period(l)}
              {l.note ? (
                <span className="text-muted block">“{l.note}”</span>
              ) : null}
            </span>
            <AffectedList leaveId={l.id} />
            <div className="flex flex-wrap items-center gap-2">
              <input
                className="h-10 min-w-[12rem] flex-1 rounded-lg border border-[#c3ccd5] px-2"
                placeholder="Nota para a pessoa (opcional)"
                aria-label={`Nota para ${l.staffName}`}
                value={notes[l.id] ?? ""}
                onChange={(e) => setNotes({ ...notes, [l.id]: e.target.value })}
              />
              <button
                type="button"
                disabled={pending}
                className="h-10 rounded-lg bg-[#083050] px-3 font-semibold text-white"
                onClick={() =>
                  run(() => decideLeave(l.id, true, notes[l.id] ?? ""))
                }
              >
                Aprovar
              </button>
              <button
                type="button"
                disabled={pending}
                className={btnSecondary}
                onClick={() =>
                  run(() => decideLeave(l.id, false, notes[l.id] ?? ""))
                }
              >
                Recusar
              </button>
            </div>
          </li>
        ))}
      </ul>
      <SaveMessage msg={msg} testId="decision-result" />
    </div>
  );
}

export function RegisterLeaveForm({
  staff,
  today,
}: {
  staff: { id: string; name: string }[];
  today: string;
}) {
  const [v, setV] = useState({
    staffId: staff[0]?.id ?? "",
    kind: "sick",
    from: today,
    to: today,
    note: "",
  });
  const [lastId, setLastId] = useState<string | null>(null);
  const { msg, pending, run } = useSave();
  return (
    <form
      className="flex flex-col gap-3 rounded-xl bg-[#f6f5f1] p-4"
      onSubmit={(e) => {
        e.preventDefault();
        setLastId(null);
        run(async () => {
          const r = await registerLeave(v);
          if (r.ok && r.id) setLastId(r.id);
          return r;
        });
      }}
    >
      <span className="font-semibold">Registar baixa, falta ou ausência</span>
      <div className="flex flex-wrap items-end gap-3 text-sm">
        <label className="flex flex-col gap-1">
          Pessoa
          <select
            className={inputCls}
            value={v.staffId}
            onChange={(e) => setV({ ...v, staffId: e.target.value })}
          >
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          Tipo
          <select
            className={inputCls}
            value={v.kind}
            onChange={(e) => setV({ ...v, kind: e.target.value })}
          >
            {(Object.keys(LEAVE_LABELS) as LeaveKind[]).map((k) => (
              <option key={k} value={k}>
                {LEAVE_LABELS[k]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          Primeiro dia
          <input
            type="date"
            className={inputCls}
            value={v.from}
            onChange={(e) =>
              setV({
                ...v,
                from: e.target.value,
                to: v.to < e.target.value ? e.target.value : v.to,
              })
            }
          />
        </label>
        <label className="flex flex-col gap-1">
          Último dia
          <input
            type="date"
            className={inputCls}
            min={v.from}
            value={v.to}
            onChange={(e) => setV({ ...v, to: e.target.value })}
          />
        </label>
        <label className="flex min-w-[12rem] flex-1 flex-col gap-1">
          Nota (sem dados de saúde)
          <input
            className={inputCls}
            maxLength={300}
            value={v.note}
            onChange={(e) => setV({ ...v, note: e.target.value })}
          />
        </label>
      </div>
      <p className="text-muted text-xs">
        Fica logo na agenda (aparece como “Ausência”, “Férias” ou “Formação”).
        As marcações já feitas não são apagadas: aparece a lista para as mudar.
      </p>
      <SaveMessage msg={msg} testId="register-result" />
      {lastId ? <AffectedList leaveId={lastId} /> : null}
      <button
        type="submit"
        disabled={pending}
        className={`${btnPrimary} self-start`}
      >
        Registar
      </button>
    </form>
  );
}

export function LeaveList({
  items,
  docs,
  canSeeDocs,
}: {
  items: LeaveRow[];
  docs: Record<string, { id: string; filename: string }[]>;
  canSeeDocs: boolean;
}) {
  const { msg, pending, run } = useSave();
  if (!items.length)
    return (
      <div className="flex flex-col gap-2">
        <p className="text-muted text-sm">Nada neste mês.</p>
        <SaveMessage msg={msg} />
      </div>
    );
  return (
    <div className="flex flex-col gap-2">
      <ul aria-label="Ausências do mês" className="flex flex-col gap-2">
        {items.map((l) => (
          <li
            key={l.id}
            className="shadow-card flex flex-col gap-2 rounded-xl bg-white p-3 text-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong>{l.staffName}</strong> ·{" "}
                {LEAVE_LABELS[l.kind as LeaveKind]} · {period(l)}
              </span>
              <button
                type="button"
                disabled={pending}
                className={btnSecondary}
                onClick={() => run(() => cancelLeave(l.id))}
              >
                Cancelar
              </button>
            </div>
            <AffectedList leaveId={l.id} />
            {canSeeDocs && l.kind !== "vacation" ? (
              <Documents leaveId={l.id} docs={docs[l.id] ?? []} />
            ) : null}
          </li>
        ))}
      </ul>
      <SaveMessage msg={msg} />
    </div>
  );
}
