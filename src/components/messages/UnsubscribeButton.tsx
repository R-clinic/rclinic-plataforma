"use client";

import { useState, useTransition } from "react";
import { unsubscribeAction } from "@/app/sair/actions";

export function UnsubscribeButton({ code }: { code: string }) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  if (msg?.ok)
    return (
      <p role="status" data-testid="unsub-result">
        {msg.text}
      </p>
    );
  return (
    <div className="flex flex-col gap-3">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await unsubscribeAction(code);
            setMsg({ ok: r.ok, text: r.message });
          })
        }
        className="h-12 rounded-xl bg-[#083050] px-5 font-semibold text-white"
      >
        Sim, deixar de receber
      </button>
      {msg ? (
        <p role="alert" data-testid="unsub-result" className="text-[#8a1c1c]">
          {msg.text}
        </p>
      ) : null}
    </div>
  );
}
