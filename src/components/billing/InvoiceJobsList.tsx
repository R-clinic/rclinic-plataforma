"use client";

import { useState, useTransition } from "react";
import {
  cancelInvoiceJob,
  retryInvoiceJob,
} from "@/app/(equipa)/caixa/actions";
import { INVOICE_JOB_LABEL } from "@/lib/billing/labels";
import { formatEuros } from "@/lib/money";
import { formatDateTime } from "@/lib/time/format";

export type InvoiceJobRow = {
  id: string;
  status: string;
  total_cents: number;
  nif: string | null;
  number: string | null;
  error: string | null;
  email_error: string | null;
  emailed_at: string | null;
  source: string;
  created_at: string;
  client_name: string;
};

const TONE: Record<string, string> = {
  issued: "bg-[#e8f4ee] text-[#1f5139]",
  failed: "bg-[#fbe9e7] text-[#8a1c1c]",
  test: "bg-[#fbf3e2] text-[#5c3a00]",
};

/** Registo das emissões no Moloni (últimas 30), com «Tentar outra vez» e «Cancelar». */
export function InvoiceJobsList({
  rows,
  canEdit,
}: {
  rows: InvoiceJobRow[];
  canEdit: boolean;
}) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  if (!rows.length)
    return <p className="text-sm text-[#5b6b7a]">Ainda não há emissões.</p>;
  return (
    <div className="flex flex-col gap-3">
      {msg ? (
        <p
          role={msg.ok ? "status" : "alert"}
          className={`rounded-xl p-3 text-sm ${msg.ok ? "bg-[#e8f4ee] text-[#1f5139]" : "bg-[#fdecec] text-[#8a1c1c]"}`}
        >
          {msg.text}
        </p>
      ) : null}
      <ul
        aria-label="Emissões no Moloni"
        className="shadow-card divide-y divide-[#f1efe9] rounded-[22px] bg-white"
      >
        {rows.map((j) => (
          <li
            key={j.id}
            data-testid="invoice-job-row"
            className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 text-sm"
          >
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-bold ${TONE[j.status] ?? "bg-[#f1f4f8] text-[#33475a]"}`}
            >
              {INVOICE_JOB_LABEL[j.status] ?? j.status}
            </span>
            <span className="font-semibold">{j.client_name}</span>
            <span>{formatEuros(j.total_cents)}</span>
            <span className="text-[#5b6b7a]">
              {j.nif ? `NIF ${j.nif}` : "Consumidor final"} ·{" "}
              {j.source === "auto" ? "automática" : "pedida na Caixa"} ·{" "}
              {formatDateTime(j.created_at)}
            </span>
            {j.number ? (
              <span className="font-semibold">{j.number}</span>
            ) : null}
            {j.status === "issued" && j.emailed_at ? (
              <span className="text-xs text-[#1f5139]">enviada por email</span>
            ) : null}
            {j.error ? (
              <span className="w-full text-xs text-[#8a1c1c]">{j.error}</span>
            ) : null}
            {j.email_error ? (
              <span className="w-full text-xs text-[#8a1c1c]">
                Email não enviado: {j.email_error}
              </span>
            ) : null}
            {canEdit && (j.status === "failed" || j.status === "test") ? (
              <span className="ml-auto flex gap-2">
                <button
                  type="button"
                  disabled={pending}
                  className="h-8 rounded-[9px] bg-[#f1f4f8] px-3 text-[13px] font-bold text-[#083050]"
                  onClick={() =>
                    start(async () => {
                      const r = await retryInvoiceJob(j.id);
                      setMsg({ ok: r.ok, text: r.message });
                    })
                  }
                >
                  Tentar outra vez
                </button>
                <button
                  type="button"
                  disabled={pending}
                  className="h-8 rounded-[9px] px-2.5 text-[13px] font-semibold text-[#4a5b6b] hover:bg-[#f6f5f1]"
                  onClick={() =>
                    start(async () => {
                      const r = await cancelInvoiceJob(
                        j.id,
                        "Cancelada nas definições",
                      );
                      setMsg({ ok: r.ok, text: r.message });
                    })
                  }
                >
                  Cancelar
                </button>
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
