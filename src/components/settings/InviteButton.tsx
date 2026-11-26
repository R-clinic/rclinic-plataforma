"use client";

import { useState, useTransition } from "react";
import { inviteStaff } from "@/app/(equipa)/definicoes/equipa/actions";

export function InviteButton({ id, label }: { id: string; label: string }) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const r = await inviteStaff(id);
            setMsg({ ok: r.ok, text: r.message });
          })
        }
        className="h-11 self-start rounded-xl border border-[#083050] bg-white px-4 font-semibold text-[#083050] disabled:opacity-60"
      >
        {pending ? "A enviar…" : label}
      </button>
      {msg ? (
        <p
          role={msg.ok ? "status" : "alert"}
          data-testid="invite-result"
          className={`text-sm ${msg.ok ? "text-[#1f5139]" : "text-[#8a1c1c]"}`}
        >
          {msg.text}
        </p>
      ) : null}
    </div>
  );
}
