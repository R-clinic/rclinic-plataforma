"use client";

import { formatDateKey, formatDateTime } from "@/lib/time/format";
import { useId, useState, useTransition } from "react";
import {
  cancelPack,
  extendPack,
  sellPack,
  setPaymentInvoice,
  voidBillingPayment,
  voidPaymentInvoice,
} from "@/app/(equipa)/caixa/actions";
import { PAYMENT_KIND_LABEL, packSummary } from "@/lib/billing/labels";
import { validityLabel, type PackType } from "@/lib/billing/packs";
import type { BillingPayment, ClientAccount } from "@/lib/billing/queries";
import { paymentItemLabel } from "@/lib/pilates/products";
import { formatMonth } from "@/lib/time/lisbon";
import { PayMonthsForm } from "@/components/pilates/PayMonthsForm";
import { formatEuros } from "@/lib/money";
import { METHOD_LABEL, type PaymentMethod } from "@/lib/pilates/labels";
import { InvoiceBadge } from "./InvoiceBadge";
import { PaymentForm } from "./PaymentForm";

const input =
  "h-10 rounded-[10px] border-0 bg-[#f6f5f1] shadow-[inset_0_0_0_1px_#e6e2d9] px-2 text-sm outline-none focus:border-[#083050]";
const btn =
  "h-9 rounded-lg bg-[#f1f4f8] text-[#083050] px-3 text-xs font-semibold disabled:opacity-60";
const day = formatDateKey;

type Msg = { ok: boolean; text: string } | null;

/** Pedir um motivo e confirmar (anular, cancelar, prolongar). */
function ReasonForm({
  label,
  withDate,
  onSubmit,
  onCancel,
}: {
  label: string;
  withDate?: string;
  onSubmit: (reason: string, date: string) => Promise<void>;
  onCancel: () => void;
}) {
  const uid = useId();
  const [reason, setReason] = useState("");
  const [date, setDate] = useState(withDate ?? "");
  const [pending, start] = useTransition();
  return (
    <form
      aria-label={label}
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        start(() => onSubmit(reason, date));
      }}
    >
      {withDate !== undefined ? (
        <label htmlFor={`${uid}-d`} className="flex flex-col gap-1 text-xs">
          <span className="font-semibold">Novo fim (vazio = sem prazo)</span>
          <input
            id={`${uid}-d`}
            type="date"
            className={input}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
      ) : null}
      <label
        htmlFor={`${uid}-r`}
        className="flex min-w-40 flex-1 flex-col gap-1 text-xs"
      >
        <span className="font-semibold">Motivo</span>
        <input
          id={`${uid}-r`}
          className={input}
          maxLength={200}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </label>
      <button
        type="submit"
        disabled={pending}
        className="h-10 rounded-lg bg-[#083050] px-3 text-sm font-semibold text-white"
      >
        Confirmar
      </button>
      <button type="button" className={btn} onClick={onCancel}>
        Cancelar
      </button>
    </form>
  );
}

