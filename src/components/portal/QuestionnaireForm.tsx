"use client";

import Link from "next/link";
import { useId, useState, useTransition } from "react";
import { submitQuestionnaireAction } from "@/app/cliente/questionnaire-actions";
import { Question } from "@/components/clinical/Question";
import type { Answer, TemplateField } from "@/lib/clinical/types";

/** Questionário antes da consulta (o cliente responde no telemóvel ou computador). */
export function QuestionnaireForm({
  appointmentId,
  fields,
  initial,
  locked,
}: {
  appointmentId: string;
  fields: TemplateField[];
  initial: Record<string, Answer>;
  locked: boolean;
}) {
  const uid = useId();
  const [answers, setAnswers] = useState(initial);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  if (msg?.ok)
    return (
      <div
        role="status"
        className="flex flex-col gap-3 rounded-2xl bg-[#e8f4ee] p-5 text-[#1f5139]"
      >
        <p className="text-lg font-semibold">{msg.text}</p>
        <Link href="/cliente" className="font-semibold underline">
          Voltar às minhas marcações
        </Link>
      </div>
    );

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        setMsg(null);
        start(async () => {
          const r = await submitQuestionnaireAction(appointmentId, answers);
          setMsg({ ok: r.ok, text: r.message });
        });
      }}
    >
      <fieldset disabled={locked} className="flex flex-col gap-4">
        {fields.map((f) => (
          <Question
            key={f.id}
            uid={uid}
            field={f}
            value={answers[f.id]}
            onChange={(v) =>
              setAnswers((s) => {
                const next = { ...s };
                if (v === undefined) delete next[f.id];
                else next[f.id] = v;
                return next;
              })
            }
          />
        ))}
      </fieldset>
      {msg && !msg.ok ? (
        <p
          role="alert"
          className="rounded-xl bg-[#fdecec] p-3 text-sm text-[#8a1c1c]"
        >
          {msg.text}
        </p>
      ) : null}
      {!locked ? (
        <button
          type="submit"
          disabled={pending}
          className="h-12 rounded-xl bg-[#083050] font-semibold text-white disabled:opacity-60"
        >
          Enviar respostas
        </button>
      ) : null}
      <p className="text-muted text-xs">
        As respostas só são vistas pelos profissionais que o acompanham e ficam
        na sua ficha clínica.
      </p>
    </form>
  );
}
