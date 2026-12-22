"use client";

import { useId, useState } from "react";
import {
  addStockMove,
  saveProduct,
  saveStockSettings,
} from "@/app/(equipa)/definicoes/produtos/actions";
import {
  productDraft,
  STOCK_STATE_LABEL,
  stockState,
  vatLabel,
  VAT_CHOICES,
  type Product,
  type ProductInput,
  type StockMoveInput,
} from "@/lib/billing/products";
import { formatEuros } from "@/lib/money";
import {
  btnPrimary,
  btnSecondary,
  inputCls,
  SaveMessage,
  useSave,
} from "./useSave";

const STATE_CLS = {
  negative: "bg-[#fdecec] text-[#8a1c1c]",
  low: "bg-[#fff4e0] text-[#7a4b00]",
  ok: "bg-[#e8f4ee] text-[#1f5139]",
} as const;

function Fields({
  d,
  onChange,
  label,
}: {
  d: ProductInput;
  onChange: (d: ProductInput) => void;
  label: string;
}) {
  return (
    <div className="grid grid-cols-2 gap-3 text-sm sm:flex sm:flex-wrap sm:items-end">
      <label className="col-span-2 flex min-w-[12rem] flex-1 flex-col gap-1">
        Nome
        <input
          className={inputCls}
          aria-label={`${label}: nome`}
          placeholder="Ex.: Creme de massagem 200 ml"
          maxLength={120}
          value={d.name}
          onChange={(e) => onChange({ ...d, name: e.target.value })}
        />
      </label>
      <label className="flex flex-col gap-1 sm:w-28">
        Referência
        <input
          className={inputCls}
          aria-label={`${label}: referência`}
          maxLength={40}
          value={d.reference}
          onChange={(e) => onChange({ ...d, reference: e.target.value })}
        />
      </label>
      <label className="flex flex-col gap-1 sm:w-28">
        Preço (€)
        <input
          className={inputCls}
          inputMode="decimal"
          aria-label={`${label}: preço`}
          placeholder="12,50"
          value={d.price}
          onChange={(e) => onChange({ ...d, price: e.target.value })}
        />
      </label>
      <label className="col-span-2 flex flex-col gap-1 sm:w-56">
        IVA
        <select
          className={inputCls}
          aria-label={`${label}: IVA`}
          value={d.vat}
          onChange={(e) => onChange({ ...d, vat: e.target.value })}
        >
          {VAT_CHOICES.map((c) => (
            <option key={c.value} value={c.value} disabled={!c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 sm:w-24">
        Mínimo
        <input
          className={inputCls}
          inputMode="numeric"
          aria-label={`${label}: stock mínimo`}
          value={d.minStock}
          onChange={(e) => onChange({ ...d, minStock: e.target.value })}
        />
      </label>
      <label className="flex h-11 items-center gap-2">
        <input
          type="checkbox"
          checked={d.isActive}
          aria-label={`${label}: ativo`}
          onChange={(e) => onChange({ ...d, isActive: e.target.checked })}
        />
        Ativo
      </label>
    </div>
  );
}

function StockForm({ product }: { product: Product }) {
  const id = useId();
  const empty: StockMoveInput = { kind: "in", qty: "", cost: "", reason: "" };
  const [m, setM] = useState(empty);
  const { msg, pending, run } = useSave();
  return (
    <form
      className="flex flex-col gap-3 rounded-xl bg-[#f6f5f1] p-3 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          const r = await addStockMove(product.id, m);
          if (r.ok) setM({ ...empty, kind: m.kind });
          return r;
        });
      }}
    >
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1" htmlFor={`${id}-k`}>
          Movimento
          <select
            id={`${id}-k`}
            className={`${inputCls} bg-white`}
            aria-label={`${product.name}: movimento`}
            value={m.kind}
            onChange={(e) =>
              setM({ ...m, kind: e.target.value as StockMoveInput["kind"] })
            }
          >
            <option value="in">Entrada (compra)</option>
            <option value="adjust">Acerto (contagem, partiu…)</option>
          </select>
        </label>
        <label className="flex w-24 flex-col gap-1">
          {m.kind === "in" ? "Unidades" : "+ / −"}
          <input
            className={`${inputCls} bg-white`}
            inputMode="numeric"
            aria-label={`${product.name}: unidades`}
            placeholder={m.kind === "in" ? "10" : "-1"}
            value={m.qty}
            onChange={(e) => setM({ ...m, qty: e.target.value })}
          />
        </label>
        {m.kind === "in" ? (
          <label className="flex w-32 flex-col gap-1">
            Custo cada (€)
            <input
              className={`${inputCls} bg-white`}
              inputMode="decimal"
              aria-label={`${product.name}: custo`}
              placeholder="opcional"
              value={m.cost}
              onChange={(e) => setM({ ...m, cost: e.target.value })}
            />
          </label>
        ) : (
          <label className="flex min-w-[10rem] flex-1 flex-col gap-1">
            Motivo
            <input
              className={`${inputCls} bg-white`}
              aria-label={`${product.name}: motivo`}
              maxLength={200}
              value={m.reason}
              onChange={(e) => setM({ ...m, reason: e.target.value })}
            />
          </label>
        )}
        <button type="submit" disabled={pending} className={btnSecondary}>
          Registar
        </button>
      </div>
      <SaveMessage msg={msg} testId="stock-result" />
    </form>
  );
}

