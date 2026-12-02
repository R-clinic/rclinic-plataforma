"use client";

import { useState, useTransition } from "react";

export function useAct() {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const run = (
    fn: () => Promise<{ ok: boolean; message: string }>,
    after?: () => void,
  ) => {
    setMsg(null);
    start(async () => {
      const r = await fn();
      setMsg({ ok: r.ok, text: r.message });
      if (r.ok) after?.();
    });
  };
  return { msg, pending, run, setMsg };
}

export function Msg({
  msg,
  testId,
}: {
  msg: { ok: boolean; text: string } | null;
  testId?: string;
}) {
  if (!msg?.text) return null;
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
