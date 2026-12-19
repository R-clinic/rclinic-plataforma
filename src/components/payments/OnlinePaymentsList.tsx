"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { onlineReviewedAction } from "@/app/(equipa)/caixa/online-actions";
import { formatEuros } from "@/lib/money";
import type { StaffOnlinePayment } from "@/lib/payments/queries";
import { METHOD_NAME, STATUS_NAME } from "@/lib/payments/rules";
import { formatShortDateTime } from "@/lib/time/format";

/** Caixa → Pagamentos online: tentativas, pagos, à espera e os que precisam de revisão. */
export function OnlinePaymentsList({
  rows,
  readOnly,
}: {
  rows: StaffOnlinePayment[];
  readOnly: boolean;
}) {
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  if (rows.length === 0)
    return (
      <p className="px-5 py-8 text-center text-sm text-[#5b6b7a]">
        Nenhum pagamento online neste período.
      </p>
    );
  return (
    <div className="flex flex-col">
      {msg ? (
        <p
          role="status"
          className="mx-5 mt-3 rounded-xl bg-[#e8f4ee] p-3 text-sm text-[#1f5139]"
        >
          {msg}
        </p>
      ) : null}
      <ul aria-label="Pagamentos online">
        {rows.map((p) => (
          <li
            key={p.id}
            data-testid="online-payment"
            className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[#f1eee8] px-5 py-3 text-sm first:border-0"
          >
            <span className="w-28 text-[#5b6b7a]">
              {formatShortDateTime(p.createdAt)}
            </span>
            <Link
              href={`/clientes/${p.clientId}?separador=conta`}
              className="min-w-40 flex-1 font-semibold text-[#083050] hover:underline"
            >
              {p.clientName}
            </Link>
            <span className="text-[#4a5b6b]">
              {METHOD_NAME[p.method]}
              {p.fromRequest ? " · pedido por email" : ""}
            </span>
            <strong className="w-24 text-right">
              {formatEuros(p.amountCents)}
            </strong>
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-semibold ${p.status === "paid" ? "bg-[#e4f1ea] text-[#1f6b45]" : p.status === "pending" ? "bg-[#fbf3e3] text-[#7a5310]" : "bg-[#f1f4f8] text-[#4a5b6b]"}`}
            >
              {STATUS_NAME[p.status]}
            </span>
            {p.needsReview ? (
              <span className="flex w-full flex-wrap items-center gap-2 rounded-xl bg-[#fdecec] px-3 py-2 text-[#8a1c1c]">
                <span className="flex-1">
                  <strong>Para rever:</strong> {p.reviewNote} O valor ficou como
                  «Outro» na conta do cliente (devolver ou acertar).
                </span>
                {!readOnly ? (
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() =>
                      startTransition(async () => {
                        const r = await onlineReviewedAction(p.id);
                        setMsg(r.message);
                      })
                    }
                    className="h-9 rounded-lg bg-white px-3 text-xs font-semibold text-[#8a1c1c]"
                  >
                    Já revi
                  </button>
                ) : null}
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
