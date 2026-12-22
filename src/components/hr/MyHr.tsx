"use client";

import { useState, useSyncExternalStore } from "react";
import {
  cancelLeaveAction,
  requestLeaveAction,
  setMyPinAction,
} from "@/app/(equipa)/ponto/actions";
import {
  LEAVE_LABELS,
  LEAVE_STATUS_LABELS,
  SELF_KINDS,
  type LeaveKind,
} from "@/lib/hr/leave";
import type { LeaveRow } from "@/lib/hr/queries";
import type { YearLeave } from "@/lib/hr/year";
import { LeaveRangePicker } from "@/components/hr/LeaveRangePicker";
import { formatDateKey } from "@/lib/time/format";
import {
  btnPrimary,
  btnSecondary,
  inputCls,
  SaveMessage,
  useSave,
} from "@/components/settings/useSave";

export function PinForm({ hasPin }: { hasPin: boolean }) {
  const [pin, setPin] = useState("");
  const [confirm, setConfirm] = useState("");
  const { msg, pending, run } = useSave();
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          const r = await setMyPinAction(pin, confirm);
          if (r.ok) {
            setPin("");
            setConfirm("");
          }
          return r;
        });
      }}
    >
      <p className="text-muted text-sm">
        {hasPin
          ? "Já tens PIN. Podes trocá-lo aqui."
          : "Escolhe um PIN de 4 a 6 algarismos para picar o ponto. Não o partilhes."}
      </p>
      <div className="flex flex-wrap gap-3">
        <label className="flex flex-col gap-1 text-sm">
          Novo PIN
          <input
            type="password"
            inputMode="numeric"
            maxLength={6}
            autoComplete="off"
            className={`${inputCls} w-32 text-center tracking-[0.3em]`}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Repetir o PIN
          <input
            type="password"
            inputMode="numeric"
            maxLength={6}
            autoComplete="off"
            className={`${inputCls} w-32 text-center tracking-[0.3em]`}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value.replace(/\D/g, ""))}
          />
        </label>
      </div>
      <SaveMessage msg={msg} testId="pin-result" />
      <button
        type="submit"
        disabled={pending || pin.length < 4}
        className={`${btnPrimary} self-start`}
      >
        Guardar PIN
      </button>
    </form>
  );
}

export function LeaveRequestForm({
  today,
  leaves,
}: {
  today: string;
  leaves: YearLeave[];
}) {
  const [v, setV] = useState({
    kind: "vacation",
    from: today,
    to: today,
    note: "",
  });
  // À espera do último dia (depois de tocar no primeiro, no calendário).
  const [waiting, setWaiting] = useState(false);
  const [month, setMonth] = useState(today.slice(0, 7));
  const { msg, pending, run } = useSave();
  const ready = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  return (
    <form
      data-testid="leave-form"
      data-ready={ready}
      className="flex flex-col gap-3 rounded-xl bg-[#f6f5f1] p-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          const r = await requestLeaveAction(v);
          if (r.ok) setV((s) => ({ ...s, note: "" }));
          return r;
        });
      }}
    >
      <span className="font-semibold">Pedir férias ou ausência</span>
      <LeaveRangePicker
        value={{ from: v.from, to: v.to, waiting }}
        onChange={(r) => {
          setV({ ...v, from: r.from, to: r.to });
          setWaiting(r.waiting);
        }}
        month={month}
        onMonth={setMonth}
        leaves={leaves}
        today={today}
      />
      <div className="flex flex-wrap items-end gap-3 text-sm">
        <label className="flex flex-col gap-1">
          Tipo
          <select
            className={inputCls}
            value={v.kind}
            onChange={(e) => setV({ ...v, kind: e.target.value })}
          >
            {SELF_KINDS.map((k) => (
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
            onChange={(e) => {
              const from = e.target.value;
              setV({ ...v, from, to: v.to < from ? from : v.to });
              setWaiting(false);
              if (from) setMonth(from.slice(0, 7));
            }}
          />
        </label>
        <label className="flex flex-col gap-1">
          Último dia
          <input
            type="date"
            className={inputCls}
            min={v.from}
            value={v.to}
            onChange={(e) => {
              setV({ ...v, to: e.target.value });
              setWaiting(false);
            }}
          />
        </label>
        <label className="flex min-w-[12rem] flex-1 flex-col gap-1">
          Nota (opcional)
          <input
            className={inputCls}
            maxLength={300}
            value={v.note}
            onChange={(e) => setV({ ...v, note: e.target.value })}
          />
        </label>
      </div>
      <p className="text-muted text-xs">
        Não escrevas motivos de saúde. Comprovativos entregam-se ao
        administrador.
      </p>
      <SaveMessage msg={msg} testId="leave-result" />
      <button
        type="submit"
        disabled={pending}
        className={`${btnPrimary} self-start`}
      >
        Enviar pedido
      </button>
    </form>
  );
}

export function MyLeaveList({ items }: { items: LeaveRow[] }) {
  const { msg, pending, run } = useSave();
  if (!items.length)
    return (
      <div className="flex flex-col gap-2">
        <p className="text-muted text-sm">Ainda não tens pedidos.</p>
        <SaveMessage msg={msg} />
      </div>
    );
  return (
    <div className="flex flex-col gap-2">
      <ul aria-label="Os meus pedidos" className="flex flex-col gap-2">
        {items.map((l) => (
          <li
            key={l.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#ece9e2] px-3 py-2 text-sm"
          >
            <span>
              <strong>{LEAVE_LABELS[l.kind as LeaveKind]}</strong> ·{" "}
              {formatDateKey(l.from)}
              {l.to !== l.from ? ` a ${formatDateKey(l.to)}` : ""} ·{" "}
              {l.workingDays} {l.workingDays === 1 ? "dia útil" : "dias úteis"}
              <span className="text-muted block">
                {LEAVE_STATUS_LABELS[l.status]}
                {l.decisionNote ? ` — ${l.decisionNote}` : ""}
              </span>
            </span>
            {l.status === "pending" ? (
              <button
                type="button"
                disabled={pending}
                className={btnSecondary}
                onClick={() => run(() => cancelLeaveAction(l.id))}
              >
                Cancelar pedido
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      <SaveMessage msg={msg} />
    </div>
  );
}