function Row({ product }: { product: Product }) {
  const [d, setD] = useState(productDraft(product));
  const [open, setOpen] = useState(false);
  const { msg, pending, run, clear } = useSave();
  const dirty = JSON.stringify(d) !== JSON.stringify(productDraft(product));
  const state = stockState(product.stock, product.min_stock);
  return (
    <li
      aria-label={product.name}
      data-testid="product-row"
      className="flex flex-col gap-3 py-4"
      style={{ opacity: product.is_active ? 1 : 0.7 }}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-semibold">{product.name}</span>
        <span className="text-sm text-[#5b6b7a]">
          {formatEuros(product.price_cents)} · {vatLabel(product)}
          {product.is_active ? "" : " · desativado"}
        </span>
        <span className="ml-auto flex items-center gap-2">
          <span
            data-testid="product-stock"
            className="text-lg font-semibold tabular-nums"
          >
            {product.stock}
          </span>
          <span
            data-testid="product-state"
            className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATE_CLS[state]}`}
          >
            {STOCK_STATE_LABEL[state]}
          </span>
        </span>
      </div>
      <StockForm product={product} />
      <button
        type="button"
        className="self-start text-sm font-semibold text-[#083050] underline-offset-2 hover:underline"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {open ? "Fechar" : `Editar ${product.name}`}
      </button>
      {open ? (
        <div className="flex flex-col gap-2">
          <Fields
            d={d}
            label={product.name}
            onChange={(n) => {
              clear();
              setD(n);
            }}
          />
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              className={btnSecondary}
              disabled={pending || !dirty}
              onClick={() =>
                run(() => saveProduct({ id: product.id, values: d }))
              }
            >
              Guardar {product.name}
            </button>
            {msg ? <SaveMessage msg={msg} /> : null}
          </div>
        </div>
      ) : null}
    </li>
  );
}

export function ProductsEditor({
  products,
  blockWithoutStock,
}: {
  products: Product[];
  blockWithoutStock: boolean;
}) {
  const [nd, setNd] = useState(productDraft());
  const { msg, pending, run } = useSave();
  const setting = useSave();
  const toCheck = products.filter((p) => p.is_active && p.stock < 0).length;
  const low = products.filter(
    (p) => p.is_active && p.stock >= 0 && p.stock <= p.min_stock,
  ).length;

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-[#5b6b7a]">
        Produtos vendidos na receção (cremes, ligaduras, material de
        exercício…). Vendem-se na Caixa com «+ Produto» e o stock desce sozinho;
        anular o pagamento devolve-o. Entradas e acertos ficam no histórico
        (nada se apaga). O IVA escolhe-se em cada produto: pergunta ao
        contabilista se tiveres dúvidas.
      </p>
      {toCheck || low ? (
        <p
          role="status"
          data-testid="stock-summary"
          className="rounded-xl bg-[#fff4e0] p-3 text-sm text-[#7a4b00]"
        >
          {toCheck
            ? `${toCheck} ${toCheck === 1 ? "produto para" : "produtos para"} conferir (vendeu-se mais do que estava registado). `
            : ""}
          {low
            ? `${low} ${low === 1 ? "produto" : "produtos"} com pouco stock.`
            : ""}
        </p>
      ) : null}
      {products.length ? (
        <ul className="flex flex-col divide-y divide-[#ece9e2]">
          {products.map((p) => (
            <Row key={p.id} product={p} />
          ))}
        </ul>
      ) : (
        <p className="text-sm">Ainda não há produtos.</p>
      )}
      <form
        className="flex flex-col gap-3 rounded-xl bg-[#f6f5f1] p-4"
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            const r = await saveProduct({ values: nd });
            if (r.ok) setNd(productDraft());
            return r;
          });
        }}
      >
        <span className="font-semibold">Novo produto</span>
        <Fields d={nd} onChange={setNd} label="Novo produto" />
        <SaveMessage msg={msg} testId="product-result" />
        <button
          type="submit"
          disabled={pending}
          className={`${btnPrimary} self-start`}
        >
          Acrescentar produto
        </button>
      </form>
      <div className="flex flex-col gap-2 text-sm">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            defaultChecked={blockWithoutStock}
            aria-label="Não vender sem stock"
            onChange={(e) =>
              setting.run(() => saveStockSettings(e.target.checked))
            }
          />
          Não deixar vender um produto sem stock (por omissão vende-se na mesma
          e aparece «Conferir stock»)
        </label>
        <SaveMessage msg={setting.msg} />
      </div>
    </div>
  );
}
