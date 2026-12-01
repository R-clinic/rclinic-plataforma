"use client";

import { useState, useTransition } from "react";
import { revokeConsent } from "@/app/(equipa)/clientes/[id]/consentimento/actions";

export function ConsentRevoke({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  if (!open)
    return (
      <button
        type="button"
        className="h-10 rounded-[10px] bg-[#f1f4f8] px-3 text-sm font-semibold text-[#083050] print:hidden"
        onClick={() => setOpen(true)}
      >
        Revogar
      </button>
    );
  return (
    <form
      className="flex flex-wrap items-end gap-2 print:hidden"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await revokeConsent(id, reason);
          setMsg({ ok: r.ok, text: r.message });
        });
      }}
    >
      <label className="flex min-w-[14rem] flex-1 flex-col gap-1 text-sm font-semibold">
        Motivo da revogação
        <input
          className="h-10 rounded-[10px] border-0 bg-[#f6f5f1] px-2 shadow-[inset_0_0_0_1px_#e6e2d9]"
          maxLength={300}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </label>
      <button
        type="submit"
        disabled={pending}
        className="h-10 rounded-xl bg-[#8a1c1c] px-4 text-sm font-semibold text-white"
      >
        Confirmar revogação
      </button>
      {msg ? (
        <p role={msg.ok ? "status" : "alert"} className="w-full text-sm">
          {msg.text}
        </p>
      ) : null}
    </form>
  );
}
