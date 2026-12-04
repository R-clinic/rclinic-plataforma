"use client";

import { useId, useState } from "react";
import {
  endPlan,
  registerPayment,
  savePlan,
  voidPayment,
} from "@/app/(equipa)/aulas/actions";
import type { ClientHit } from "@/app/(equipa)/agenda/actions";
import { ClientPicker } from "@/components/agenda/ClientPicker";
import {
  btnPrimary,
  btnSecondary,
  inputCls,
  SaveMessage,
  useSave,
} from "@/components/settings/useSave";
import { formatEuros } from "@/lib/money";
import {
  METHOD_LABEL,
  PAYMENT_KIND_LABEL,
  type PaymentKind,
  type PaymentMethod,
} from "@/lib/pilates/labels";
import { formatDateKey } from "@/lib/time/format";
import {
  needsReason,
  paymentItemLabel,
  paymentKindFor,
  type PilatesProduct,
} from "@/lib/pilates/products";

type Row = {
  planId: string;
  clientId: string;
  clientName: string;
  classesPerWeek: number;
  priceCents: number;
  paidCents: number | null;
  paymentId: string | null;
  productName: string | null;
  priceReason: string | null;
};
type Recent = {
  id: string;
  clientName: string;
  kind: PaymentKind;
  amountCents: number;
  method: PaymentMethod;
  paidOn: string;
  voided: boolean;
  voidReason: string | null;
  note: string | null;
  itemName: string | null;
  periodMonth: string | null;
};

const METHODS = Object.keys(METHOD_LABEL) as PaymentMethod[];
const euros = (c: number) => (c / 100).toFixed(2).replace(".", ",");

