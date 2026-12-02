"use client";

import { useId, useState } from "react";
import {
  sendMessagesNow,
  sendTestMessage,
} from "@/app/(equipa)/definicoes/mensagens/actions";
import {
  btnSecondary,
  inputCls,
  SaveMessage,
  useSave,
} from "@/components/settings/useSave";

/** "Enviar agora" e mensagem de teste. */
export function MessageTools() {
  const now = useSave();
  const test = useSave();
  const [channel, setChannel] = useState<"sms" | "email">("sms");
  const [to, setTo] = useState("");
  const id = useId();
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <button
          type="button"
          disabled={now.pending}
          className={`${btnSecondary} self-start`}
          onClick={() => now.run(sendMessagesNow)}
        >
          Enviar agora
        </button>
        <p className="text-muted text-sm">
          Faz já o que a tarefa automática faz de 5 em 5 minutos: prepara os
          lembretes que já devem sair e envia o que estiver à espera.
        </p>
        <SaveMessage msg={now.msg} testId="messages-now-result" />
      </div>
      <form
        aria-label="Mensagem de teste"
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          test.run(() => sendTestMessage(channel, to));
        }}
      >
        <label className="flex flex-col gap-1 text-sm" htmlFor={`${id}-ch`}>
          <span className="font-semibold">Teste por</span>
          <select
            id={`${id}-ch`}
            className={`${inputCls} w-28`}
            value={channel}
            onChange={(e) =>
              setChannel(e.target.value === "email" ? "email" : "sms")
            }
          >
            <option value="sms">SMS</option>
            <option value="email">Email</option>
          </select>
        </label>
        <label
          className="flex min-w-48 flex-1 flex-col gap-1 text-sm"
          htmlFor={`${id}-to`}
        >
          <span className="font-semibold">
            {channel === "sms" ? "Telemóvel" : "Email"}
          </span>
          <input
            id={`${id}-to`}
            className={inputCls}
            inputMode={channel === "sms" ? "tel" : "email"}
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </label>
        <button type="submit" disabled={test.pending} className={btnSecondary}>
          Enviar teste
        </button>
      </form>
      <SaveMessage msg={test.msg} testId="messages-test-result" />
    </div>
  );
}
