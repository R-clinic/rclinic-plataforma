"use client";

import { useActionState } from "react";
import type { SendState } from "@/app/(equipa)/agenda/declaracao/actions";

/**
 * «Enviar por email»: manda o documento em PDF para o email da ficha do cliente.
 * Dentro de um formulário (presença) envia os campos que estão escritos.
 */
export function SendEmailButton({
  action,
  inForm = false,
}: {
  action: (prev: SendState, form: FormData) => Promise<SendState>;
  /** O botão está dentro do formulário da página (usa os campos dele). */
  inForm?: boolean;
}) {
  const [state, run, pending] = useActionState(action, null);
  const button = (
    <button
      type="submit"
      formAction={inForm ? run : undefined}
      disabled={pending}
      data-testid="send-document-email"
      className="h-11 rounded-xl bg-[#f1f4f8] px-5 font-semibold text-[#083050] disabled:opacity-60 print:hidden"
    >
      {pending ? "A enviar…" : "Enviar por email"}
    </button>
  );
  const message = state ? (
    <p
      role={state.ok ? "status" : "alert"}
      data-testid="send-document-email-result"
      className={`basis-full rounded-xl p-3 text-sm print:hidden ${
        state.ok ? "bg-[#e8f3ec] text-[#1d5b34]" : "bg-[#fdecec] text-[#8a1c1c]"
      }`}
    >
      {state.message}
    </p>
  ) : null;
  if (inForm)
    return (
      <>
        {button}
        {message}
      </>
    );
  return (
    <form action={run} className="contents">
      {button}
      {message}
    </form>
  );
}
