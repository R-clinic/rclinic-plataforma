"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useState, useTransition } from "react";
import {
  changeInvoiceNif,
  loadInvoiceCredentials,
  requestMoloniCodesInvoice,
  requestMoloniInvoice,
  retryInvoiceJob,
  setPaymentsInvoice,
  undoInvoices,
  voidBillingPayment,
} from "@/app/(equipa)/caixa/actions";
import {
  INVOICE_WARN_BUSINESS_DAYS,
  businessDaysSince,
  type CashTotalRow,
  cashTotals,
} from "@/lib/billing/cash";
import {
  INVOICE_JOB_LABEL,
  INVOICE_STATE_LABEL,
  PAYMENT_KIND_LABEL,
} from "@/lib/billing/labels";
import type { BillingPayment, CashSummary } from "@/lib/billing/queries";
import { splitByCodes } from "@/lib/insurance/codes";
import type { ClientCredential } from "@/lib/insurance/insurance";
import { paymentItemLabel } from "@/lib/pilates/products";
import { formatEuros } from "@/lib/money";
import { OnlinePaymentsList } from "@/components/payments/OnlinePaymentsList";
import type { StaffOnlinePayment } from "@/lib/payments/queries";
import {
  ANY_METHOD_LABEL,
  paymentMethodLabel,
  type AnyPaymentMethod,
} from "@/lib/pilates/labels";
import { InvoiceBadge } from "./InvoiceBadge";

type Tab = "pending" | "all" | "debts" | "methods" | "online";
type Msg = { ok: boolean; text: string; undo?: string[] } | null;

const dayFmt = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "UTC",
  day: "2-digit",
  month: "2-digit",
});
const day = (k: string) => dayFmt.format(new Date(`${k}T00:00:00Z`));
const field =
  "h-10 rounded-[10px] border-0 bg-[#f6f5f1] px-3 text-sm shadow-[inset_0_0_0_1px_#e6e2d9] outline-none focus:bg-white focus:shadow-[inset_0_0_0_2px_#083050]";
const soft =
  "h-8 rounded-[9px] bg-[#f1f4f8] px-3 text-[13px] font-bold text-[#083050] disabled:opacity-60";
const ghost =
  "h-8 rounded-[9px] px-2.5 text-[13px] font-semibold text-[#4a5b6b] hover:bg-[#f6f5f1]";

function Tile({
  label,
  value,
  note,
  dot,
  tone,
  testId,
}: {
  label: string;
  value: string;
  note?: string;
  dot?: string;
  tone?: string;
  testId: string;
}) {
  return (
    <div className="flex flex-col gap-1 px-5 py-4 [&:not(:first-child)]:shadow-[inset_1px_0_0_#f0ede6]">
      <span className="flex items-center gap-2 text-[11px] font-bold tracking-[0.08em] text-[#5b6b7a] uppercase">
        {dot ? (
          <span
            aria-hidden="true"
            className="size-2 rounded-full"
            style={{ background: dot }}
          />
        ) : null}
        {label}
      </span>
      <span
        className="text-2xl font-bold tracking-tight"
        style={{ color: tone }}
        data-testid={testId}
      >
        {value}
      </span>
      {note ? <span className="text-xs text-[#5b6b7a]">{note}</span> : null}
    </div>
  );
}

/** Formulário curto: número da fatura, data, com NIF ou consumidor final. */
function InvoiceForm({
  title,
  defaultNif,
  defaultNumber = "",
  defaultDate = "",
  defaultFinal,
  submitLabel = "Guardar fatura",
  onSubmit,
  onCancel,
}: {
  title: string;
  defaultNif: string | null;
  defaultNumber?: string;
  defaultDate?: string;
  defaultFinal?: boolean;
  submitLabel?: string;
  onSubmit: (v: {
    number: string;
    issuedOn: string;
    nif: string;
  }) => Promise<string | null>;
  onCancel: () => void;
}) {
  const uid = useId();
  const [number, setNumber] = useState(defaultNumber);
  const [issuedOn, setIssuedOn] = useState(defaultDate);
  const [final, setFinal] = useState(defaultFinal ?? !defaultNif);
  const [nif, setNif] = useState(defaultNif ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      aria-label="Registar fatura"
      className="flex flex-wrap items-end gap-3 rounded-2xl bg-[#fbfaf7] p-4 shadow-[inset_0_0_0_1px_#efebe4]"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const err = await onSubmit({
            number,
            issuedOn,
            nif: final ? "" : nif,
          });
          if (err) setError(err);
        });
      }}
    >
      <p className="w-full text-sm font-bold">{title}</p>
      <label
        htmlFor={`${uid}-n`}
        className="flex flex-col gap-1.5 text-xs font-bold text-[#33475a]"
      >
        N.º da fatura-recibo
        <input
          id={`${uid}-n`}
          className={`${field} w-44`}
          maxLength={60}
          placeholder="Ex.: FR 2026/123"
          value={number}
          onChange={(e) => setNumber(e.target.value)}
        />
      </label>
      <label
        htmlFor={`${uid}-d`}
        className="flex flex-col gap-1.5 text-xs font-bold text-[#33475a]"
      >
        Data (vazio = hoje)
        <input
          id={`${uid}-d`}
          type="date"
          className={field}
          value={issuedOn}
          onChange={(e) => setIssuedOn(e.target.value)}
        />
      </label>
      <fieldset className="flex flex-wrap items-center gap-2">
        <legend className="mb-1.5 text-xs font-bold text-[#33475a]">
          Na fatura
        </legend>
        <label
          className={`flex h-10 items-center gap-2 rounded-[10px] px-3 text-sm ${!final ? "bg-[#f1f4f8] font-semibold shadow-[inset_0_0_0_2px_#083050]" : "bg-[#f6f5f1]"}`}
        >
          <input
            type="radio"
            name={`${uid}-f`}
            checked={!final}
            onChange={() => setFinal(false)}
            className="accent-[#083050]"
          />
          Com NIF
        </label>
        {!final ? (
          <input
            aria-label="NIF"
            className={`${field} w-32`}
            inputMode="numeric"
            maxLength={9}
            value={nif}
            onChange={(e) => setNif(e.target.value)}
          />
        ) : null}
        <label
          className={`flex h-10 items-center gap-2 rounded-[10px] px-3 text-sm ${final ? "bg-[#f1f4f8] font-semibold shadow-[inset_0_0_0_2px_#083050]" : "bg-[#f6f5f1]"}`}
        >
          <input
            type="radio"
            name={`${uid}-f`}
            checked={final}
            onChange={() => setFinal(true)}
            className="accent-[#083050]"
          />
          Consumidor final (sem NIF)
        </label>
      </fieldset>
      <button
        type="submit"
        disabled={pending}
        className="h-10 rounded-[10px] bg-[#083050] px-4 text-sm font-bold text-white shadow-[0_6px_14px_rgba(8,48,80,0.22)] disabled:opacity-60"
      >
        {submitLabel}
      </button>
      <button type="button" className={ghost} onClick={onCancel}>
        Cancelar
      </button>
      {error ? (
        <p role="alert" className="w-full text-sm text-[#8a1c1c]">
          {error}
        </p>
      ) : null}
    </form>
  );
}