function PayRow({
  r,
  periodMonth,
  today,
  canManagePlans,
}: {
  r: Row;
  periodMonth: string;
  today: string;
  canManagePlans: boolean;
}) {
  const { msg, pending, run } = useSave();
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [amount, setAmount] = useState(euros(r.priceCents));
  const [endOn, setEndOn] = useState(today);
  return (
    <li className="shadow-card flex flex-col gap-2 rounded-xl bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span>
          <span className="font-semibold">{r.clientName}</span>
          <span className="text-muted text-sm">
            {" "}
            · {r.productName ?? `${r.classesPerWeek}× por semana`} ·{" "}
            {formatEuros(r.priceCents)}
          </span>
          {r.priceReason && (
            <span className="ml-2 rounded-full bg-[#f1f4f8] px-2 py-0.5 text-xs font-semibold text-[#083050]">
              Preço especial: {r.priceReason}
            </span>
          )}
        </span>
        {r.paidCents !== null ? (
          <span className="rounded-full bg-[#e8f4ee] px-2 py-0.5 text-xs font-semibold text-[#1f5139]">
            Pago {formatEuros(r.paidCents)}
          </span>
        ) : (
          <span className="rounded-full bg-[#fdecec] px-2 py-0.5 text-xs font-semibold text-[#8a1c1c]">
            Em falta
          </span>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {r.paidCents === null ? (
          <>
            <input
              aria-label={`Valor pago por ${r.clientName}`}
              inputMode="decimal"
              className={`${inputCls} h-10 w-24`}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
            <select
              aria-label={`Como pagou ${r.clientName}`}
              className={`${inputCls} h-10`}
              value={method}
              onChange={(e) => setMethod(e.target.value as PaymentMethod)}
            >
              {METHODS.map((m) => (
                <option key={m} value={m}>
                  {METHOD_LABEL[m]}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={pending}
              className={btnSecondary}
              onClick={() =>
                run(() =>
                  registerPayment({
                    clientId: r.clientId,
                    kind: "pilates_monthly",
                    planId: r.planId,
                    periodMonth,
                    amount,
                    method,
                    paidOn: today,
                    note: "",
                  }),
                )
              }
            >
              Registar pagamento
            </button>
          </>
        ) : (
          <button
            type="button"
            disabled={pending}
            className={btnSecondary}
            onClick={() => {
              const reason = prompt("Motivo para anular este pagamento?");
              if (reason) run(() => voidPayment(r.paymentId!, reason));
            }}
          >
            Anular pagamento
          </button>
        )}
        {canManagePlans && (
          <details className="ml-auto">
            <summary className="cursor-pointer text-sm font-semibold">
              Terminar mensalidade
            </summary>
            <div className="mt-2 flex items-center gap-2">
              <input
                type="date"
                aria-label="Último dia da mensalidade"
                className={`${inputCls} h-10`}
                value={endOn}
                onChange={(e) => setEndOn(e.target.value)}
              />
              <button
                type="button"
                disabled={pending}
                className={btnSecondary}
                onClick={() => run(() => endPlan(r.planId, endOn))}
              >
                Terminar
              </button>
            </div>
          </details>
        )}
      </div>
      <SaveMessage msg={msg} />
    </li>
  );
}

function NewPlan({
  today,
  canCreateClient,
  products,
}: {
  today: string;
  canCreateClient: boolean;
  products: PilatesProduct[];
}) {
  const { msg, pending, run } = useSave();
  const monthly = products.filter((p) => p.kind === "monthly");
  const [client, setClient] = useState<ClientHit | null>(null);
  const [productId, setProductId] = useState(monthly[0]?.id ?? "");
  const product = monthly.find((p) => p.id === productId) ?? null;
  const [price, setPrice] = useState(euros(monthly[0]?.priceCents ?? 0));
  const [reason, setReason] = useState("");
  const [startsOn, setStartsOn] = useState(today);
  const uid = useId();
  const special = needsReason(price, product?.priceCents ?? null);
  return (
    <section
      aria-labelledby={`${uid}-t`}
      className="flex flex-col gap-3 rounded-xl bg-[#f6f5f1] p-4"
    >
      <h3 id={`${uid}-t`} className="font-semibold">
        Nova mensalidade
      </h3>
      <ClientPicker
        value={client}
        onChange={setClient}
        canCreate={canCreateClient}
      />
      <div className="flex flex-wrap items-end gap-3 text-sm">
        <label className="flex flex-col gap-1">
          Mensalidade
          <select
            className={inputCls}
            value={productId}
            onChange={(e) => {
              setProductId(e.target.value);
              const p = monthly.find((m) => m.id === e.target.value);
              if (p) setPrice(euros(p.priceCents ?? 0));
            }}
          >
            {monthly.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} — {formatEuros(p.priceCents ?? 0)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          Preço por mês (€)
          <input
            inputMode="decimal"
            className={`${inputCls} w-28`}
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
        </label>
        {special && (
          <label className="flex min-w-[12rem] flex-1 flex-col gap-1">
            Motivo do preço especial
            <input
              className={inputCls}
              maxLength={200}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
        )}
        <label className="flex flex-col gap-1">
          A partir de
          <input
            type="date"
            className={inputCls}
            value={startsOn}
            onChange={(e) => setStartsOn(e.target.value)}
          />
        </label>
        <button
          type="button"
          disabled={!client || !productId || pending}
          className={btnPrimary}
          onClick={() =>
            client &&
            run(async () => {
              const r = await savePlan({
                clientId: client.id,
                productId,
                price,
                reason: special ? reason : "",
                startsOn,
              });
              if (r.ok) {
                setClient(null);
                setReason("");
              }
              return r;
            })
          }
        >
          Criar mensalidade
        </button>
      </div>
      {monthly.length === 0 && (
        <p className="text-sm text-[#8a1c1c]">
          Não há mensalidades no preçário: cria-as em Definições → Preçário →
          Pilates.
        </p>
      )}
      <p className="text-muted text-sm">
        Normalmente não é preciso: a mensalidade cria-se sozinha quando se dá o
        primeiro lugar fixo (Turmas e lugares fixos). Se já tiver uma, esta
        passa a valer a partir da data escolhida.
      </p>
      <SaveMessage msg={msg} testId="plan-result" />
    </section>
  );
}

function OtherPayment({
  today,
  canCreateClient,
  products,
}: {
  today: string;
  canCreateClient: boolean;
  products: PilatesProduct[];
}) {
  const { msg, pending, run } = useSave();
  const items = products.filter((p) => p.kind !== "monthly");
  const [client, setClient] = useState<ClientHit | null>(null);
  // Artigo do preçário, ou "other" (sem artigo).
  const [item, setItem] = useState(items[0]?.id ?? "other");
  const chosen = items.find((p) => p.id === item) ?? null;
  const kind: PaymentKind = chosen ? paymentKindFor(chosen.kind) : "other";
  const [amount, setAmount] = useState(
    items[0]?.priceCents != null ? euros(items[0].priceCents) : "",
  );
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [note, setNote] = useState("");
  const uid = useId();
  return (
    <section
      aria-labelledby={`${uid}-t`}
      className="flex flex-col gap-3 rounded-xl bg-[#f6f5f1] p-4"
    >
      <h3 id={`${uid}-t`} className="font-semibold">
        Outro pagamento (aula avulsa, acerto…)
      </h3>
      <ClientPicker
        value={client}
        onChange={setClient}
        canCreate={canCreateClient}
      />
      <div className="flex flex-wrap items-end gap-3 text-sm">
        <label className="flex flex-col gap-1">
          Artigo
          <select
            className={inputCls}
            value={item}
            onChange={(e) => {
              setItem(e.target.value);
              const p = items.find((i) => i.id === e.target.value);
              setAmount(p?.priceCents != null ? euros(p.priceCents) : "");
            }}
          >
            {items.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.priceCents != null ? ` — ${formatEuros(p.priceCents)}` : ""}
              </option>
            ))}
            <option value="other">{PAYMENT_KIND_LABEL.other}</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">
          Valor (€)
          <input
            inputMode="decimal"
            className={`${inputCls} w-28`}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1">
          Como pagou
          <select
            className={inputCls}
            value={method}
            onChange={(e) => setMethod(e.target.value as PaymentMethod)}
          >
            {METHODS.map((m) => (
              <option key={m} value={m}>
                {METHOD_LABEL[m]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-[12rem] flex-1 flex-col gap-1">
          Nota (opcional)
          <input
            className={inputCls}
            maxLength={200}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        <button
          type="button"
          disabled={!client || pending}
          className={btnPrimary}
          onClick={() =>
            client &&
            run(async () => {
              const r = await registerPayment({
                clientId: client.id,
                kind,
                productId: chosen?.id,
                amount,
                method,
                paidOn: today,
                note,
              });
              if (r.ok) {
                setClient(null);
                setNote("");
              }
              return r;
            })
          }
        >
          Registar
        </button>
      </div>
      <SaveMessage msg={msg} testId="other-payment-result" />
    </section>
  );
}

export function PaymentsBoard({
  rows,
  recent,
  monthLabel,
  periodMonth,
  today,
  canManagePlans,
  canCreateClient,
  products,
}: {
  products: PilatesProduct[];
  rows: Row[];
  recent: Recent[];
  monthLabel: string;
  periodMonth: string;
  today: string;
  canManagePlans: boolean;
  canCreateClient: boolean;
}) {
  const missing = rows.filter((r) => r.paidCents === null).length;
  return (
    <div className="flex flex-col gap-6">
      <section
        aria-label={`Mensalidades de ${monthLabel}`}
        className="flex flex-col gap-3"
      >
        <h2 className="text-lg font-semibold first-letter:uppercase">
          {monthLabel}: {rows.length} mensalidade(s), {missing} em falta
        </h2>
        {rows.length === 0 && (
          <p className="text-muted">Sem mensalidades neste mês.</p>
        )}
        <ul className="flex flex-col gap-2" aria-label="Mensalidades">
          {rows.map((r) => (
            <PayRow
              key={r.planId}
              r={r}
              periodMonth={periodMonth}
              today={today}
              canManagePlans={canManagePlans}
            />
          ))}
        </ul>
        <p className="text-muted text-sm">
          Registar aqui não emite fatura: emite a fatura-recibo no programa de
          faturação, como até agora.
        </p>
      </section>
      {canManagePlans && (
        <NewPlan
          today={today}
          canCreateClient={canCreateClient}
          products={products}
        />
      )}
      <OtherPayment
        today={today}
        canCreateClient={canCreateClient}
        products={products}
      />
      <section aria-label="Últimos pagamentos" className="flex flex-col gap-2">
        <h3 className="font-semibold">Últimos pagamentos registados</h3>
        {recent.length === 0 && (
          <p className="text-muted text-sm">Ainda nenhum.</p>
        )}
        <ul className="flex flex-col gap-1 text-sm">
          {recent.map((p) => (
            <li
              key={p.id}
              className={p.voided ? "text-muted line-through" : ""}
            >
              {formatDateKey(p.paidOn)} · {p.clientName} ·{" "}
              {paymentItemLabel(
                { item_name: p.itemName, period_month: p.periodMonth },
                PAYMENT_KIND_LABEL[p.kind],
              )}{" "}
              · {formatEuros(p.amountCents)} ({METHOD_LABEL[p.method]})
              {p.note ? ` · ${p.note}` : ""}
              {p.voided && (
                <span className="no-underline"> — anulado: {p.voidReason}</span>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
