"use client";

import { useState, useTransition } from "react";
import {
  cancelPaymentRequestAction,
  createPaymentRequestAction,
} from "@/app/(equipa)/caixa/online-actions";
import { formatEuros } from "@/lib/money";
import type { StaffPayables } from "@/lib/payments/queries";
import { totalOf } from "@/lib/payments/rules";
import { formatDate, formatDateTime } from "@/lib/time/format";

const REQUEST_STATUS: Record<string, { label: string; cls: string }> = {
  open: { label: "À espera", cls: "bg-[#fbf3e3] text-[#7a5310]" },
  paid: { label: "Pago online", cls: "bg-[#e4f1ea] text-[#1f6b45]" },
  cancelled: { label: "Anulado", cls: "bg-[#f1f4f8] text-[#4a5b6b]" },
  expired: { label: "Expirou", cls: "bg-[#f1f4f8] text-[#4a5b6b]" },
};

const EMAIL_STATUS: Record<string, string> = {
  sent: "email enviado",
  test: "email em modo de teste",
  failed: "o email falhou",
  no_email: "sem email na ficha",
};

/** Ficha do cliente (Conta): pedir um pagamento por email e ver os pedidos feitos. */
export function PaymentRequestPanel({
  clientId,
  data,
}: {
  clientId: string;
  data: StaffPayables;
}) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const total = totalOf(data.lines, picked);

  if (!data.enabled && data.requests.length === 0) return null;

  return (
    <section
      aria-labelledby="pay-request-title"
      className="shadow-card flex flex-col gap-3 rounded-[22px] bg-white p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="pay-request-title" className="text-lg font-semibold">
          Pagamento online
        </h2>
        {data.enabled && data.lines.length > 0 && !open ? (
          <button
            type="button"
            onClick={() => {
              setOpen(true);
              setMsg(null);
              setPicked(new Set(data.lines.map((l) => l.key)));
            }}
            className="h-10 rounded-[10px] bg-[#f1f4f8] px-3 text-sm font-semibold text-[#083050]"
          >
            Pedir pagamento por email
          </button>
        ) : null}
      </div>

      {open ? (
        <div className="flex flex-col gap-2 rounded-[14px] bg-[#f6f5f1] p-3">
          <p className="text-sm text-[#4a5b6b]">
            O cliente recebe um email com um link para pagar por MB WAY ou
            referência Multibanco. O email e o link só mostram o valor.
          </p>
          {!data.hasEmail ? (
            <p role="alert" className="text-sm font-semibold text-[#8a1c1c]">
              O cliente não tem email na ficha: o pedido fica criado mas não é
              enviado.
            </p>
          ) : null}
          <ul className="flex flex-col">
            {data.lines.map((l) => (
              <li key={l.key}>
                <label className="flex min-h-11 items-center gap-3 text-sm">
                  <input
                    type="checkbox"
                    className="size-5 accent-[#083050]"
                    checked={picked.has(l.key)}
                    onChange={() =>
                      setPicked((s) => {
                        const n = new Set(s);
                        if (n.has(l.key)) n.delete(l.key);
                        else n.add(l.key);
                        return n;
                      })
                    }
                  />
                  <span className="flex-1">{l.label}</span>
                  <strong>{formatEuros(l.amountCents)}</strong>
                </label>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={pending || total <= 0}
              onClick={() =>
                startTransition(async () => {
                  const r = await createPaymentRequestAction(clientId, [
                    ...picked,
                  ]);
                  setMsg({ ok: r.ok, text: r.message });
                  if (r.ok) setOpen(false);
                })
              }
              className="h-11 rounded-xl bg-[#083050] px-4 font-semibold text-white disabled:opacity-60"
            >
              {pending ? "A enviar…" : `Enviar pedido de ${formatEuros(total)}`}
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="h-11 rounded-xl px-3 font-semibold text-[#083050]"
            >
              Cancelar
            </button>
          </div>
        </div>
      ) : null}

      {msg ? (
        <p
          role={msg.ok ? "status" : "alert"}
          className={`rounded-xl p-3 text-sm ${msg.ok ? "bg-[#e8f4ee] text-[#1f5139]" : "bg-[#fdecec] text-[#8a1c1c]"}`}
        >
          {msg.text}
        </p>
      ) : null}

      {!data.enabled ? (
        <p className="text-sm text-[#5b6b7a]">
          Os pedidos por email estão desligados (Definições → Pagamentos
          online).
        </p>
      ) : data.lines.length === 0 && !open ? (
        <p className="text-sm text-[#5b6b7a]">Nada por pagar.</p>
      ) : null}

      {data.requests.length > 0 ? (
        <ul aria-label="Pedidos enviados" className="flex flex-col text-sm">
          {data.requests.map((r) => {
            const st = REQUEST_STATUS[r.status];
            return (
              <li
                key={r.id}
                data-testid="payment-request"
                className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[#f1eee8] py-2"
              >
                <strong>{formatEuros(r.amountCents)}</strong>
                <span className="flex-1 text-[#4a5b6b]">
                  {r.labels.join(", ")} · {formatDate(r.createdAt)}
                  {r.emailStatus
                    ? ` · ${EMAIL_STATUS[r.emailStatus] ?? ""}`
                    : ""}
                  {r.status === "open"
                    ? ` · até ${formatDateTime(r.expiresAt)}`
                    : ""}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-semibold ${st.cls}`}
                >
                  {st.label}
                </span>
                {r.status === "open" && cancelling !== r.id ? (
                  <button
                    type="button"
                    onClick={() => {
                      setCancelling(r.id);
                      setReason("");
                    }}
                    className="h-9 rounded-lg px-2 text-xs font-semibold text-[#8a1c1c]"
                  >
                    Anular
                  </button>
                ) : null}
                {cancelling === r.id ? (
                  <span className="flex w-full flex-wrap items-center gap-2">
                    <input
                      aria-label="Motivo para anular o pedido"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Motivo (ex.: pagou na receção)"
                      className="h-10 flex-1 rounded-lg bg-[#f6f5f1] px-3 text-base shadow-[inset_0_0_0_1px_#e6e2d9]"
                    />
                    <button
                      type="button"
                      disabled={pending || reason.trim().length < 3}
                      onClick={() =>
                        startTransition(async () => {
                          const x = await cancelPaymentRequestAction(
                            r.id,
                            reason,
                          );
                          setMsg({ ok: x.ok, text: x.message });
                          if (x.ok) setCancelling(null);
                        })
                      }
                      className="h-10 rounded-lg bg-[#8a1c1c] px-3 text-sm font-semibold text-white disabled:opacity-50"
                    >
                      Anular pedido
                    </button>
                    <button
                      type="button"
                      onClick={() => setCancelling(null)}
                      className="h-10 rounded-lg px-2 text-sm font-semibold text-[#083050]"
                    >
                      Não
                    </button>
                  </span>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
