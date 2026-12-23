"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import {
  checkoutSale,
  discardSaleDraft,
  loadSaleContext,
  loadSaleDraft,
  saveSaleDraft,
  type OpenDraft,
  type SaleResult,
} from "@/app/(equipa)/caixa/actions";
import type { ClientHit } from "@/app/(equipa)/agenda/actions";
import { ClientPicker } from "@/components/agenda/ClientPicker";
import {
  appointmentLine,
  finalConsumerAllowed,
  otherLine,
  packLine,
  productLine,
  restoreDraft,
  stockWarning,
  withQty,
  SALE_METHODS,
  saleTotal,
  serviceLine,
  type SaleContext,
  type SaleLine,
  type SaleMethod,
} from "@/lib/billing/sale";
import { formatEuros } from "@/lib/money";
import { formatShortDateTime } from "@/lib/time/format";

const field =
  "h-10 rounded-[10px] border-0 bg-[#f6f5f1] px-3 text-sm shadow-[inset_0_0_0_1px_#e6e2d9] outline-none focus:ring-4 focus:ring-[#083050]/20";
const addBtn =
  "h-10 rounded-[10px] bg-[#f1f4f8] px-3 text-sm font-semibold text-[#083050] disabled:opacity-50";

// Opção escolhida (rádio dentro de um "botão").
const choice = (on: boolean) =>
  `flex min-h-10 items-center gap-2 rounded-[10px] px-3 py-2 text-sm ${on ? "bg-[#f1f4f8] font-semibold shadow-[inset_0_0_0_2px_#083050]" : "bg-[#f6f5f1]"}`;

const when = (iso: string) => formatShortDateTime(new Date(iso));

/**
 * Venda rápida (como a "Caixa" do Zappy): abre da janela da marcação, já com a marcação,
 * ou do botão redondo da agenda, escolhendo o cliente. Junta serviços, packs ou outra
 * coisa, escolhe a forma de pagamento (ou dívida) e emite logo a fatura-recibo.
 */