/** Registar o número da fatura emitida (com NIF ou consumidor final). */
export function InvoiceForm({
  payment,
  defaultNif,
  onDone,
  onCancel,
}: {
  payment: BillingPayment;
  defaultNif: string | null;
  onDone: (m: string) => void;
  onCancel: () => void;
}) {
  const uid = useId();
  const [number, setNumber] = useState("");
  const [issuedOn, setIssuedOn] = useState("");
  const [final, setFinal] = useState(!defaultNif);
  const [nif, setNif] = useState(defaultNif ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      aria-label="Registar fatura"
      className="flex flex-col gap-2 rounded-lg bg-[#f6f5f1] p-2"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const r = await setPaymentInvoice({
            paymentId: payment.id,
            number,
            issuedOn,
            nif: final ? "" : nif,
          });
          if (r.ok) onDone(r.message);
          else setError(r.message);
        });
      }}
    >
      <div className="flex flex-wrap items-end gap-2">
        <label htmlFor={`${uid}-n`} className="flex flex-col gap-1 text-xs">
          <span className="font-semibold">N.º da fatura-recibo</span>
          <input
            id={`${uid}-n`}
            className={input}
            maxLength={60}
            placeholder="Ex.: FR 2026/123"
            value={number}
            onChange={(e) => setNumber(e.target.value)}
          />
        </label>
        <label htmlFor={`${uid}-d`} className="flex flex-col gap-1 text-xs">
          <span className="font-semibold">Data (vazio = hoje)</span>
          <input
            id={`${uid}-d`}
            type="date"
            className={input}
            value={issuedOn}
            onChange={(e) => setIssuedOn(e.target.value)}
          />
        </label>
      </div>
      <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
        <legend className="sr-only">NIF na fatura</legend>
        <label className="flex items-center gap-1.5">
          <input
            type="radio"
            name={`${uid}-f`}
            checked={!final}
            onChange={() => setFinal(false)}
          />
          Com NIF
        </label>
        {!final ? (
          <input
            aria-label="NIF"
            className={`${input} w-32`}
            inputMode="numeric"
            maxLength={9}
            value={nif}
            onChange={(e) => setNif(e.target.value)}
          />
        ) : null}
        <label className="flex items-center gap-1.5">
          <input
            type="radio"
            name={`${uid}-f`}
            checked={final}
            onChange={() => setFinal(true)}
          />
          Consumidor final (sem NIF)
        </label>
      </fieldset>
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={pending}
          className="h-9 rounded-lg bg-[#083050] px-3 text-sm font-semibold text-white"
        >
          Guardar fatura
        </button>
        <button type="button" className={btn} onClick={onCancel}>
          Cancelar
        </button>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-[#8a1c1c]">
          {error}
        </p>
      ) : null}
    </form>
  );
}

/** Uma linha de pagamento com estado da fatura e ações. */
export function PaymentRow({
  p,
  defaultNif,
  showClient,
  readOnly,
  onMsg,
}: {
  p: BillingPayment;
  defaultNif: string | null;
  showClient?: boolean;
  readOnly?: boolean;
  onMsg: (m: Msg) => void;
}) {
  const [mode, setMode] = useState<"none" | "invoice" | "voidInv" | "void">(
    "none",
  );
  return (
    <li className="flex flex-col gap-2 px-3 py-2.5 text-sm">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className={`font-semibold ${p.voided ? "line-through" : ""}`}>
          {formatEuros(p.amount_cents)}
        </span>
        <span>
          {day(p.paid_on)} ·{" "}
          {METHOD_LABEL[p.method as PaymentMethod] ?? p.method} ·{" "}
          {paymentItemLabel(p, PAYMENT_KIND_LABEL[p.kind] ?? p.kind)}
          {showClient && p.client_name ? ` · ${p.client_name}` : ""}
          {p.note ? ` · ${p.note}` : ""}
        </span>
        <InvoiceBadge state={p.state} />
        {p.invoice ? (
          <span className="text-muted text-xs">
            {p.invoice.number} de {day(p.invoice.issued_on)}
            {p.invoice.nif ? ` · NIF ${p.invoice.nif}` : ""}
          </span>
        ) : null}
        {p.voided && p.void_reason ? (
          <span className="text-muted text-xs">({p.void_reason})</span>
        ) : null}
      </div>
      {!p.voided && !readOnly && mode === "none" ? (
        <div className="flex flex-wrap gap-2">
          {p.state === "pending" ? (
            <button
              type="button"
              className={btn}
              onClick={() => setMode("invoice")}
            >
              Registar fatura
            </button>
          ) : (
            <button
              type="button"
              className={btn}
              onClick={() => setMode("voidInv")}
            >
              Anular fatura
            </button>
          )}
          {p.state === "pending" ? (
            <button
              type="button"
              className={btn}
              onClick={() => setMode("void")}
            >
              Anular pagamento
            </button>
          ) : null}
        </div>
      ) : null}
      {mode === "invoice" ? (
        <InvoiceForm
          payment={p}
          defaultNif={p.client_nif ?? defaultNif}
          onCancel={() => setMode("none")}
          onDone={(m) => {
            setMode("none");
            onMsg({ ok: true, text: m });
          }}
        />
      ) : null}
      {mode === "voidInv" && p.invoice ? (
        <ReasonForm
          label="Anular fatura"
          onCancel={() => setMode("none")}
          onSubmit={async (reason) => {
            const r = await voidPaymentInvoice(p.invoice!.id, reason);
            onMsg({ ok: r.ok, text: r.message });
            if (r.ok) setMode("none");
          }}
        />
      ) : null}
      {mode === "void" ? (
        <ReasonForm
          label="Anular pagamento"
          onCancel={() => setMode("none")}
          onSubmit={async (reason) => {
            const r = await voidBillingPayment(p.id, reason);
            onMsg({ ok: r.ok, text: r.message });
            if (r.ok) setMode("none");
          }}
        />
      ) : null}
    </li>
  );
}

