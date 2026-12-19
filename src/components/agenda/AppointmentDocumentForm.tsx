"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createAppointmentDocument } from "@/app/(equipa)/agenda/actions";
import { btn, btnPrimary, field } from "@/components/clinical/styles";
import type { AppointmentDocument } from "@/lib/clinical/document-access";
import {
  SESSION_REQUEST_CODES,
  SESSION_REQUEST_DEFAULT,
  UNFIT_DURATIONS,
  sessionRequestDraft,
  unfitnessDraft,
  unfitnessUntil,
  type UnfitDuration,
} from "@/lib/clinical/documents";

/**
 * Formulário da declaração de inaptidão / pedido de sessões a partir da marcação
 * (sem dados da ficha clínica). O texto escreve-se sozinho até ser mudado à mão.
 */
export function AppointmentDocumentForm(p: {
  appointmentId: string;
  kind: AppointmentDocument;
  title: string;
  clientName: string;
  clientSex: string | null;
  disciplineName: string;
  day: string;
  needsReason: boolean;
  insurances: { name: string; memberNumber: string | null }[];
}) {
  const uid = useId();
  const router = useRouter();
  const [title, setTitle] = useState(p.title);
  const [from, setFrom] = useState(p.day);
  const [to, setTo] = useState("");
  const [duration, setDuration] = useState<UnfitDuration | "">("");
  const [activity, setActivity] = useState("");
  const [sessions, setSessions] = useState(String(SESSION_REQUEST_DEFAULT));
  const [symptoms, setSymptoms] = useState("");
  const [insuranceIdx, setInsuranceIdx] = useState(
    p.insurances.length ? "0" : "",
  );
  const [reason, setReason] = useState("");
  const [edited, setEdited] = useState(false);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const sex =
    p.clientSex === "female" || p.clientSex === "male" ? p.clientSex : null;
  const text = edited
    ? body
    : p.kind === "unfitness"
      ? unfitnessDraft({
          clientName: p.clientName,
          disciplineName: p.disciplineName,
          from,
          to,
          activity,
        })
      : sessionRequestDraft({
          clientName: p.clientName,
          clientSex: sex,
          sessions: Number(sessions) || SESSION_REQUEST_DEFAULT,
          reason: symptoms,
          insurance:
            insuranceIdx === ""
              ? null
              : (p.insurances[Number(insuranceIdx)] ?? null),
        });

  return (
    <form
      aria-label="Novo documento"
      className="shadow-card flex flex-col gap-3 rounded-[22px] bg-white p-5"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const r = await createAppointmentDocument({
            appointmentId: p.appointmentId,
            kind: p.kind,
            title,
            body: text,
            periodFrom: from,
            periodTo: to,
            reason,
          });
          if (r.ok)
            router.push(`/clientes/${r.clientId}/clinica/documento/${r.id}`);
          else setError(r.message);
        });
      }}
    >
      {p.kind === "unfitness" ? (
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-sm font-semibold">
            De
            <input
              type="date"
              className={field}
              value={from}
              onChange={(e) => {
                const v = e.target.value;
                setFrom(v);
                if (v && duration) setTo(unfitnessUntil(v, duration));
              }}
            />
          </label>
          <div
            role="radiogroup"
            aria-label="Duração"
            className="flex flex-wrap gap-1.5"
          >
            {UNFIT_DURATIONS.map((d) => (
              <button
                key={d.key}
                type="button"
                role="radio"
                aria-checked={duration === d.key}
                disabled={!from}
                onClick={() => {
                  setDuration(d.key);
                  if (from) setTo(unfitnessUntil(from, d.key));
                }}
                className={`min-h-11 rounded-xl px-3 text-sm font-semibold ${
                  duration === d.key
                    ? "bg-[#083050] text-white"
                    : "bg-[#f1f4f8] text-[#083050]"
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Até
            <input
              type="date"
              className={field}
              value={to}
              onChange={(e) => {
                setTo(e.target.value);
                setDuration("");
              }}
            />
          </label>
          <label className="flex min-w-[14rem] flex-1 flex-col gap-1 text-sm font-semibold">
            Atividade a suspender
            <input
              className={field}
              placeholder="Ex.: educação física"
              value={activity}
              onChange={(e) => setActivity(e.target.value)}
            />
          </label>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-sm font-semibold">
              N.º de sessões
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={99}
                className={`${field} w-28`}
                value={sessions}
                onChange={(e) => setSessions(e.target.value)}
              />
            </label>
            <label className="flex min-w-[14rem] flex-1 flex-col gap-1 text-sm font-semibold">
              Sintomatologia referente a
              <input
                className={field}
                placeholder="Ex.: uma lombalgia"
                value={symptoms}
                onChange={(e) => setSymptoms(e.target.value)}
              />
            </label>
          </div>
          {p.insurances.length ? (
            <label className="flex flex-col gap-1 text-sm font-semibold">
              Seguro ou subsistema
              <select
                className={field}
                value={insuranceIdx}
                onChange={(e) => setInsuranceIdx(e.target.value)}
              >
                <option value="">Nenhum (não pôr no pedido)</option>
                {p.insurances.map((i, n) => (
                  <option key={n} value={String(n)}>
                    {i.name}
                    {i.memberNumber ? ` — n.º ${i.memberNumber}` : ""}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <p className="text-sm text-[#33475a]">
            Códigos (vão sempre no pedido):{" "}
            {SESSION_REQUEST_CODES.map((c) => c.code).join(", ")}.
          </p>
        </div>
      )}
      <label className="flex flex-col gap-1 text-sm font-semibold">
        Título
        <input
          className={field}
          maxLength={120}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>
      <div className="flex flex-col gap-1 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor={`${uid}-body`} className="font-semibold">
            Texto
          </label>
          {edited ? (
            <button
              type="button"
              className={btn}
              onClick={() => setEdited(false)}
            >
              Repor o texto automático
            </button>
          ) : null}
        </div>
        <textarea
          id={`${uid}-body`}
          rows={9}
          maxLength={20000}
          className="rounded-xl border-0 bg-[#f6f5f1] p-3 shadow-[inset_0_0_0_1px_#e6e2d9]"
          value={text}
          onChange={(e) => {
            setEdited(true);
            setBody(e.target.value);
          }}
        />
      </div>
      {p.needsReason ? (
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Motivo (não acompanhas este utente; fica registado)
          <input
            className={field}
            maxLength={300}
            placeholder="Ex.: substituição da colega na sessão de hoje"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </label>
      ) : null}
      {error ? (
        <p
          role="alert"
          className="rounded-xl bg-[#fdecec] p-3 text-sm text-[#8a1c1c]"
        >
          {error}
        </p>
      ) : null}
      <div>
        <button type="submit" className={btnPrimary} disabled={pending}>
          Emitir e imprimir
        </button>
      </div>
      <p className="text-xs text-[#5b6b7a]">
        O documento sai com o teu nome e o carimbo da clínica. Depois de emitido
        não se altera, e fica registado quem o emitiu.
      </p>
    </form>
  );
}
