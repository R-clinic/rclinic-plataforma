"use client";

import { useId, useState } from "react";
import { savePilatesProduct } from "@/app/(equipa)/definicoes/catalog-actions";
import {
  btnPrimary,
  btnSecondary,
  inputCls,
  SaveMessage,
  useSave,
} from "@/components/settings/useSave";
import { formatEuros } from "@/lib/money";
import {
  PRODUCT_KIND_LABEL,
  PRODUCT_KINDS,
  type PilatesProduct,
  type PilatesProductKind,
} from "@/lib/pilates/products";

const euros = (c: number | null) =>
  c === null ? "" : (c / 100).toFixed(2).replace(".", ",");

function ProductRow({ p }: { p: PilatesProduct }) {
  const uid = useId();
  const { msg, pending, run } = useSave();
  const [name, setName] = useState(p.name);
  const [price, setPrice] = useState(euros(p.priceCents));
  const [active, setActive] = useState(p.isActive);
  return (
    <li
      className={`shadow-card flex flex-col gap-2 rounded-xl bg-white p-3 ${p.isActive ? "" : "opacity-70"}`}
    >
      <form
        aria-label={`Editar ${p.name}`}
        className="flex flex-wrap items-end gap-3 text-sm"
        onSubmit={(e) => {
          e.preventDefault();
          run(() =>
            savePilatesProduct({
              id: p.id,
              values: {
                kind: p.kind,
                classesPerWeek: String(p.classesPerWeek ?? ""),
                name,
                price,
                isActive: active,
              },
            }),
          );
        }}
      >
        <span className="w-32 text-xs font-semibold tracking-wide text-[#4a5b6b] uppercase">
          {PRODUCT_KIND_LABEL[p.kind]}
          {p.classesPerWeek ? ` ${p.classesPerWeek}×` : ""}
        </span>
        <label
          htmlFor={`${uid}-n`}
          className="flex min-w-[14rem] flex-1 flex-col gap-1 font-semibold"
        >
          Nome
          <input
            id={`${uid}-n`}
            className={inputCls}
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label
          htmlFor={`${uid}-p`}
          className="flex flex-col gap-1 font-semibold"
        >
          Preço (€)
          <input
            id={`${uid}-p`}
            className={`${inputCls} w-28`}
            inputMode="decimal"
            value={price}
            placeholder={p.kind === "adjustment" ? "calculado" : "0,00"}
            onChange={(e) => setPrice(e.target.value)}
          />
        </label>
        <label
          htmlFor={`${uid}-a`}
          className="flex h-11 items-center gap-2 font-semibold"
        >
          <input
            id={`${uid}-a`}
            type="checkbox"
            className="size-4"
            checked={active}
            onChange={(e) => setActive(e.target.checked)}
          />
          Ativo
        </label>
        <button type="submit" disabled={pending} className={btnSecondary}>
          Guardar
        </button>
      </form>
      <SaveMessage msg={msg} />
    </li>
  );
}

function NewProduct() {
  const uid = useId();
  const { msg, pending, run } = useSave();
  const [kind, setKind] = useState<PilatesProductKind>("monthly");
  const [cpw, setCpw] = useState("4");
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  return (
    <form
      aria-label="Novo artigo do Pilates"
      className="flex flex-col gap-3 rounded-xl bg-[#f6f5f1] p-4 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          const r = await savePilatesProduct({
            values: { kind, classesPerWeek: cpw, name, price, isActive: true },
          });
          if (r.ok) {
            setName("");
            setPrice("");
          }
          return r;
        });
      }}
    >
      <h3 className="text-base font-semibold">Novo artigo</h3>
      <div className="flex flex-wrap items-end gap-3">
        <label
          htmlFor={`${uid}-k`}
          className="flex flex-col gap-1 font-semibold"
        >
          Tipo
          <select
            id={`${uid}-k`}
            className={inputCls}
            value={kind}
            onChange={(e) => setKind(e.target.value as PilatesProductKind)}
          >
            {PRODUCT_KINDS.map((k) => (
              <option key={k} value={k}>
                {PRODUCT_KIND_LABEL[k]}
              </option>
            ))}
          </select>
        </label>
        {kind === "monthly" && (
          <label
            htmlFor={`${uid}-c`}
            className="flex flex-col gap-1 font-semibold"
          >
            Vezes por semana
            <select
              id={`${uid}-c`}
              className={`${inputCls} w-24`}
              value={cpw}
              onChange={(e) => setCpw(e.target.value)}
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={String(n)}>
                  {n}×
                </option>
              ))}
            </select>
          </label>
        )}
        <label
          htmlFor={`${uid}-n`}
          className="flex min-w-[14rem] flex-1 flex-col gap-1 font-semibold"
        >
          Nome
          <input
            id={`${uid}-n`}
            className={inputCls}
            maxLength={100}
            value={name}
            placeholder={kind === "monthly" ? `Mensalidade ${cpw}×/semana` : ""}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label
          htmlFor={`${uid}-p`}
          className="flex flex-col gap-1 font-semibold"
        >
          Preço (€)
          <input
            id={`${uid}-p`}
            className={`${inputCls} w-28`}
            inputMode="decimal"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
        </label>
        <button type="submit" disabled={pending} className={btnPrimary}>
          Criar artigo
        </button>
      </div>
      <SaveMessage msg={msg} testId="product-result" />
    </form>
  );
}

/** Definições → Preçário → Pilates. */
export function PilatesProductsManager({
  products,
}: {
  products: PilatesProduct[];
}) {
  const monthly = products.filter((p) => p.kind === "monthly" && p.isActive);
  return (
    <section aria-labelledby="pp-title" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="pp-title" className="text-xl font-semibold">
          Preçário do Pilates
        </h2>
        <p className="text-sm text-[#4a5b6b]">
          A mensalidade de cada aluno é escolhida pelo n.º de lugares fixos
          (vezes por semana) e tem o preço desta tabela. Mudar um preço aqui não
          muda as mensalidades que já existem. Todos isentos de IVA (artigo 9.º
          do CIVA).
        </p>
        {monthly.length > 0 && (
          <p className="text-sm text-[#4a5b6b]">
            Mensalidades ativas:{" "}
            {monthly
              .map(
                (p) => `${p.classesPerWeek}× ${formatEuros(p.priceCents ?? 0)}`,
              )
              .join(" · ")}
          </p>
        )}
      </div>
      <ul className="flex flex-col gap-2" aria-label="Artigos do Pilates">
        {products.map((p) => (
          <ProductRow key={p.id} p={p} />
        ))}
      </ul>
      <NewProduct />
    </section>
  );
}