/** Conta do cliente na ficha: packs, dívida, pagamentos e faturas. */
export function ClientAccountPanel({
  clientId,
  clientNif,
  account,
  packTypes,
  today,
}: {
  clientId: string;
  clientNif: string | null;
  account: ClientAccount;
  packTypes: PackType[];
  today: string;
}) {
  const uid = useId();
  const [msg, setMsg] = useState<Msg>(null);
  const [selling, setSelling] = useState(false);
  const [packType, setPackType] = useState(packTypes[0]?.id ?? "");
  const [startsOn, setStartsOn] = useState("");
  const [packMode, setPackMode] = useState<{
    id: string;
    kind: "pay" | "extend" | "cancel";
  } | null>(null);
  const [payAppt, setPayAppt] = useState<string | null>(null);
  const [other, setOther] = useState(false);
  const [pending, start] = useTransition();

  const packDebt = account.packs
    .filter((p) => !p.cancelled)
    .reduce((s, p) => s + Math.max(p.price_cents - p.paid_cents, 0), 0);
  const apptDebt = account.unpaid.reduce((s, a) => s + a.due_cents, 0);
  const pilatesDue = account.pilates_due ?? [];
  const pilatesDebt = pilatesDue.reduce((s, m) => s + m.price_cents, 0);
  const debt = packDebt + apptDebt + pilatesDebt;
  const [payPilates, setPayPilates] = useState(false);
  const pendingInv = account.payments.filter((p) => p.state === "pending");

  return (
    <section
      aria-labelledby="account-title"
      className="shadow-card flex flex-col gap-4 rounded-2xl bg-white p-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="account-title" className="text-lg font-semibold">
          Conta do cliente
        </h2>
        <p className="text-sm" data-testid="client-debt">
          {debt > 0 ? (
            <span className="font-semibold text-[#8a1c1c]">
              Em dívida: {formatEuros(debt)}
            </span>
          ) : (
            <span className="text-muted">Sem dívida</span>
          )}
          {pendingInv.length ? (
            <span className="text-muted">
              {" "}
              · {pendingInv.length} pagamento
              {pendingInv.length === 1 ? "" : "s"} por faturar
            </span>
          ) : null}
        </p>
      </div>
      {msg ? (
        <p
          role={msg.ok ? "status" : "alert"}
          data-testid="account-result"
          className={`rounded-xl p-3 text-sm ${msg.ok ? "bg-[#e8f4ee] text-[#1f5139]" : "bg-[#fdecec] text-[#8a1c1c]"}`}
        >
          {msg.text}
        </p>
      ) : null}

      {/* Packs */}
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">Packs</h3>
          {packTypes.length && !selling ? (
            <button
              type="button"
              className={btn}
              onClick={() => setSelling(true)}
            >
              Vender pack
            </button>
          ) : null}
        </div>
        {selling ? (
          <form
            aria-label="Vender pack"
            className="flex flex-wrap items-end gap-2 rounded-lg bg-[#f6f5f1] p-2"
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                const r = await sellPack({
                  clientId,
                  packTypeId: packType,
                  startsOn,
                });
                setMsg({ ok: r.ok, text: r.message });
                if (r.ok) {
                  setSelling(false);
                  if (r.id) setPackMode({ id: r.id, kind: "pay" });
                }
              });
            }}
          >
            <label
              htmlFor={`${uid}-pt`}
              className="flex flex-col gap-1 text-xs"
            >
              <span className="font-semibold">Pack</span>
              <select
                id={`${uid}-pt`}
                className={input}
                value={packType}
                onChange={(e) => setPackType(e.target.value)}
              >
                {packTypes.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} · {formatEuros(t.priceCents)} ·{" "}
                    {validityLabel(t.validityDays)}
                  </option>
                ))}
              </select>
            </label>
            <label
              htmlFor={`${uid}-ps`}
              className="flex flex-col gap-1 text-xs"
            >
              <span className="font-semibold">Início (vazio = hoje)</span>
              <input
                id={`${uid}-ps`}
                type="date"
                className={input}
                value={startsOn}
                onChange={(e) => setStartsOn(e.target.value)}
              />
            </label>
            <button
              type="submit"
              disabled={pending || !packType}
              className="h-10 rounded-lg bg-[#083050] px-3 text-sm font-semibold text-white"
            >
              Vender
            </button>
            <button
              type="button"
              className={btn}
              onClick={() => setSelling(false)}
            >
              Cancelar
            </button>
          </form>
        ) : null}
        {account.packs.length ? (
          <ul
            aria-label="Packs do cliente"
            className="divide-y divide-[#ece9e2] rounded-xl border border-[#ece9e2]"
          >
            {account.packs.map((p) => {
              const due = Math.max(p.price_cents - p.paid_cents, 0);
              return (
                <li
                  key={p.id}
                  className="flex flex-col gap-2 px-3 py-2.5 text-sm"
                  style={{ opacity: p.cancelled ? 0.6 : 1 }}
                >
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="font-semibold">{p.name}</span>
                    <span>{packSummary(p)}</span>
                    <span className="text-muted">
                      {p.expires_on ? `até ${day(p.expires_on)}` : "sem prazo"}
                    </span>
                    {p.cancelled ? (
                      <span className="text-muted">
                        · cancelado ({p.cancel_reason})
                      </span>
                    ) : due > 0 ? (
                      <span className="font-semibold text-[#8a1c1c]">
                        falta pagar {formatEuros(due)}
                      </span>
                    ) : (
                      <span className="text-[#1f5139]">pago</span>
                    )}
                  </div>
                  {!p.cancelled && packMode?.id !== p.id ? (
                    <div className="flex flex-wrap gap-2">
                      {due > 0 ? (
                        <button
                          type="button"
                          className={btn}
                          onClick={() => setPackMode({ id: p.id, kind: "pay" })}
                        >
                          Registar pagamento do pack
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className={btn}
                        onClick={() =>
                          setPackMode({ id: p.id, kind: "extend" })
                        }
                      >
                        Mudar prazo
                      </button>
                      <button
                        type="button"
                        className={btn}
                        onClick={() =>
                          setPackMode({ id: p.id, kind: "cancel" })
                        }
                      >
                        Cancelar pack
                      </button>
                    </div>
                  ) : null}
                  {packMode?.id === p.id && packMode.kind === "pay" ? (
                    <PaymentForm
                      clientId={clientId}
                      kind="pack"
                      packId={p.id}
                      defaultCents={due}
                      label="Registar pagamento do pack"
                      onDone={(m) => {
                        setPackMode(null);
                        setMsg({ ok: true, text: m });
                      }}
                    />
                  ) : null}
                  {packMode?.id === p.id && packMode.kind === "extend" ? (
                    <ReasonForm
                      label="Mudar prazo do pack"
                      withDate={p.expires_on ?? ""}
                      onCancel={() => setPackMode(null)}
                      onSubmit={async (reason, date) => {
                        const r = await extendPack({
                          packId: p.id,
                          expiresOn: date,
                          reason,
                        });
                        setMsg({ ok: r.ok, text: r.message });
                        if (r.ok) setPackMode(null);
                      }}
                    />
                  ) : null}
                  {packMode?.id === p.id && packMode.kind === "cancel" ? (
                    <ReasonForm
                      label="Cancelar pack"
                      onCancel={() => setPackMode(null)}
                      onSubmit={async (reason) => {
                        const r = await cancelPack(p.id, reason);
                        setMsg({ ok: r.ok, text: r.message });
                        if (r.ok) setPackMode(null);
                      }}
                    />
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-muted text-sm">Sem packs.</p>
        )}
      </div>

      {/* Dívida de marcações */}
      {account.unpaid.length ? (
        <div className="flex flex-col gap-2">
          <h3 className="font-semibold">Marcações por pagar</h3>
          <ul
            aria-label="Marcações por pagar"
            className="divide-y divide-[#ece9e2] rounded-xl border border-[#ece9e2]"
          >
            {account.unpaid.map((a) => (
              <li
                key={a.id}
                className="flex flex-col gap-2 px-3 py-2.5 text-sm"
              >
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-semibold">
                    {formatDateTime(new Date(a.starts_at))}
                  </span>
                  <span>{a.service}</span>
                  <span className="font-semibold text-[#8a1c1c]">
                    {formatEuros(a.due_cents)}
                  </span>
                  {payAppt !== a.id ? (
                    <button
                      type="button"
                      className={btn}
                      onClick={() => setPayAppt(a.id)}
                    >
                      Registar pagamento
                    </button>
                  ) : null}
                </div>
                {payAppt === a.id ? (
                  <PaymentForm
                    clientId={clientId}
                    kind="appointment"
                    appointmentId={a.id}
                    defaultCents={a.due_cents}
                    onDone={(m) => {
                      setPayAppt(null);
                      setMsg({ ok: true, text: m });
                    }}
                  />
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* Mensalidades do Pilates em dívida */}
      {pilatesDue.length ? (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">Pilates: mensalidades em dívida</h3>
            {!payPilates ? (
              <button
                type="button"
                className={btn}
                onClick={() => setPayPilates(true)}
              >
                Pagar mensalidades
              </button>
            ) : null}
          </div>
          <ul
            aria-label="Mensalidades em dívida"
            className="divide-y divide-[#ece9e2] rounded-xl border border-[#ece9e2]"
          >
            {pilatesDue.map((m) => (
              <li
                key={m.month}
                className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 text-sm"
              >
                <span className="font-semibold first-letter:uppercase">
                  {formatMonth(m.month)}
                </span>
                <span>{m.product_name}</span>
                <span className="font-semibold text-[#8a1c1c]">
                  {formatEuros(m.price_cents)}
                </span>
                <span className="text-muted">
                  limite {formatDateKey(m.due_on)}
                </span>
              </li>
            ))}
          </ul>
          {payPilates ? (
            <PayMonthsForm
              clientId={clientId}
              options={pilatesDue.map((m) => ({
                month: m.month,
                priceCents: m.price_cents,
                productName: m.product_name,
                status: "due",
              }))}
              preselected={pilatesDue.map((m) => m.month)}
              today={today}
              onClose={() => setPayPilates(false)}
              onDone={(m) => {
                setPayPilates(false);
                setMsg({ ok: true, text: m });
              }}
            />
          ) : null}
        </div>
      ) : null}

      {/* Pagamentos */}
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">Pagamentos</h3>
          {!other ? (
            <button
              type="button"
              className={btn}
              onClick={() => setOther(true)}
            >
              Outro pagamento
            </button>
          ) : null}
        </div>
        {other ? (
          <PaymentForm
            clientId={clientId}
            kind="other"
            defaultCents={0}
            label="Registar outro pagamento"
            onDone={(m) => {
              setOther(false);
              setMsg({ ok: true, text: m });
            }}
          />
        ) : null}
        {account.payments.length ? (
          <ul
            aria-label="Pagamentos do cliente"
            className="divide-y divide-[#ece9e2] rounded-xl border border-[#ece9e2]"
          >
            {account.payments.map((p) => (
              <PaymentRow
                key={p.id}
                p={p}
                defaultNif={clientNif}
                onMsg={setMsg}
              />
            ))}
          </ul>
        ) : (
          <p className="text-muted text-sm">Ainda não há pagamentos.</p>
        )}
        <p className="text-muted text-xs">
          Cada pagamento fica «Por faturar» até registares a fatura-recibo
          emitida no programa de faturação (com NIF ou a consumidor final).
        </p>
      </div>
    </section>
  );
}
