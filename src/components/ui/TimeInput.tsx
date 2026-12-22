"use client";

import { useState, type InputHTMLAttributes } from "react";
import { parseTimeText } from "@/lib/time/time-text";

type Props = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "type" | "value" | "defaultValue" | "onChange" | "name"
> & {
  /** "HH:MM" (controlado). */
  value?: string;
  /** "HH:MM" (formulário sem estado). */
  defaultValue?: string;
  /** Recebe sempre uma hora válida "HH:MM" (24 h). */
  onChange?: (value: string) => void;
  /** Com nome, envia "HH:MM" num campo escondido (formulários do servidor). */
  name?: string;
};

/**
 * Campo de hora sempre em 24 h, igual em qualquer computador (o campo de hora do
 * navegador segue a língua do computador e pode mostrar AM/PM). Escreve-se
 * "9", "930" ou "9:30"; ao sair do campo fica "09:30".
 */
export function TimeInput({
  value,
  defaultValue,
  onChange,
  name,
  className,
  onBlur,
  ...rest
}: Props) {
  const [draft, setDraft] = useState(value ?? defaultValue ?? "");
  const [shown, setShown] = useState(value);
  // O valor mudou por fora (ex.: «Próxima vaga»): mostra-o.
  if (value !== undefined && value !== shown) {
    setShown(value);
    if (parseTimeText(draft) !== value) setDraft(value);
  }
  const parsed = parseTimeText(draft);
  const invalid = draft.trim() !== "" && parsed === null;

  return (
    <>
      <input
        {...rest}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder={rest.placeholder ?? "hh:mm"}
        maxLength={6}
        aria-invalid={invalid || undefined}
        className={`${className ?? ""} tabular-nums aria-invalid:ring-2 aria-invalid:ring-[#a3352b]`}
        value={draft}
        onChange={(e) => {
          const text = e.target.value.replace(/[^\d:h.,]/gi, "");
          setDraft(text);
          const ok = parseTimeText(text);
          // Só avisa quando já é uma hora completa ("9:3" ainda não é).
          if (ok && /^\d{1,2}[:h.,]\d{2}$|^\d{4}$/i.test(text)) onChange?.(ok);
        }}
        onBlur={(e) => {
          if (parsed) {
            setDraft(parsed);
            onChange?.(parsed);
          }
          onBlur?.(e);
        }}
      />
      {name ? <input type="hidden" name={name} value={parsed ?? ""} /> : null}
    </>
  );
}
