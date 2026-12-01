"use client";

import { useState } from "react";
import { addManualClock, resetPin, voidClock } from "@/app/(equipa)/rh/actions";
import { CLOCK_LABELS, type ClockKind } from "@/lib/hr/time";
import {
  btnPrimary,
  btnSecondary,
  inputCls,
  SaveMessage,
  useSave,
} from "@/components/settings/useSave";

export function VoidButton({ id, label }: { id: string; label: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const { msg, pending, run } = useSave();
  if (!open)
    return (
      <button
        type="button"
        className="text-xs font-semibold text-[#9b1c1c] underline"
        onClick={() => setOpen(true)}
        aria-label={`Anular ${label}`}
      >
        anular
      </button>
    );
  return (
    <span className="flex flex-wrap items-center gap-2">
      <input
        className="h-9 rounded-lg border border-[#c3ccd5] px-2 text-sm"
        placeholder="Motivo"
        aria-label="Motivo da anulação"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
      />
      <button
        type="button"
        disabled={pending}
        className={btnSecondary}
        onClick={() => run(() => voidClock(id, reason))}
      >
        Confirmar
      </button>
      <SaveMessage msg={msg} />
    </span>
  );
}

export function AddClockForm({
  staff,
  defaultDay,
}: {
  staff: { id: string; name: string }[];
  defaultDay: string;
}) {
  const [v, setV] = useState({
    staffId: staff[0]?.id ?? "",
    kind: "out" as ClockKind,
    at: `${defaultDay}T18:00`,
    reason: "",
  });
  const { msg, pending, run } = useSave();
  return (
    <form
      className="flex flex-col gap-3 rounded-xl bg-[#f6f5f1] p-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => addManualClock(v));
      }}
    >
      <span className="font-semibold">Acrescentar um registo esquecido</span>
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
          Registo
          <select
            className={inputCls}
            value={v.kind}
            onChange={(e) => setV({ ...v, kind: e.target.value as ClockKind })}
          >
            {(Object.keys(CLOCK_LABELS) as ClockKind[]).map((k) => (
              <option key={k} value={k}>
                {CLOCK_LABELS[k]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          Dia e hora
          <input
            type="datetime-local"
            className={inputCls}
            value={v.at}
            onChange={(e) => setV({ ...v, at: e.target.value })}
          />
        </label>
        <label className="flex min-w-[12rem] flex-1 flex-col gap-1">
          Motivo
          <input
            className={inputCls}
            value={v.reason}
            maxLength={200}
            onChange={(e) => setV({ ...v, reason: e.target.value })}
          />
        </label>
      </div>
      <p className="text-muted text-xs">
        Fica marcado como “corrigido” e com o teu nome.
      </p>
      <SaveMessage msg={msg} testId="clock-admin-result" />
      <button
        type="submit"
        disabled={pending}
        className={`${btnPrimary} self-start`}
      >
        Acrescentar
      </button>
    </form>
  );
}

export function ResetPinButton({
  staffId,
  name,
}: {
  staffId: string;
  name: string;
}) {
  const { msg, pending, run } = useSave();
  return (
    <span className="flex items-center gap-2">
      <button
        type="button"
        disabled={pending}
        className="text-xs font-semibold underline"
        aria-label={`Apagar o PIN de ${name}`}
        onClick={() => run(() => resetPin(staffId))}
      >
        apagar PIN
      </button>
      <SaveMessage msg={msg} />
    </span>
  );
}
