"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { formatEuros } from "@/lib/money";
import {
  formatReference,
  METHOD_NAME,
  STATUS_NAME,
  type OnlinePayment,
} from "@/lib/payments/rules";
import { formatDateTime } from "@/lib/time/format";

const card =
  "shadow-card flex flex-col gap-3 rounded-[22px] bg-white p-4 sm:p-5";

/**
 * Estado de um pagamento online: à espera do MB WAY (atualiza sozinho), dados da
 * referência Multibanco, pago ou expirado. Em modo de teste mostra o botão para
 * simular que o dinheiro entrou.
 */
export function PaymentStatus({
  payment,
  testMode,
  simulate,
}: {
  payment: OnlinePayment;
  testMode: boolean;
  simulate: () => Promise<{ ok: boolean; message: string }>;
}) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const waiting = payment.status === "pending";

  // À espera: volta a ler de 5 em 5 segundos (o aviso da empresa chega ao servidor).
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(t);
  }, [waiting, router]);

  return (
    <section
      aria-label="Pagamento"
      className={card}
      data-testid="payment-status"
      data-status={payment.status}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-[#083050]">
          {METHOD_NAME[payment.method]} · {formatEuros(payment.amountCents)}
        </h2>
        <span
          className={`rounded-full px-3 py-1 text-sm font-semibold ${payment.status === "paid" ? "bg-[#e4f1ea] text-[#1f6b45]" : waiting ? "bg-[#fbf3e3] text-[#7a5310]" : "bg-[#f1f4f8] text-[#4a5b6b]"}`}
        >
          {STATUS_NAME[payment.status]}
        </span>
      </div>

      {payment.status === "paid" ? (
        <p>
          Obrigado! O pagamento foi recebido
          {payment.paidAt ? ` a ${formatDateTime(payment.paidAt)}` : ""}. A
          fatura-recibo segue para o seu email.
        </p>
      ) : null}

      {waiting && payment.method === "mbway" ? (
        <div className="rounded-[14px] bg-[#fffaf1] p-3">
          <p className="font-semibold text-[#083050]">
            A aguardar confirmação…
          </p>
          <p className="text-sm text-[#5b6b7a]">
            Abra a app MB WAY
            {payment.phoneHint
              ? ` no telemóvel acabado em ${payment.phoneHint}`
              : ""}{" "}
            e aceite o pedido de {formatEuros(payment.amountCents)}. Tem poucos
            minutos; esta página atualiza sozinha.
          </p>
        </div>
      ) : null}

      {waiting && payment.method === "mb_reference" ? (
        <dl className="grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-2">
          <dt className="text-sm text-[#5b6b7a]">Entidade</dt>
          <dd
            className="text-xl font-bold tracking-wider text-[#083050]"
            data-testid="mb-entity"
          >
            {payment.entity ?? "—"}
          </dd>
          <dt className="text-sm text-[#5b6b7a]">Referência</dt>
          <dd
            className="text-xl font-bold tracking-wider text-[#083050]"
            data-testid="mb-reference"
          >
            {formatReference(payment.reference) || "—"}
          </dd>
          <dt className="text-sm text-[#5b6b7a]">Valor</dt>
          <dd className="text-xl font-bold text-[#083050]">
            {formatEuros(payment.amountCents)}
          </dd>
          <dt className="text-sm text-[#5b6b7a]">Pagar até</dt>
          <dd>{formatDateTime(payment.expiresAt)}</dd>
        </dl>
      ) : null}

      {payment.status === "expired" || payment.status === "failed" ? (
        <p>
          Este pagamento já não está válido. Pode começar outro ou pagar na
          receção.
        </p>
      ) : null}

      {payment.lines.length > 0 ? (
        <ul className="flex flex-col text-sm">
          {payment.lines.map((l, i) => (
            <li
              key={i}
              className="flex justify-between gap-3 border-t border-[#f1eee8] py-2"
            >
              <span>{l.label}</span>
              <span>{formatEuros(l.amountCents)}</span>
            </li>
          ))}
        </ul>
      ) : null}

      {waiting && testMode ? (
        <div className="flex flex-col gap-2 rounded-[14px] bg-[#f1f4f8] p-3 text-sm">
          <p>
            <strong>Modo de teste:</strong> ainda não há empresa de pagamentos
            ligada, por isso nada é cobrado
            {payment.method === "mb_reference"
              ? " e esta referência não serve para pagar"
              : ""}
            .
          </p>
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const r = await simulate();
                setMsg(r.message);
                if (r.ok) router.refresh();
              })
            }
            className="h-11 rounded-xl bg-[#083050] px-4 font-semibold text-white disabled:opacity-60"
          >
            Simular pagamento recebido
          </button>
          {msg ? <p role="status">{msg}</p> : null}
        </div>
      ) : null}
    </section>
  );
}
