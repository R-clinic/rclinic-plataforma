"use client";

import { useState } from "react";
import {
  INVOICE_WARN_BUSINESS_DAYS,
  businessDaysSince,
} from "@/lib/billing/cash";
import type { BillingPayment } from "@/lib/billing/queries";
import { PaymentRow } from "./ClientAccountPanel";

/** Pagamentos por faturar (todos) e os do período, com ações. */
export function CashPending({
  pending,
  payments,
  today,
  readOnly,
}: {
  pending: BillingPayment[];
  payments: BillingPayment[];
  today: string;
  readOnly: boolean;
}) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const late = pending.filter(
    (p) => businessDaysSince(p.paid_on, today) >= INVOICE_WARN_BUSINESS_DAYS,
  ).length;
  return (
    <>
      {msg ? (
        <p
          role={msg.ok ? "status" : "alert"}
          data-testid="cash-result"
          className={`rounded-xl p-3 text-sm ${msg.ok ? "bg-[#e8f4ee] text-[#1f5139]" : "bg-[#fdecec] text-[#8a1c1c]"}`}
        >
          {msg.text}
        </p>
      ) : null}
      <section aria-labelledby="pending-title" className="flex flex-col gap-2">
        <h2 id="pending-title" className="text-lg font-semibold">
          Por faturar ({pending.length})
        </h2>
        {late ? (
          <p className="rounded-xl bg-[#fff4dd] p-3 text-sm text-[#5c3a00]">
            {late} pagamento{late === 1 ? "" : "s"} há{" "}
            {INVOICE_WARN_BUSINESS_DAYS} ou mais dias úteis sem fatura. Emite a
            fatura-recibo e regista o número.
          </p>
        ) : null}
        {pending.length ? (
          <ul
            aria-label="Pagamentos por faturar"
            className="divide-y divide-[#e3e7ec] rounded-xl border border-[#e3e7ec] bg-white"
          >
            {pending.map((p) => (
              <PaymentRow
                key={p.id}
                p={p}
                defaultNif={null}
                showClient
                readOnly={readOnly}
                onMsg={setMsg}
              />
            ))}
          </ul>
        ) : (
          <p className="text-muted text-sm">Nada por faturar.</p>
        )}
      </section>
      <section aria-labelledby="period-title" className="flex flex-col gap-2">
        <h2 id="period-title" className="text-lg font-semibold">
          Pagamentos do período
        </h2>
        {payments.length ? (
          <ul
            aria-label="Pagamentos do período"
            className="divide-y divide-[#e3e7ec] rounded-xl border border-[#e3e7ec] bg-white"
          >
            {payments.map((p) => (
              <PaymentRow
                key={p.id}
                p={p}
                defaultNif={null}
                showClient
                readOnly={readOnly}
                onMsg={setMsg}
              />
            ))}
          </ul>
        ) : (
          <p className="text-muted text-sm">Sem pagamentos neste período.</p>
        )}
      </section>
    </>
  );
}