/** Emitir no Moloni: só se escolhe com NIF ou consumidor final; o número vem do Moloni. */
function MoloniForm({
  title,
  defaultNif,
  live,
  onSubmit,
  onCancel,
}: {
  title: string;
  defaultNif: string | null;
  live: boolean;
  onSubmit: (nif: string) => Promise<string | null>;
  onCancel: () => void;
}) {
  const uid = useId();
  const [final, setFinal] = useState(!defaultNif);
  const [nif, setNif] = useState(defaultNif ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      aria-label="Emitir no Moloni"
      className="flex flex-wrap items-end gap-3 rounded-2xl bg-[#fbfaf7] p-4 shadow-[inset_0_0_0_1px_#efebe4]"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const err = await onSubmit(final ? "" : nif);
          if (err) setError(err);
        });
      }}
    >
      <p className="w-full text-sm font-bold">{title}</p>
      {!live ? (
        <p className="w-full rounded-xl bg-[#fbf3e2] px-3 py-2 text-xs text-[#5c3a00]">
          Modo de teste: ainda faltam as chaves do Moloni, por isso nada é
          emitido e o pagamento continua «Por faturar».
        </p>
      ) : null}
      <fieldset className="flex flex-wrap items-center gap-2">
        <legend className="mb-1.5 text-xs font-bold text-[#33475a]">
          Na fatura
        </legend>
        <label
          className={`flex h-10 items-center gap-2 rounded-[10px] px-3 text-sm ${!final ? "bg-[#f1f4f8] font-semibold shadow-[inset_0_0_0_2px_#083050]" : "bg-[#f6f5f1]"}`}
        >
          <input
            type="radio"
            name={`${uid}-f`}
            checked={!final}
            onChange={() => setFinal(false)}
            className="accent-[#083050]"
          />
          Com NIF
        </label>
        {!final ? (
          <input
            aria-label="NIF"
            className={`${field} w-32`}
            inputMode="numeric"
            maxLength={9}
            value={nif}
            onChange={(e) => setNif(e.target.value)}
          />
        ) : null}
        <label
          className={`flex h-10 items-center gap-2 rounded-[10px] px-3 text-sm ${final ? "bg-[#f1f4f8] font-semibold shadow-[inset_0_0_0_2px_#083050]" : "bg-[#f6f5f1]"}`}
        >
          <input
            type="radio"
            name={`${uid}-f`}
            checked={final}
            onChange={() => setFinal(true)}
            className="accent-[#083050]"
          />
          Consumidor final (sem NIF)
        </label>
      </fieldset>
      <button
        type="submit"
        disabled={pending}
        className="h-10 rounded-[10px] bg-[#083050] px-4 text-sm font-bold text-white shadow-[0_6px_14px_rgba(8,48,80,0.22)] disabled:opacity-60"
      >
        {pending ? "A emitir…" : "Emitir fatura-recibo"}
      </button>
      <button type="button" className={ghost} onClick={onCancel}>
        Cancelar
      </button>
      {error ? (
        <p role="alert" className="w-full text-sm text-[#8a1c1c]">
          {error}
        </p>
      ) : null}
    </form>
  );
}

/**
 * Fatura para o seguro: uma linha por código da credencial, quantidade = n.º de sessões.
 * Emite-se caso a caso (todas as sessões no fim, no início, ou só as feitas).
 */