export function SaleDialog({
  client: initialClient,
  appointmentId,
  canCreateClient = false,
  resumeDraft = false,
  onClose,
  onDone,
}: {
  client: { id: string; name: string } | null;
  appointmentId?: string;
  canCreateClient?: boolean;
  /** Abrir já com a venda guardada deste cliente (lista «Vendas a meio» da Caixa). */
  resumeDraft?: boolean;
  onClose: () => void;
  onDone?: () => void;
}) {
  const uid = useId();
  const [client, setClient] = useState<ClientHit | null>(
    initialClient
      ? {
          id: initialClient.id,
          name: initialClient.name,
          phone: null,
          email: null,
        }
      : null,
  );
  const [ctx, setCtx] = useState<SaleContext | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [lines, setLines] = useState<SaleLine[]>([]);
  const [method, setMethod] = useState<SaleMethod | null>(null);
  // Emitir já (por omissão quando o Moloni está ligado) ou só registar o pagamento.
  const [issueNow, setIssueNow] = useState(true);
  // Fatura impressa na receção ou enviada por email (email por omissão, se houver).
  const [delivery, setDelivery] = useState<"print" | "email">("print");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<SaleResult | null>(null);
  // Venda a meio guardada deste cliente: oferecida ao abrir; `draftId` = a que se está a acabar.
  const [draft, setDraft] = useState<OpenDraft | null>(null);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [dropped, setDropped] = useState(0);
  const [pending, start] = useTransition();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const clientId = client?.id ?? null;
  useEffect(() => {
    if (!clientId) return;
    let live = true;
    Promise.all([
      loadSaleContext(clientId, appointmentId),
      loadSaleDraft(clientId),
    ]).then(([c, saved]) => {
      if (!live) return;
      if (!c) {
        setLoadError(true);
        return;
      }
      setCtx(c);
      setDelivery(c.client.has_email ? "email" : "print");
      setIssueNow(Boolean(c.invoicing?.enabled));
      const first = appointmentId
        ? c.due.find((d) => d.id === appointmentId)
        : null;
      if (saved && resumeDraft) {
        const back = restoreDraft(saved.lines, c, when);
        setLines(back.lines);
        setDropped(back.dropped);
        setMethod((saved.method as SaleMethod | null) ?? null);
        setDraftId(saved.id);
      } else {
        setDraft(saved);
        setLines(first ? [appointmentLine(first, when(first.starts_at))] : []);
      }
    });
    return () => {
      live = false;
    };
  }, [clientId, appointmentId, resumeDraft]);

  function resume() {
    if (!draft || !ctx) return;
    const back = restoreDraft(draft.lines, ctx, when);
    setLines(back.lines);
    setDropped(back.dropped);
    setMethod((draft.method as SaleMethod | null) ?? null);
    setDraftId(draft.id);
    setDraft(null);
  }

  function discard() {
    if (!draft) return;
    const id = draft.id;
    start(async () => {
      const r = await discardSaleDraft(id);
      if (r.ok) setDraft(null);
      else setError(r.message);
    });
  }

  function saveForLater() {
    if (!client || !lines.length) return;
    setError(null);
    start(async () => {
      const r = await saveSaleDraft({ clientId: client.id, lines, method });
      if (!r.ok) setError(r.message);
      else {
        setDone({
          ok: true,
          message:
            "Venda guardada para depois. Está na Caixa, em «Vendas a meio» (e volta a aparecer ao abrir a Caixa deste cliente).",
        });
        onDone?.();
      }
    });
  }

  const total = saleTotal(lines);
  const debt = method === "debt";
  const moloni = Boolean(ctx?.invoicing?.enabled);
  const invoiceNow = moloni && issueNow && !debt;
  // Com NIF na ficha não há limite; a consumidor final só abaixo do limite.
  const finalOk =
    Boolean(ctx?.client.invoice_nif) ||
    finalConsumerAllowed(
      total,
      ctx?.invoicing?.final_consumer_max_cents ?? 100000,
    );
  const dueLeft = (ctx?.due ?? []).filter(
    (d) => !lines.some((l) => l.kind === "appointment" && l.id === d.id),
  );
  const disciplines = [
    ...new Set((ctx?.services ?? []).map((s) => s.discipline)),
  ];

  function update(key: string, patch: Partial<SaleLine>) {
    setLines((ls) =>
      ls.map((l) => (l.key === key ? ({ ...l, ...patch } as SaleLine) : l)),
    );
  }

  function submit(invoice: boolean) {
    if (!client || !method) return;
    setError(null);
    // Para imprimir, o separador abre-se já (no clique), senão o navegador bloqueia-o;
    // quando a fatura estiver emitida, mostra o PDF. Sem fatura emitida, fecha-se.
    const printTab =
      invoice && delivery === "print" ? window.open("", "_blank") : null;
    if (printTab) {
      printTab.document.title = "Fatura-recibo";
      printTab.document.body.textContent = "A emitir a fatura-recibo…";
    }
    start(async () => {
      const r = await checkoutSale({
        clientId: client.id,
        lines,
        method,
        invoice,
        delivery,
        draftId,
      });
      if (r.ok && r.invoiceId && printTab)
        printTab.location.href = `/caixa/fatura/${r.invoiceId}`;
      else printTab?.close();
      if (!r.ok) setError(r.message);
      else {
        setDone(r);
        onDone?.();
      }
    });
  }

  return (
    <div
      className="glass-scrim fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto px-4 py-10"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${uid}-k ${uid}-t`}
        className="w-full max-w-2xl overflow-hidden rounded-[22px] bg-white shadow-2xl"
      >
        <div className="flex items-start gap-4 border-b border-[#ece9e2] px-6 py-5">
          <div className="min-w-0 flex-1">
            <p
              id={`${uid}-k`}
              className="text-xs font-bold tracking-wide text-[#5b6b7a] uppercase"
            >
              Caixa
            </p>
            <h2 id={`${uid}-t`} className="mt-0.5 text-2xl font-semibold">
              {ctx ? ctx.client.name : client ? client.name : "Nova venda"}
            </h2>
            {ctx?.client.nif ? (
              <p className="mt-0.5 text-sm text-[#5b6b7a]">
                NIF {ctx.client.nif}
              </p>
            ) : null}
            {ctx?.insurance ? (
              <p
                data-testid="sale-insurance"
                className="mt-0.5 text-sm text-[#083050]"
              >
                {ctx.insurance}
              </p>
            ) : null}
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="flex size-11 items-center justify-center rounded-xl bg-[#f1f3f6]"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#0b1f33"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        {done ? (
          <div className="flex flex-col gap-4 px-6 py-6">
            <p
              role="status"
              data-testid="sale-result"
              className="rounded-2xl bg-[#e8f4ee] px-4 py-3 text-sm text-[#1f5139]"
            >
              {done.message}
            </p>
            <div className="flex flex-wrap gap-2">
              {done.invoiceId ? (
                <a
                  href={`/caixa/fatura/${done.invoiceId}`}
                  target="_blank"
                  rel="noopener"
                  className="flex h-11 items-center rounded-xl bg-[#083050] px-4 text-sm font-bold text-white"
                >
                  Abrir a fatura (PDF) para imprimir
                </a>
              ) : null}
              <button
                type="button"
                onClick={onClose}
                className={`${addBtn} h-11`}
              >
                Feito
              </button>
            </div>
          </div>
        ) : !client ? (
          <div className="flex flex-col gap-3 px-6 py-6">
            <p className="text-sm font-semibold">Cliente</p>
            <ClientPicker
              value={client}
              onChange={setClient}
              canCreate={canCreateClient}
            />
          </div>
        ) : loadError ? (
          <p role="alert" className="px-6 py-6 text-sm text-[#8a1c1c]">
            Não foi possível abrir a caixa deste cliente.
          </p>
        ) : !ctx ? (
          <p className="px-6 py-6 text-sm text-[#5b6b7a]">A carregar…</p>
        ) : (
          <div className="flex flex-col gap-5 px-6 py-5">
            {draft ? (
              <div
                className="flex flex-wrap items-center gap-2 rounded-2xl bg-[#fff4e0] px-4 py-3 text-sm text-[#5c3a00]"
                data-testid="sale-draft-offer"
              >
                <span className="min-w-0 flex-1">
                  Há uma venda guardada
                  {draft.updated_by_name
                    ? ` por ${draft.updated_by_name}`
                    : ""}{" "}
                  ({when(draft.updated_at)} · {formatEuros(draft.total_cents)}).
                </span>
                <button
                  type="button"
                  className={`${addBtn} bg-white`}
                  onClick={resume}
                  disabled={pending}
                >
                  Continuar essa venda
                </button>
                <button
                  type="button"
                  className="h-10 rounded-[10px] px-3 text-sm font-semibold text-[#5c3a00] hover:bg-white/60"
                  onClick={discard}
                  disabled={pending}
                >
                  Descartar
                </button>
              </div>
            ) : null}
            {draftId ? (
              <p
                className="rounded-2xl bg-[#f1f4f8] px-4 py-3 text-sm text-[#083050]"
                data-testid="sale-draft-resumed"
              >
                A continuar a venda guardada.
                {dropped
                  ? ` ${dropped === 1 ? "Uma linha já não está disponível" : `${dropped} linhas já não estão disponíveis`} (já paga ou desativada) e ficou de fora.`
                  : ""}
              </p>
            ) : null}
            {/* Linhas da venda */}
            <section
              aria-label="Linhas da venda"
              className="flex flex-col gap-2"
            >
              {lines.length ? (
                <ul className="flex flex-col divide-y divide-[#f0ede6] rounded-2xl bg-[#fbfaf7] shadow-[inset_0_0_0_1px_#efebe4]">
                  {lines.map((l) => (
                    <li
                      key={l.key}
                      data-testid="sale-line"
                      className="flex flex-wrap items-center gap-3 px-4 py-3"
                    >
                      {l.kind === "other" ? (
                        <input
                          aria-label="Descrição"
                          placeholder="Descrição (ex.: bola de pilates)"
                          className={`${field} min-w-0 flex-1`}
                          value={l.label}
                          maxLength={200}
                          onChange={(e) =>
                            update(l.key, { label: e.target.value })
                          }
                        />
                      ) : (
                        <span className="min-w-0 flex-1 basis-full text-sm font-semibold sm:basis-0">
                          {l.label}
                          <span className="block text-xs font-normal text-[#5b6b7a]">
                            {l.kind === "appointment"
                              ? "Marcação"
                              : l.kind === "pack"
                                ? "Pack (fica vendido)"
                                : l.kind === "product"
                                  ? `Produto · ${formatEuros(l.unit)} cada`
                                  : "Serviço sem marcação"}
                          </span>
                        </span>
                      )}
                      {l.kind === "product" ? (
                        <label className="flex items-center gap-1 text-sm">
                          <span className="text-[#5b6b7a]">Qtd.</span>
                          <input
                            aria-label={`Quantidade de ${l.label}`}
                            inputMode="numeric"
                            className={`${field} w-14 text-right`}
                            value={l.qty}
                            maxLength={2}
                            onChange={(e) =>
                              setLines((ls) =>
                                ls.map((x) =>
                                  x.key === l.key
                                    ? withQty(x, e.target.value)
                                    : x,
                                ),
                              )
                            }
                          />
                        </label>
                      ) : null}
                      <label className="flex items-center gap-1 text-sm">
                        <input
                          aria-label={`Valor de ${l.label || "Outro"}`}
                          inputMode="decimal"
                          className={`${field} w-24 text-right`}
                          value={debt ? "" : l.amount}
                          disabled={debt}
                          placeholder={debt ? "—" : "0,00"}
                          onChange={(e) =>
                            update(l.key, { amount: e.target.value })
                          }
                        />
                        €
                      </label>
                      {stockWarning(l) ? (
                        <p
                          className="order-last basis-full rounded-lg bg-[#fff4e0] px-3 py-2 text-xs text-[#7a4b00]"
                          data-testid="sale-stock-warning"
                        >
                          {stockWarning(l)}
                        </p>
                      ) : null}
                      <button
                        type="button"
                        aria-label={`Tirar ${l.label || "Outro"}`}
                        className="flex size-9 items-center justify-center rounded-lg text-[#5b6b7a] hover:bg-[#f1f4f8]"
                        onClick={() =>
                          setLines((ls) => ls.filter((x) => x.key !== l.key))
                        }
                      >
                        ✕
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded-2xl bg-[#fbfaf7] px-4 py-4 text-sm text-[#5b6b7a]">
                  Junta o que o cliente vai pagar.
                </p>
              )}

              <div className="flex flex-wrap gap-2">
                {dueLeft.length ? (
                  <select
                    aria-label="Juntar marcação por pagar"
                    className={`${addBtn} max-w-full`}
                    value=""
                    onChange={(e) => {
                      const d = dueLeft.find((x) => x.id === e.target.value);
                      if (d)
                        setLines((ls) => [
                          ...ls,
                          appointmentLine(d, when(d.starts_at)),
                        ]);
                    }}
                  >
                    <option value="">
                      + Marcação por pagar ({dueLeft.length})
                    </option>
                    {dueLeft.map((d) => (
                      <option key={d.id} value={d.id}>
                        {when(d.starts_at)} · {d.service} ·{" "}
                        {formatEuros(d.due_cents)}
                      </option>
                    ))}
                  </select>
                ) : null}
                <select
                  aria-label="Juntar serviço"
                  className={addBtn}
                  value=""
                  onChange={(e) => {
                    const s = ctx.services.find((x) => x.id === e.target.value);
                    if (s) setLines((ls) => [...ls, serviceLine(s)]);
                  }}
                >
                  <option value="">+ Serviço</option>
                  {disciplines.map((d) => (
                    <optgroup key={d} label={d}>
                      {ctx.services
                        .filter((s) => s.discipline === d)
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} — {formatEuros(s.price_cents)}
                          </option>
                        ))}
                    </optgroup>
                  ))}
                </select>
                {ctx.packs.length ? (
                  <select
                    aria-label="Juntar pack"
                    className={addBtn}
                    value=""
                    onChange={(e) => {
                      const p = ctx.packs.find((x) => x.id === e.target.value);
                      if (p) setLines((ls) => [...ls, packLine(p)]);
                    }}
                  >
                    <option value="">+ Pack</option>
                    {ctx.packs.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — {formatEuros(p.price_cents)}
                      </option>
                    ))}
                  </select>
                ) : null}
                {ctx.products?.length && !debt ? (
                  <select
                    aria-label="Juntar produto"
                    className={`${addBtn} max-w-full`}
                    value=""
                    onChange={(e) => {
                      const p = ctx.products?.find(
                        (x) => x.id === e.target.value,
                      );
                      if (p) setLines((ls) => [...ls, productLine(p)]);
                    }}
                  >
                    <option value="">+ Produto</option>
                    {ctx.products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — {formatEuros(p.price_cents)} ({p.stock} em
                        stock)
                      </option>
                    ))}
                  </select>
                ) : null}
                <button
                  type="button"
                  className={addBtn}
                  onClick={() => setLines((ls) => [...ls, otherLine()])}
                >
                  + Outro
                </button>
              </div>
              {ctx.debt_cents > 0 ? (
                <p className="text-xs text-[#5c3a00]">
                  Este cliente tem {formatEuros(ctx.debt_cents)} em dívida (as
                  marcações por pagar estão em «+ Marcação por pagar»).
                </p>
              ) : null}
            </section>

            {/* Total e forma de pagamento */}
            <div className="flex items-end justify-between gap-4 border-t border-[#f0ede6] pt-4">
              <span className="text-sm text-[#5b6b7a]">
                Total
                <span className="block text-xs">
                  {lines.some(
                    (l) =>
                      l.kind === "product" &&
                      ctx.products?.find((p) => p.id === l.id)?.vat_percent,
                  )
                    ? "com IVA nos produtos que o têm"
                    : "isento de IVA"}
                </span>
              </span>
              <strong data-testid="sale-total" className="text-3xl">
                {debt ? "—" : formatEuros(total)}
              </strong>
            </div>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1.5 text-xs font-bold text-[#33475a]">
                Forma de pagamento
              </legend>
              <div className="flex flex-wrap gap-2">
                {SALE_METHODS.map((m) => (
                  <label
                    key={m.id}
                    className={`flex h-11 cursor-pointer items-center gap-2 rounded-[10px] px-3.5 text-sm ${
                      method === m.id
                        ? "bg-[#f1f4f8] font-semibold shadow-[inset_0_0_0_2px_#083050]"
                        : "bg-[#f6f5f1]"
                    }`}
                  >
                    <input
                      type="radio"
                      name={`${uid}-m`}
                      checked={method === m.id}
                      onChange={() => setMethod(m.id)}
                      className="accent-[#083050]"
                    />
                    {m.label}
                  </label>
                ))}
              </div>
              {debt ? (
                <p className="text-xs text-[#5b6b7a]">
                  Nada é cobrado agora: as marcações de hoje (ou antes) passam a
                  «Concluída» e ficam na conta do cliente; os packs ficam
                  vendidos por pagar.
                </p>
              ) : null}
            </fieldset>

            {/* Fatura: emitir já ou só registar o pagamento (faturar mais tarde). */}
            {!debt ? (
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-1.5 text-xs font-bold text-[#33475a]">
                  Fatura
                </legend>
                <div className="flex flex-wrap gap-2">
                  <label
                    className={`${choice(issueNow)} ${moloni ? "" : "opacity-60"}`}
                  >
                    <input
                      type="radio"
                      name={`${uid}-i`}
                      checked={issueNow}
                      disabled={!moloni}
                      onChange={() => setIssueNow(true)}
                      className="accent-[#083050]"
                    />
                    Emitir fatura-recibo agora
                  </label>
                  <label className={choice(!issueNow)}>
                    <input
                      type="radio"
                      name={`${uid}-i`}
                      checked={!issueNow}
                      onChange={() => setIssueNow(false)}
                      className="accent-[#083050]"
                    />
                    Só registar o pagamento (faturar mais tarde)
                  </label>
                </div>
                {!moloni ? (
                  <p className="text-xs text-[#5b6b7a]">
                    Para emitir daqui, liga a faturação no Moloni em Definições
                    → Faturação. Até lá o pagamento fica «Por faturar».
                  </p>
                ) : !issueNow ? (
                  <p className="text-xs text-[#5b6b7a]">
                    O pagamento fica registado e «Por faturar»: a fatura
                    emite-se depois na Caixa.
                  </p>
                ) : null}

                {moloni && issueNow ? (
                  <>
                    <p
                      className="text-xs text-[#5b6b7a]"
                      data-testid="sale-invoice-nif"
                    >
                      {ctx.client.invoice_nif
                        ? `Com o NIF da ficha: ${ctx.client.invoice_nif}.`
                        : "Sem NIF na ficha: sai a consumidor final."}
                    </p>
                    {!finalOk ? (
                      <p className="text-xs text-[#8a1c1c]">
                        A partir de{" "}
                        {formatEuros(
                          ctx.invoicing?.final_consumer_max_cents ?? 100000,
                        )}{" "}
                        a fatura tem de levar o NIF: acrescenta-o na ficha do
                        cliente.
                      </p>
                    ) : null}
                    <div
                      role="radiogroup"
                      aria-label="Entrega da fatura"
                      className="flex flex-wrap gap-2"
                    >
                      <label className={choice(delivery === "print")}>
                        <input
                          type="radio"
                          name={`${uid}-d`}
                          checked={delivery === "print"}
                          onChange={() => setDelivery("print")}
                          className="accent-[#083050]"
                        />
                        Imprimir
                      </label>
                      <label
                        className={`${choice(delivery === "email")} ${ctx.client.has_email ? "" : "opacity-60"}`}
                      >
                        <input
                          type="radio"
                          name={`${uid}-d`}
                          checked={delivery === "email"}
                          disabled={!ctx.client.has_email}
                          onChange={() => setDelivery("email")}
                          className="accent-[#083050]"
                        />
                        Enviar por email
                      </label>
                    </div>
                    <p className="text-xs text-[#5b6b7a]">
                      {delivery === "print"
                        ? "O PDF abre-se num separador novo, pronto a imprimir."
                        : "A fatura segue sozinha para o email da ficha."}
                      {!ctx.client.has_email
                        ? " Sem email na ficha: só se pode imprimir."
                        : ""}
                    </p>
                  </>
                ) : null}
              </fieldset>
            ) : null}

            {error ? (
              <p role="alert" className="text-sm text-[#8a1c1c]">
                {error}
              </p>
            ) : null}

            <div className="flex flex-wrap gap-2 border-t border-[#f0ede6] pt-4">
              <button
                type="button"
                disabled={
                  pending ||
                  !method ||
                  !lines.length ||
                  (invoiceNow && !finalOk)
                }
                onClick={() => submit(invoiceNow)}
                className="h-12 rounded-xl bg-[#083050] px-5 text-sm font-bold text-white disabled:opacity-50"
              >
                {pending
                  ? "A registar…"
                  : debt
                    ? "Deixar em dívida"
                    : invoiceNow
                      ? "Pagar e emitir fatura-recibo"
                      : "Registar pagamento"}
              </button>
              <button
                type="button"
                disabled={pending || !lines.length}
                onClick={saveForLater}
                className="h-12 rounded-xl bg-[#f1f4f8] px-4 text-sm font-bold text-[#083050] disabled:opacity-50"
                data-testid="sale-save-draft"
              >
                Guardar para depois
              </button>
              {!method ? (
                <p className="self-center text-xs text-[#5b6b7a]">
                  Escolhe a forma de pagamento.
                </p>
              ) : null}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
