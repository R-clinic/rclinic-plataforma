"use client";

import { formatDateKey } from "@/lib/time/format";
import { useCallback, useEffect, useState, useTransition } from "react";
import {
  loadAppointmentBilling,
  setAppointmentPack,
} from "@/app/(equipa)/caixa/actions";
import type { AppointmentBilling } from "@/lib/billing/queries";
import { formatEuros } from "@/lib/money";
import { METHOD_LABEL, type PaymentMethod } from "@/lib/pilates/labels";
import { InvoiceBadge } from "./InvoiceBadge";
import { PaymentForm } from "./PaymentForm";

const day = formatDateKey;

/** Pagamento na janela da marcação: pagar, usar uma sessão de um pack, dívida. */
export function AppointmentPayment({
  appointmentId,
  clientId,
  cancelled,
  onChanged,
  onCheckout,
}: {
  appointmentId: string;
  clientId: string;
  cancelled: boolean;
  onChanged: () => void;
  /** Abre a Caixa (venda rápida) com esta marcação. */
  onCheckout?: () => void;
}) {
  const [b, setB] = useState<AppointmentBilling | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const reload = useCallback(
    () =>
      loadAppointmentBilling(appointmentId).then((r) => {
        setB(r);
      }),
    [appointmentId],
  );
  useEffect(() => {
    let live = true;
    loadAppointmentBilling(appointmentId).then((r) => live && setB(r));
    return () => {
      live = false;
    };
  }, [appointmentId]);

  if (!b) return null;
  const due = Math.max(b.price_cents - b.paid_cents, 0);
  const pack = b.packs.find((p) => p.id === b.client_pack_id);
  const otherDebt = b.client_debt_cents - (b.client_pack_id ? 0 : due);

  function applyPack(id: string | null) {
    setMsg(null);
    start(async () => {
      const r = await setAppointmentPack(appointmentId, id);
      setMsg({ ok: r.ok, text: r.message });
      if (r.ok) {
        await reload();
        onChanged();
      }
    });
  }

  return (
    <section
      aria-label="Pagamento"
      className="flex flex-col gap-2 rounded-xl border border-[#ece9e2] p-3 text-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Pagamento</h3>
        {onCheckout && !cancelled && !b.client_pack_id && due > 0 ? (
          <button
            type="button"
            onClick={onCheckout}
            className="h-10 rounded-[10px] bg-[#083050] px-4 text-sm font-bold text-white shadow-[0_6px_14px_rgba(8,48,80,0.22)]"
          >
            Caixa — pagar e faturar
          </button>
        ) : null}
      </div>
      <p data-testid="appt-payment-status">
        {b.client_pack_id
          ? `Paga com o pack «${pack?.name ?? "pack"}»${pack ? ` (restam ${pack.remaining})` : ""}.`
          : b.price_cents === 0
            ? "Sem valor a pagar."
            : due === 0
              ? `Paga (${formatEuros(b.paid_cents)}).`
              : b.paid_cents > 0
                ? `Pago ${formatEuros(b.paid_cents)}; falta ${formatEuros(due)}.`
                : `Por pagar: ${formatEuros(due)}.`}
      </p>
      {b.payments.length ? (
        <ul className="flex flex-col gap-1">
          {b.payments.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-2">
              <span className={p.voided ? "line-through" : ""}>
                {formatEuros(p.amount_cents)} ·{" "}
                {METHOD_LABEL[p.method as PaymentMethod] ?? p.method} ·{" "}
                {day(p.paid_on)}
              </span>
              <InvoiceBadge state={p.state} />
            </li>
          ))}
        </ul>
      ) : null}
      {!cancelled && b.client_pack_id ? (
        <button
          type="button"
          disabled={pending}
          className="self-start text-xs font-semibold text-[#083050] underline"
          onClick={() => applyPack(null)}
        >
          Devolver a sessão ao pack
        </button>
      ) : null}
      {!cancelled && !b.client_pack_id && b.paid_cents === 0 && b.packs.length
        ? b.packs.map((p) => (
            <button
              key={p.id}
              type="button"
              disabled={pending}
              className="h-10 self-start rounded-lg border border-[#083050] bg-white px-3 text-sm font-semibold text-[#083050]"
              onClick={() => applyPack(p.id)}
            >
              Usar o pack «{p.name}» (restam {p.remaining}
              {p.expires_on ? `, até ${day(p.expires_on)}` : ""})
            </button>
          ))
        : null}
      {!cancelled && !b.client_pack_id && due > 0 ? (
        <PaymentForm
          clientId={clientId}
          kind="appointment"
          appointmentId={appointmentId}
          defaultCents={due}
          onDone={(m) => {
            setMsg({ ok: true, text: m });
            void reload();
            onChanged();
          }}
        />
      ) : null}
      {otherDebt > 0 ? (
        <p className="rounded-lg bg-[#fff4dd] p-2 text-xs text-[#5c3a00]">
          O cliente deve mais {formatEuros(otherDebt)} (ver a conta na ficha do
          cliente).
        </p>
      ) : null}
      {msg ? (
        <p
          role={msg.ok ? "status" : "alert"}
          className={msg.ok ? "text-[#1f5139]" : "text-[#8a1c1c]"}
        >
          {msg.text}
        </p>
      ) : null}
    </section>
  );
}
