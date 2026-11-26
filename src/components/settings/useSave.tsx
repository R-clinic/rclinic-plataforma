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
  "h-10 rounded-xl border border-[#d5dbe2] bg-white px-3 text-sm font-semibold disabled:opacity-60";
export const inputCls =
  "h-11 rounded-xl border border-[#c3ccd5] bg-white px-3 outline-none focus:border-[#083050] focus:ring-4 focus:ring-[#083050]/20";
