"use client";

import { useState, useTransition } from "react";
import { reminderReplyAction } from "@/app/r/actions";
import {
  type ReplyState,
  type ReplyWhat,
  replyNoun,
  replyResultText,
} from "@/lib/messages/reply";

/**
 * «Confirmo que vou» / «Não posso ir» (com um segundo passo para desmarcar).
 * Precisa de um clique: alguns programas de email abrem os links sozinhos.
 */
export function ReminderReplyButtons({
  code,
  what,
  warning,
}: {
  code: string;
  what: ReplyWhat;
  warning: string;
}) {
  const [result, setResult] = useState<ReplyState | null>(null);
  const [asking, setAsking] = useState(false);
  const [pending, start] = useTransition();

  const send = (action: "confirm" | "cancel") =>
    start(async () => setResult(await reminderReplyAction(code, action)));

  if (result)
    return (
      <p
        role="status"
        data-testid="reply-result"
        className="shadow-card rounded-[22px] bg-white p-5 text-lg"
      >
        {replyResultText(result, what)}
      </p>
    );

  if (asking)
    return (
      <div
        className="shadow-card flex flex-col gap-4 rounded-[22px] bg-white p-5"
        data-testid="reply-cancel-confirm"
      >
        <p className="text-lg font-semibold text-[#083050]">
          Desmarcar esta {replyNoun(what)}?
        </p>
        <p className="text-[#5b6b7a]">{warning}</p>
        <div className="flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            disabled={pending}
            onClick={() => send("cancel")}
            className="h-12 rounded-xl bg-[#8a1c1c] px-5 font-semibold text-white disabled:opacity-60 sm:flex-1"
          >
            Sim, desmarcar
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => setAsking(false)}
            className="h-12 rounded-xl bg-[#f1f4f8] px-5 font-semibold text-[#083050] sm:flex-1"
          >
            Não, voltar
          </button>
        </div>
      </div>
    );

  return (
    <div className="flex flex-col gap-3 sm:flex-row">
      <button
        type="button"
        disabled={pending}
        onClick={() => send("confirm")}
        className="h-12 rounded-xl bg-[#083050] px-5 font-semibold text-white disabled:opacity-60 sm:flex-1"
      >
        Confirmo que vou
      </button>
      <button
        type="button"
        disabled={pending}
        onClick={() => setAsking(true)}
        className="h-12 rounded-xl bg-[#f1f4f8] px-5 font-semibold text-[#083050] sm:flex-1"
      >
        Não posso ir
      </button>
    </div>
  );
}