function CodesForm({
  payments,
  live,
  onDone,
  onCancel,
}: {
  payments: BillingPayment[];
  live: boolean;
  onDone: (r: { ok: boolean; message: string }) => void;
  onCancel: () => void;
}) {
  const uid = useId();
  const total = payments.reduce((s, p) => s + p.amount_cents, 0);
  const defaultNif = payments[0].client_nif ?? null;
  const [creds, setCreds] = useState<ClientCredential[] | null>(null);
  const [credId, setCredId] = useState("");
  const [sessions, setSessions] = useState(String(payments.length));
  const [final, setFinal] = useState(!defaultNif);
  const [nif, setNif] = useState(defaultNif ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const clientId = payments[0].client_id;

  useEffect(() => {
    let alive = true;
    loadInvoiceCredentials(clientId).then((list) => {
      if (!alive) return;
      setCreds(list);
      if (list[0]) {
        setCredId(list[0].id);
        // Um só pagamento (ex.: pack pago de uma vez) → as sessões da credencial.
        if (payments.length === 1 && list[0].sessions)
          setSessions(String(list[0].sessions));
      }
    });
    return () => {
      alive = false;
    };
  }, [clientId, payments.length]);

  const cred = creds?.find((c) => c.id === credId);
  const n = Number(sessions);
  const preview = cred ? splitByCodes(total, n, cred.codes) : null;

  return (
    <form
      aria-label="Emitir com os códigos do seguro"
      className="flex flex-col gap-3 rounded-2xl bg-[#fbfaf7] p-4 shadow-[inset_0_0_0_1px_#efebe4]"
      onSubmit={(e) => {
        e.preventDefault();
        if (!cred || !preview?.ok) return;
        setError(null);
        start(async () => {
          const r = await requestMoloniCodesInvoice({
            paymentIds: payments.map((p) => p.id),
            nif: final ? "" : nif,
            credentialId: cred.id,
            sessions: n,
          });
          if (!r.ok && !r.message.startsWith("O Moloni"))
            return setError(r.message);
          onDone(r);
        });
      }}
    >
      <p className="text-sm font-bold">
        Fatura para o seguro · {payments[0].client_name} · {formatEuros(total)}
        {payments.length > 1 ? ` (${payments.length} pagamentos)` : ""}
      </p>
      {!live ? (
        <p className="rounded-xl bg-[#fbf3e2] px-3 py-2 text-xs text-[#5c3a00]">
          Modo de teste: ainda faltam as chaves do Moloni, por isso nada é
          emitido e o pagamento continua «Por faturar».
        </p>
      ) : null}
      {creds === null ? (
        <p className="text-sm text-[#5b6b7a]">A carregar as credenciais…</p>
      ) : !creds.length ? (
        <p role="alert" className="text-sm text-[#8a1c1c]">
          Este cliente não tem nenhuma credencial. Acrescenta-a na ficha do
          cliente (Seguros e subsistemas → Acrescentar credencial).
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-xs font-bold text-[#33475a]">
              Credencial
              <select
                className={`${field} min-w-[14rem]`}
                value={credId}
                onChange={(e) => setCredId(e.target.value)}
              >
                {creds.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.insurerName}
                    {c.number ? ` · n.º ${c.number}` : ""}
                    {c.sessions ? ` · ${c.sessions} sessões` : ""}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-bold text-[#33475a]">
              N.º de sessões na fatura
              <input
                className={`${field} w-24`}
                inputMode="numeric"
                value={sessions}
                onChange={(e) => setSessions(e.target.value)}
              />
            </label>
          </div>
          {preview?.ok ? (
            <ul
              data-testid="codes-preview"
              className="rounded-xl bg-white px-3 py-2 text-sm shadow-[inset_0_0_0_1px_#efebe4]"
            >
              {preview.lines.map((l) => (
                <li key={l.code} className="flex justify-between gap-3 py-0.5">
                  <span>
                    {l.code} - {l.label}
                  </span>
                  <span className="tabular-nums">
                    {l.qty} × {formatEuros(l.unitCents)} ={" "}
                    {formatEuros(l.qty * l.unitCents)}
                  </span>
                </li>
              ))}
            </ul>
          ) : preview ? (
            <p role="alert" className="text-sm text-[#8a1c1c]">
              {preview.message}
            </p>
          ) : null}
          <fieldset className="flex flex-wrap items-center gap-2">
            <legend className="mb-1.5 text-xs font-bold text-[#33475a]">
              Na fatura
            </legend>
            <label
              className={`flex h-10 items-center gap-2 rounded-[10px] px-3 text-sm ${!final ? "bg-[#f1f4f8] font-semibold shadow-[inset_0_0_0_2px_#083050]" : "bg-[#f6f5f1]"}`}
            >
              <input
                type="radio"
                name={`${uid}-f`}
                checked={!final}
                onChange={() => setFinal(false)}
                className="accent-[#083050]"
              />
              Com NIF
            </label>
            {!final ? (
              <input
                aria-label="NIF"
                className={`${field} w-32`}
                inputMode="numeric"
                maxLength={9}
                value={nif}
                onChange={(e) => setNif(e.target.value)}
              />
            ) : null}
            <label
              className={`flex h-10 items-center gap-2 rounded-[10px] px-3 text-sm ${final ? "bg-[#f1f4f8] font-semibold shadow-[inset_0_0_0_2px_#083050]" : "bg-[#f6f5f1]"}`}
            >
              <input
                type="radio"
                name={`${uid}-f`}
                checked={final}
                onChange={() => setFinal(true)}
                className="accent-[#083050]"
              />
              Consumidor final (sem NIF)
            </label>
          </fieldset>
        </>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={pending || !preview?.ok}
          className="h-10 rounded-[10px] bg-[#083050] px-4 text-sm font-bold text-white shadow-[0_6px_14px_rgba(8,48,80,0.22)] disabled:opacity-60"
        >
          {pending ? "A emitir…" : "Emitir com os códigos"}
        </button>
        <button type="button" className={ghost} onClick={onCancel}>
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

const REASONS = [
  "Enganei-me no número",
  "Enganei-me no NIF",
  "Fatura registada no pagamento errado",
];

/** Menu "Corrigir" de um pagamento: desfazer a fatura, trocar NIF, anular o recebimento. */
function FixMenu({
  p,
  onMsg,
  onChangeNif,
}: {
  p: BillingPayment;
  onMsg: (m: Msg) => void;
  onChangeNif: () => void;
}) {
  const uid = useId();
  const [open, setOpen] = useState<"menu" | "undo" | "void" | null>(null);
  const [reason, setReason] = useState("");
  const [creditNote, setCreditNote] = useState("");
  const fromMoloni = p.invoice?.source === "moloni";
  const [pending, start] = useTransition();
  if (p.voided) return null;
  return (
    <div className="relative inline-block text-left">
      <button
        type="button"
        aria-haspopup="true"
        aria-expanded={open === "menu"}
        className={ghost}
        onClick={() => setOpen(open ? null : "menu")}
      >
        Corrigir ▾
      </button>
      {open === "menu" ? (
        <div
          role="menu"
          aria-label="Corrigir"
          className="absolute right-0 z-30 mt-1 w-64 rounded-xl bg-white p-1.5 shadow-[0_16px_40px_rgba(11,31,51,0.18),0_0_0_1px_#ece9e2]"
        >
          {p.invoice && fromMoloni ? (
            <button
              type="button"
              role="menuitem"
              className="block w-full rounded-lg px-3 py-2 text-left text-sm font-semibold hover:bg-[#f6f5f1]"
              onClick={() => setOpen("undo")}
            >
              Já fiz a nota de crédito no Moloni
              <span className="block text-xs font-normal text-[#5b6b7a]">
                emitida pela app: corrige-se com nota de crédito no Moloni;
                depois o pagamento volta a «Por faturar»
              </span>
            </button>
          ) : null}
          {p.invoice && !fromMoloni ? (
            <>
              <button
                type="button"
                role="menuitem"
                className="block w-full rounded-lg px-3 py-2 text-left text-sm font-semibold hover:bg-[#f6f5f1]"
                onClick={() => setOpen("undo")}
              >
                Desfazer a fatura
                <span className="block text-xs font-normal text-[#5b6b7a]">
                  volta a «Por faturar»
                </span>
              </button>
              <button
                type="button"
                role="menuitem"
                className="block w-full rounded-lg px-3 py-2 text-left text-sm font-semibold hover:bg-[#f6f5f1]"
                onClick={() => {
                  setOpen(null);
                  onChangeNif();
                }}
              >
                Trocar NIF / consumidor final
              </button>
            </>
          ) : null}
          <button
            type="button"
            role="menuitem"
            disabled={Boolean(p.invoice)}
            className="block w-full rounded-lg px-3 py-2 text-left text-sm font-semibold text-[#8a1c1c] hover:bg-[#fbe9e7] disabled:text-[#8a96a2] disabled:hover:bg-transparent"
            onClick={() => setOpen("void")}
          >
            Anular o recebimento
            <span className="block text-xs font-normal text-[#5b6b7a]">
              {p.invoice
                ? "primeiro desfaz a fatura (e emite a nota de crédito)"
                : "enganei-me, não foi pago"}
            </span>
          </button>
        </div>
      ) : null}
      {open === "undo" || open === "void" ? (
        <form
          aria-label={
            open === "undo" ? "Desfazer a fatura" : "Anular o recebimento"
          }
          className="absolute right-0 z-30 mt-1 flex w-72 flex-col gap-2 rounded-xl bg-white p-3 shadow-[0_16px_40px_rgba(11,31,51,0.18),0_0_0_1px_#ece9e2]"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const r =
                open === "undo"
                  ? await undoInvoices(
                      [p.invoice!.id],
                      fromMoloni
                        ? `Nota de crédito ${creditNote.trim()}: ${reason.trim()}`
                        : reason,
                    )
                  : await voidBillingPayment(p.id, reason);
              onMsg({ ok: r.ok, text: r.message });
              if (r.ok) setOpen(null);
            });
          }}
        >
          {open === "undo" && fromMoloni ? (
            <label
              htmlFor={`${uid}-nc`}
              className="flex flex-col gap-1.5 text-xs font-bold text-[#33475a]"
            >
              N.º da nota de crédito
              <input
                id={`${uid}-nc`}
                required
                className={field}
                maxLength={60}
                placeholder="Ex.: NC 2026/3"
                value={creditNote}
                onChange={(e) => setCreditNote(e.target.value)}
              />
            </label>
          ) : null}
          <label
            htmlFor={`${uid}-r`}
            className="flex flex-col gap-1.5 text-xs font-bold text-[#33475a]"
          >
            Motivo
            <input
              id={`${uid}-r`}
              list={`${uid}-l`}
              className={field}
              maxLength={200}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          <datalist id={`${uid}-l`}>
            {(open === "undo"
              ? REASONS
              : ["Enganei-me, não foi pago", "Registado em duplicado"]
            ).map((r) => (
              <option key={r} value={r} />
            ))}
          </datalist>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={pending}
              className="h-9 rounded-[9px] bg-[#083050] px-3 text-sm font-bold text-white"
            >
              Confirmar
            </button>
            <button
              type="button"
              className={ghost}
              onClick={() => setOpen(null)}
            >
              Cancelar
            </button>
          </div>
        </form>
      ) : null}
    </div>
  );
}

/** Livro de caixa: totais do período, por faturar, todos, dívidas, formas de pagamento. */
export function CashBoard({
  data,
  today,
  readOnly,
  moloni,
  online,
}: {
  data: CashSummary;
  today: string;
  readOnly: boolean;
  /** Pagamentos online do período (MB WAY / referência Multibanco). */
  online?: StaffOnlinePayment[] | null;
  /** Faturação no Moloni: ligada nas definições; `live` = há chaves (senão é teste). */
  moloni?: { enabled: boolean; live: boolean };
}) {
  const [tab, setTab] = useState<Tab>("pending");
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [invoicing, setInvoicing] = useState<string[] | null>(null);
  const [changing, setChanging] = useState<BillingPayment | null>(null);
  // Emitir no Moloni (o número vem do Moloni); `invoicing` = registar à mão.
  const [emitting, setEmitting] = useState<string[] | null>(null);
  // Fatura com os códigos da credencial do seguro (só pagamentos do mesmo cliente).
  const [coding, setCoding] = useState<string[] | null>(null);
  const [retrying, startRetry] = useTransition();
  const [msg, setMsg] = useState<Msg>(null);
  const [undoing, startUndo] = useTransition();

  const t = cashTotals(data.totals as CashTotalRow[]);
  const debt = data.debtors.reduce((s, d) => s + d.debt_cents, 0);
  const late = data.pending.filter(
    (p) => businessDaysSince(p.paid_on, today) >= INVOICE_WARN_BUSINESS_DAYS,
  ).length;

  // O aviso com "Desfazer" desaparece sozinho ao fim de 12 segundos.
  useEffect(() => {
    if (!msg?.undo) return;
    const timer = setTimeout(() => setMsg(null), 12_000);
    return () => clearTimeout(timer);
  }, [msg]);

  const filter = (list: BillingPayment[]) => {
    const s = q.trim().toLowerCase();
    if (!s) return list;
    return list.filter(
      (p) =>
        (p.client_name ?? "").toLowerCase().includes(s) ||
        (p.invoice?.number ?? "").toLowerCase().includes(s),
    );
  };
  const rows = useMemo(
    () => (tab === "pending" ? data.pending : data.payments),
    [tab, data.pending, data.payments],
  );
  const shown = filter(rows);
  const byId = new Map(
    [...data.pending, ...data.payments].map((p) => [p.id, p]),
  );
  const busy = (p: BillingPayment) =>
    p.job?.status === "queued" || p.job?.status === "processing";
  const selectedList = [...selected].filter((id) =>
    data.pending.some((p) => p.id === id && !busy(p)),
  );
  const invoiceTarget = invoicing?.map((id) => byId.get(id)!).filter(Boolean);
  const emitTarget = emitting?.map((id) => byId.get(id)!).filter(Boolean);
  const codeTarget = coding?.map((id) => byId.get(id)!).filter(Boolean);
  const oneClient =
    selectedList.length > 0 &&
    new Set(selectedList.map((id) => byId.get(id)?.client_id)).size === 1;

  const tabs: { id: Tab; label: string; count?: number }[] = [
    { id: "pending", label: "Por faturar", count: data.pending.length },
    { id: "all", label: "Todos os pagamentos", count: data.payments.length },
    { id: "debts", label: "Dívidas", count: data.debtors.length },
    { id: "methods", label: "Por forma de pagamento" },
    ...(online && online.length > 0
      ? [
          {
            id: "online" as const,
            label: "Pagamentos online",
            count: online.length,
          },
        ]
      : []),
  ];

  return (
    <div className="flex flex-col gap-5">
      <section
        aria-label="Totais"
        className="shadow-card grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] overflow-hidden rounded-[22px] bg-white"
      >
        <Tile
          label="Recebido"
          value={formatEuros(t.total)}
          note={`${t.count} pagamento${t.count === 1 ? "" : "s"}`}
          tone="#083050"
          testId="cash-total"
        />
        <Tile
          label={INVOICE_STATE_LABEL.pending}
          dot="#c89d56"
          value={formatEuros(t.byState.pending)}
          tone="#7a5310"
          testId="cash-pending"
        />
        <Tile
          label="Com NIF"
          dot="#2f7d5b"
          value={formatEuros(t.byState.nif)}
          testId="cash-nif"
        />
        <Tile
          label="Consumidor final"
          dot="#6f8fb0"
          value={formatEuros(t.byState.final)}
          testId="cash-final"
        />
        <Tile
          label="Em dívida"
          value={formatEuros(debt)}
          note={`${data.debtors.length} cliente${data.debtors.length === 1 ? "" : "s"}`}
          tone={debt ? "#8a1c1c" : undefined}
          testId="cash-debt"
        />
      </section>

      {late ? (
        <p className="rounded-2xl bg-[#fbf3e2] px-4 py-3 text-sm text-[#5c3a00] shadow-[inset_0_0_0_1px_#f1e3c4]">
          {late} pagamento{late === 1 ? "" : "s"} há{" "}
          {INVOICE_WARN_BUSINESS_DAYS} ou mais dias úteis sem fatura. Emite a
          fatura-recibo e regista o número.
        </p>
      ) : null}

      {msg ? (
        <div
          role={msg.ok ? "status" : "alert"}
          data-testid="cash-result"
          className={
            msg.undo
              ? "fixed bottom-6 left-1/2 z-50 flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-4 rounded-2xl bg-[#0b1f33] py-2.5 pr-2.5 pl-5 text-sm text-white shadow-[0_16px_40px_rgba(11,31,51,0.3)]"
              : `rounded-2xl px-4 py-3 text-sm ${msg.ok ? "bg-[#e8f4ee] text-[#1f5139]" : "bg-[#fdecec] text-[#8a1c1c]"}`
          }
        >
          <span className="min-w-0">{msg.text}</span>
          {msg.undo ? (
            <button
              type="button"
              disabled={undoing}
              className="h-8 shrink-0 rounded-[9px] bg-[#c89d56] px-3.5 text-[13px] font-extrabold text-[#0b1f33]"
              onClick={() =>
                startUndo(async () => {
                  const r = await undoInvoices(
                    msg.undo!,
                    "Desfeito logo a seguir ao registo",
                  );
                  setMsg({ ok: r.ok, text: r.message });
                })
              }
            >
              Desfazer
            </button>
          ) : null}
        </div>
      ) : null}

      <section
        aria-label="Pagamentos"
        className="shadow-card overflow-visible rounded-[22px] bg-white"
      >
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-5 shadow-[inset_0_-1px_0_#f0ede6]">
          <div
            role="tablist"
            aria-label="Vistas"
            className="flex flex-wrap gap-5"
          >
            {tabs.map((x) => (
              <button
                key={x.id}
                type="button"
                role="tab"
                aria-selected={tab === x.id}
                onClick={() => setTab(x.id)}
                className={`h-12 text-sm ${tab === x.id ? "font-bold text-[#083050] shadow-[inset_0_-2px_0_#c89d56]" : "font-semibold text-[#5b6b7a]"}`}
              >
                {x.label}
                {x.count !== undefined ? (
                  <span
                    className={`ml-1.5 rounded-full px-1.5 text-[11px] ${x.id === "pending" && x.count ? "bg-[#f6ecd9] text-[#7a5310]" : "text-[#5b6b7a]"}`}
                  >
                    {x.count}
                  </span>
                ) : null}
              </button>
            ))}
          </div>
          {tab === "pending" || tab === "all" ? (
            <>
              <label className="flex h-9 min-w-0 flex-[1_1_220px] items-center gap-2 rounded-[10px] bg-[#f6f5f1] px-3 text-[13px] text-[#5b6b7a] sm:ml-auto sm:max-w-xs">
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="M20 20l-3.5-3.5" />
                </svg>
                <span className="sr-only">Procurar</span>
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Cliente ou n.º de fatura"
                  className="min-w-0 flex-1 bg-transparent text-[#0b1f33] outline-none"
                />
              </label>
              {tab === "pending" && !readOnly && moloni?.enabled ? (
                <button
                  type="button"
                  disabled={!selectedList.length}
                  onClick={() => {
                    setInvoicing(null);
                    setCoding(null);
                    setEmitting(selectedList);
                  }}
                  className="h-9 rounded-[10px] bg-[#083050] px-3.5 text-[13px] font-bold text-white shadow-[0_6px_14px_rgba(8,48,80,0.22)] disabled:opacity-40 disabled:shadow-none"
                >
                  Emitir no Moloni{" "}
                  {selectedList.length ? `(${selectedList.length})` : ""}
                </button>
              ) : null}
              {tab === "pending" && !readOnly && moloni?.enabled ? (
                <button
                  type="button"
                  disabled={!oneClient}
                  title={
                    oneClient
                      ? undefined
                      : "Escolhe pagamentos de um só cliente"
                  }
                  onClick={() => {
                    setInvoicing(null);
                    setEmitting(null);
                    setCoding(selectedList);
                  }}
                  className={`${soft} h-9 disabled:opacity-40`}
                >
                  Com os códigos do seguro
                </button>
              ) : null}
              {tab === "pending" && !readOnly ? (
                <button
                  type="button"
                  disabled={!selectedList.length}
                  onClick={() => {
                    setEmitting(null);
                    setCoding(null);
                    setInvoicing(selectedList);
                  }}
                  className={
                    moloni?.enabled
                      ? `${soft} h-9 disabled:opacity-40`
                      : "h-9 rounded-[10px] bg-[#083050] px-3.5 text-[13px] font-bold text-white shadow-[0_6px_14px_rgba(8,48,80,0.22)] disabled:opacity-40 disabled:shadow-none"
                  }
                >
                  {moloni?.enabled ? "Registar à mão" : "Faturar"}{" "}
                  {selectedList.length || ""} selecionado
                  {selectedList.length === 1 ? "" : "s"}
                </button>
              ) : null}
            </>
          ) : null}
        </div>

        {codeTarget?.length ? (
          <div className="p-4">
            <CodesForm
              key={coding!.join()}
              payments={codeTarget}
              live={Boolean(moloni?.live)}
              onCancel={() => setCoding(null)}
              onDone={(r) => {
                setCoding(null);
                setSelected(new Set());
                setMsg({ ok: r.ok, text: r.message });
              }}
            />
          </div>
        ) : null}

        {emitTarget?.length ? (
          <div className="p-4">
            <MoloniForm
              title={
                emitTarget.length === 1
                  ? `Emitir no Moloni · ${emitTarget[0].client_name} · ${formatEuros(emitTarget[0].amount_cents)}`
                  : `Uma fatura-recibo para ${emitTarget.length} pagamentos · ${formatEuros(emitTarget.reduce((s, p) => s + p.amount_cents, 0))}`
              }
              defaultNif={emitTarget[0].client_nif ?? null}
              live={Boolean(moloni?.live)}
              onCancel={() => setEmitting(null)}
              onSubmit={async (nif) => {
                const r = await requestMoloniInvoice({
                  paymentIds: emitting!,
                  nif,
                });
                if (!r.ok && !r.message.startsWith("O Moloni"))
                  return r.message;
                setEmitting(null);
                setSelected(new Set());
                setMsg({ ok: r.ok, text: r.message });
                return null;
              }}
            />
          </div>
        ) : null}
        {invoicing && invoiceTarget?.length ? (
          <div className="p-4">
            <InvoiceForm
              title={
                invoiceTarget.length === 1
                  ? `Registar fatura · ${invoiceTarget[0].client_name} · ${formatEuros(invoiceTarget[0].amount_cents)}`
                  : `Registar uma fatura para ${invoiceTarget.length} pagamentos · ${formatEuros(invoiceTarget.reduce((s, p) => s + p.amount_cents, 0))}`
              }
              defaultNif={invoiceTarget[0].client_nif ?? null}
              onCancel={() => setInvoicing(null)}
              onSubmit={async (v) => {
                const r = await setPaymentsInvoice({
                  paymentIds: invoicing,
                  ...v,
                });
                if (!r.ok) return r.message;
                setInvoicing(null);
                setSelected(new Set());
                setMsg({ ok: true, text: r.message, undo: r.invoiceIds });
                return null;
              }}
            />
          </div>
        ) : null}
        {changing?.invoice ? (
          <div className="p-4">
            <InvoiceForm
              title={`Trocar NIF / consumidor final · ${changing.client_name} · ${changing.invoice.number}`}
              defaultNif={changing.invoice.nif ?? changing.client_nif ?? null}
              defaultNumber={changing.invoice.number}
              defaultDate={changing.invoice.issued_on}
              defaultFinal={Boolean(changing.invoice.nif)}
              submitLabel="Guardar correção"
              onCancel={() => setChanging(null)}
              onSubmit={async (v) => {
                const r = await changeInvoiceNif({
                  invoiceId: changing.invoice!.id,
                  paymentId: changing.id,
                  ...v,
                });
                if (!r.ok) return r.message;
                setChanging(null);
                setMsg({ ok: true, text: r.message });
                return null;
              }}
            />
          </div>
        ) : null}

        {tab === "pending" || tab === "all" ? (
          shown.length ? (
            <div className="relative overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="text-left text-[11px] tracking-[0.08em] text-[#5b6b7a] uppercase">
                    {tab === "pending" && !readOnly ? (
                      <th className="w-8 px-5 pt-3.5 pb-2.5">
                        <input
                          type="checkbox"
                          aria-label="Selecionar todos"
                          className="accent-[#083050]"
                          checked={
                            shown.length > 0 &&
                            shown.every((p) => selected.has(p.id))
                          }
                          onChange={(e) =>
                            setSelected(
                              e.target.checked
                                ? new Set(shown.map((p) => p.id))
                                : new Set(),
                            )
                          }
                        />
                      </th>
                    ) : null}
                    <th className="px-5 pt-3.5 pb-2.5 font-bold">Data</th>
                    <th className="px-2 pt-3.5 pb-2.5 font-bold">Cliente</th>
                    <th className="hidden px-2 pt-3.5 pb-2.5 font-bold md:table-cell">
                      Referência
                    </th>
                    <th className="hidden px-2 pt-3.5 pb-2.5 font-bold sm:table-cell">
                      Forma
                    </th>
                    <th className="px-2 pt-3.5 pb-2.5 text-right font-bold">
                      Valor
                    </th>
                    <th className="px-2 pt-3.5 pb-2.5 font-bold">
                      {tab === "pending" ? "Há" : "Fatura"}
                    </th>
                    <th className="px-5 pt-3.5 pb-2.5">
                      <span className="sr-only">Ações</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((p) => {
                    const days = businessDaysSince(p.paid_on, today);
                    return (
                      <tr
                        key={p.id}
                        data-testid="cash-row"
                        className={`shadow-[inset_0_1px_0_#f3f0ea] ${selected.has(p.id) ? "bg-[#fbfaf7]" : ""} ${p.voided ? "text-[#5b6b7a] line-through" : ""}`}
                      >
                        {tab === "pending" && !readOnly ? (
                          <td className="px-5 py-3">
                            <input
                              type="checkbox"
                              aria-label={`Selecionar ${p.client_name}`}
                              className="accent-[#083050]"
                              checked={selected.has(p.id)}
                              onChange={(e) => {
                                const next = new Set(selected);
                                if (e.target.checked) next.add(p.id);
                                else next.delete(p.id);
                                setSelected(next);
                              }}
                            />
                          </td>
                        ) : null}
                        <td className="px-5 py-3 whitespace-nowrap text-[#4a5b6b]">
                          {p.paid_on === today ? "hoje" : day(p.paid_on)}
                        </td>
                        <td className="px-2 py-3 font-bold">
                          <Link
                            href={`/clientes/${p.client_id}`}
                            className="text-[#0b1f33] no-underline hover:underline"
                          >
                            {p.client_name}
                          </Link>
                        </td>
                        <td className="hidden px-2 py-3 md:table-cell">
                          {paymentItemLabel(
                            p,
                            PAYMENT_KIND_LABEL[p.kind] ?? p.kind,
                          )}
                          {p.note ? (
                            <span className="text-[#5b6b7a]"> · {p.note}</span>
                          ) : null}
                        </td>
                        <td className="hidden px-2 py-3 text-[#4a5b6b] sm:table-cell">
                          {paymentMethodLabel(p.method, p.online)}
                        </td>
                        <td className="px-2 py-3 text-right font-bold whitespace-nowrap">
                          {formatEuros(p.amount_cents)}
                        </td>
                        <td className="px-2 py-3">
                          {p.job ? (
                            <span
                              data-testid="invoice-job"
                              title={p.job.error ?? undefined}
                              className={`mb-1 block w-fit rounded-full px-2 py-0.5 text-xs font-bold ${p.job.status === "failed" ? "bg-[#fbe9e7] text-[#8a1c1c]" : "bg-[#f1f4f8] text-[#33475a]"}`}
                            >
                              {INVOICE_JOB_LABEL[p.job.status]}
                            </span>
                          ) : null}
                          {tab === "pending" ? (
                            days >= INVOICE_WARN_BUSINESS_DAYS ? (
                              <span className="rounded-full bg-[#fbe9e7] px-2 py-0.5 text-xs font-bold text-[#8a1c1c]">
                                {days} dias úteis
                              </span>
                            ) : (
                              <span className="text-[#5b6b7a]">
                                {days === 0
                                  ? "hoje"
                                  : days === 1
                                    ? "1 dia útil"
                                    : `${days} dias úteis`}
                              </span>
                            )
                          ) : (
                            <span className="flex flex-wrap items-center gap-1.5">
                              <InvoiceBadge state={p.state} />
                              {p.invoice ? (
                                <span className="text-xs text-[#5b6b7a]">
                                  {p.invoice.number}
                                </span>
                              ) : null}
                              {p.invoice?.source === "moloni" &&
                              moloni?.live ? (
                                <a
                                  href={`/caixa/fatura/${p.invoice.id}`}
                                  target="_blank"
                                  rel="noopener"
                                  className="text-xs font-semibold text-[#083050] underline"
                                >
                                  PDF
                                </a>
                              ) : null}
                            </span>
                          )}
                        </td>
                        <td className="py-3 pr-3 pl-2 text-right sm:px-5">
                          {readOnly ? null : (
                            // No telemóvel os botões ficam uns por baixo dos outros, sem partir o texto.
                            <span className="inline-flex flex-col items-end gap-1 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end [&>button]:whitespace-nowrap">
                              {p.state === "pending" &&
                              !p.voided &&
                              !busy(p) &&
                              moloni?.enabled ? (
                                <button
                                  type="button"
                                  aria-label="Emitir no Moloni"
                                  className={soft}
                                  onClick={() => {
                                    setChanging(null);
                                    setInvoicing(null);
                                    setEmitting([p.id]);
                                  }}
                                >
                                  <span className="sm:hidden">Moloni</span>
                                  <span className="hidden sm:inline">
                                    Emitir no Moloni
                                  </span>
                                </button>
                              ) : null}
                              {p.state === "pending" &&
                              !p.voided &&
                              !busy(p) ? (
                                <button
                                  type="button"
                                  className={moloni?.enabled ? ghost : soft}
                                  onClick={() => {
                                    setChanging(null);
                                    setEmitting(null);
                                    setInvoicing([p.id]);
                                  }}
                                >
                                  Registar fatura
                                </button>
                              ) : null}
                              {p.job?.status === "failed" ? (
                                <button
                                  type="button"
                                  className={ghost}
                                  disabled={retrying}
                                  onClick={() =>
                                    startRetry(async () => {
                                      const r = await retryInvoiceJob(
                                        p.job!.id,
                                      );
                                      setMsg({ ok: r.ok, text: r.message });
                                    })
                                  }
                                >
                                  Tentar outra vez
                                </button>
                              ) : null}
                              <FixMenu
                                p={p}
                                onMsg={setMsg}
                                onChangeNif={() => {
                                  setInvoicing(null);
                                  setChanging(p);
                                }}
                              />
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                {tab === "pending" ? (
                  <tfoot>
                    <tr className="shadow-[inset_0_1px_0_#ece9e2]">
                      <td
                        colSpan={readOnly ? 4 : 5}
                        className="px-5 py-3.5 text-xs font-bold tracking-[0.08em] text-[#5b6b7a] uppercase"
                      >
                        Total por faturar
                      </td>
                      <td className="px-2 py-3.5 text-right text-base font-extrabold text-[#083050]">
                        {formatEuros(
                          shown.reduce((s, p) => s + p.amount_cents, 0),
                        )}
                      </td>
                      <td colSpan={2} />
                    </tr>
                  </tfoot>
                ) : null}
              </table>
            </div>
          ) : (
            <p className="px-5 py-8 text-center text-sm text-[#5b6b7a]">
              {tab === "pending"
                ? "Nada por faturar."
                : "Sem pagamentos neste período."}
            </p>
          )
        ) : null}

        {tab === "debts" ? (
          data.debtors.length ? (
            <ul aria-label="Clientes com dívida">
              {data.debtors.map((d) => (
                <li
                  key={d.client_id}
                  className="flex items-center justify-between gap-3 px-5 py-3 text-sm shadow-[inset_0_1px_0_#f3f0ea] first:shadow-none"
                >
                  <Link
                    href={`/clientes/${d.client_id}`}
                    className="font-bold text-[#0b1f33] no-underline hover:underline"
                  >
                    {d.client_name}
                  </Link>
                  <span className="flex items-baseline gap-2">
                    {d.pilates_cents ? (
                      <span className="text-xs text-[#5b6b7a]">
                        {d.pilates_cents >= d.debt_cents
                          ? "mensalidades do Pilates"
                          : `inclui Pilates ${formatEuros(d.pilates_cents)}`}
                      </span>
                    ) : null}
                    <span className="font-bold text-[#8a1c1c]">
                      {formatEuros(d.debt_cents)}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-5 py-8 text-center text-sm text-[#5b6b7a]">
              Ninguém deve nada.
            </p>
          )
        ) : null}

        {tab === "online" && online ? (
          <OnlinePaymentsList rows={online} readOnly={readOnly} />
        ) : null}

        {tab === "methods" ? (
          <div className="flex flex-col gap-3 px-5 py-5">
            {(Object.keys(ANY_METHOD_LABEL) as AnyPaymentMethod[]).map((m) => {
              const v = t.byMethod[m] ?? 0;
              return (
                <div key={m} className="flex max-w-xl flex-col gap-1">
                  <div className="flex justify-between text-sm">
                    <span>{ANY_METHOD_LABEL[m]}</span>
                    <strong>{formatEuros(v)}</strong>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#f0ede6]">
                    <div
                      className="h-1.5 rounded-full bg-[#083050]"
                      style={{
                        width: t.total ? `${(v / t.total) * 100}%` : 0,
                      }}
                    />
                  </div>
                </div>
              );
            })}
            <p className="flex max-w-xl justify-between border-t border-[#f0ede6] pt-3 text-sm">
              <span>Dinheiro para contar na caixa</span>
              <strong>{formatEuros(t.byMethod.cash ?? 0)}</strong>
            </p>
            <Link
              href="/caixa/fecho"
              className="w-fit rounded-lg bg-[#f1f4f8] px-3 py-2 text-[13px] font-bold text-[#083050]"
            >
              Contar e fechar a caixa ›
            </Link>
          </div>
        ) : null}
      </section>
    </div>
  );
}
