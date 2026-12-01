"use client";

import { useState, useTransition } from "react";

/** Estado comum dos editores: a gravar, mensagem de sucesso ou de erro. */
export function useSave() {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const run = (fn: () => Promise<{ ok: boolean; message: string }>) => {
    setMsg(null);
    startTransition(async () => {
      const r = await fn();
      setMsg({ ok: r.ok, text: r.message });
    });
  };
  return { msg, pending, run, clear: () => setMsg(null) };
}

export function SaveMessage({
  msg,
  testId,
}: {
  msg: { ok: boolean; text: string } | null;
  testId?: string;
}) {
  if (!msg) return null;
  return (
    <p
      role={msg.ok ? "status" : "alert"}
      data-testid={testId}
      className={`rounded-xl p-3 text-sm ${msg.ok ? "bg-[#e8f4ee] text-[#1f5139]" : "bg-[#fdecec] text-[#8a1c1c]"}`}
    >
      {msg.text}
    </p>
  );
}

export const btnPrimary =
  "h-11 rounded-xl bg-[#083050] px-5 font-semibold text-white disabled:opacity-60";
export const btnSecondary =
  "h-10 rounded-[10px] bg-[#f1f4f8] text-[#083050] px-3 text-sm font-semibold disabled:opacity-60";
export const inputCls =
  "h-11 rounded-xl border-0 bg-[#f6f5f1] shadow-[inset_0_0_0_1px_#e6e2d9] px-3 outline-none focus:border-[#083050] focus:ring-4 focus:ring-[#083050]/20";
