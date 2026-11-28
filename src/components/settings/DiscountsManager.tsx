"use client";

import { useId, useState } from "react";
import { saveDiscount } from "@/app/(equipa)/definicoes/catalog-actions";
import { discountValueLabel, type Discount } from "@/lib/settings/discounts";
import {
  btnPrimary,
  btnSecondary,
  inputCls,
  SaveMessage,
  useSave,
} from "./useSave";

type DisciplineOpt = { id: string; name: string };

const short = (d: string) =>
  `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

function validity(d: Discount) {
  if (d.startsOn && d.endsOn)
    return `de ${short(d.startsOn)} a ${short(d.endsOn)}`;
  if (d.startsOn) return `a partir de ${short(d.startsOn)}`;
  if (d.endsOn) return `até ${short(d.endsOn)}`;
  return "sempre";
}

function Form({
  initial,
  disciplines,
  onDone,
}: {
  initial: Discount | null;
  disciplines: DisciplineOpt[];
  onDone: (msg?: string) => void;
}) {
  const uid = useId();
  const [name, setName] = useState(initial?.name ?? "");
  const [kind, setKind] = useState<"percent" | "amount">(
    initial?.amountCents != null ? "amount" : "percent",
  );
  const [value, setValue] = useState(
    initial
      ? initial.percent !== null
        ? String(initial.percent)
        : ((initial.amountCents ?? 0) / 100).toFixed(2).replace(".", ",")
      : "",
  );
  const [startsOn, setStartsOn] = useState(initial?.startsOn ?? "");
  const [endsOn, setEndsOn] = useState(initial?.endsOn ?? "");
  const [discipline, setDiscipline] = useState(initial?.disciplineId ?? "");
  const [active, setActive] = useState(initial?.isActive ?? true);
  const { msg, pending, run } = useSave();

  return (
    <form
      className="flex flex-col gap-3 rounded-xl border border-[#e3e7ec] bg-white p-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          const r = await saveDiscount({
            id: initial?.id,
            values: {
              name,
              kind,
              value,
              startsOn,
              endsOn,
              disciplineId: discipline,
            },
            isActive: active,
          });
          if (r.ok) onDone(r.message);
          return r;
        });
      }}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_9rem_8rem]">
        <div className="flex flex-col gap-1 text-sm">
          <label htmlFor={`${uid}-n`} className="font-semibold">
            Nome do desconto
          </label>
          <input
            id={`${uid}-n`}
            className={inputCls}
            maxLength={60}
            placeholder="Ex.: Estudante"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1 text-sm">
          <label htmlFor={`${uid}-k`} className="font-semibold">
            Tipo
          </label>
          <select
            id={`${uid}-k`}
            className={inputCls}
            value={kind}
            onChange={(e) => setKind(e.target.value as "percent" | "amount")}
          >
            <option value="percent">Percentagem</option>
            <option value="amount">Valor fixo</option>
          </select>
        </div>
        <div className="flex flex-col gap-1 text-sm">
          <label htmlFor={`${uid}-v`} className="font-semibold">
            {kind === "percent" ? "Percentagem (%)" : "Valor (€)"}
          </label>
          <input
            id={`${uid}-v`}
            className={inputCls}
            inputMode="decimal"
            placeholder={kind === "percent" ? "10" : "5,00"}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1 text-sm">
          <label htmlFor={`${uid}-s`} className="font-semibold">
            Válido de (opcional)
          </label>
          <input
            id={`${uid}-s`}
            type="date"
            className={inputCls}
            value={startsOn}
            onChange={(e) => setStartsOn(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1 text-sm">
          <label htmlFor={`${uid}-e`} className="font-semibold">
            Até (opcional)
          </label>
          <input
            id={`${uid}-e`}
            type="date"
            className={inputCls}
            value={endsOn}
            onChange={(e) => setEndsOn(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1 text-sm">
          <label htmlFor={`${uid}-d`} className="font-semibold">
            Só na especialidade
          </label>
          <select
            id={`${uid}-d`}
            className={inputCls}
            value={discipline}
            onChange={(e) => setDiscipline(e.target.value)}
          >
            <option value="">Todas</option>
            {disciplines.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
      </div>
      {initial ? (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-5"
            checked={active}
            onChange={(e) => setActive(e.target.checked)}
          />
          Ativo (desligar deixa de o mostrar ao marcar; as marcações antigas
          mantêm-no)
        </label>
      ) : null}
      <SaveMessage msg={msg} />
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={btnPrimary}>
          {initial ? "Guardar" : "Criar desconto"}
        </button>
        <button type="button" className={btnSecondary} onClick={() => onDone()}>
          Fechar
        </button>
      </div>
    </form>
  );
}

/** Descontos: percentagem ou valor, com datas (promoção) e especialidade opcionais. */
export function DiscountsManager({
  rows,
  disciplines,
}: {
  rows: Discount[];
  disciplines: DisciplineOpt[];
}) {
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const done = (msg?: string) => {
    if (msg) setNotice({ ok: true, text: msg });
    setEditing(null);
  };
  const discName = (id: string | null) =>
    id ? (disciplines.find((d) => d.id === id)?.name ?? id) : null;

  return (
    <section aria-labelledby="disc-title" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="disc-title" className="text-xl font-semibold">
          Descontos
        </h2>
        {editing !== "new" ? (
          <button
            type="button"
            className={btnSecondary}
            onClick={() => {
              setNotice(null);
              setEditing("new");
            }}
          >
            Novo desconto
          </button>
        ) : null}
      </div>
      <p className="text-muted text-sm">
        Escolhem-se ao marcar na agenda e podem ficar como desconto habitual de
        um cliente (na ficha). Com datas, funcionam como promoção: só se podem
        usar nesses dias.
      </p>
      <SaveMessage msg={notice} testId="discount-result" />
      {editing === "new" ? (
        <Form initial={null} disciplines={disciplines} onDone={done} />
      ) : null}
      {rows.length ? (
        <ul aria-label="Descontos" className="flex flex-col gap-2">
          {rows.map((d) =>
            editing === d.id ? (
              <li key={d.id}>
                <Form initial={d} disciplines={disciplines} onDone={done} />
              </li>
            ) : (
              <li
                key={d.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-[#e3e7ec] bg-white px-4 py-3"
                style={{ opacity: d.isActive ? 1 : 0.6 }}
              >
                <span className="min-w-0 flex-[1_1_200px]">
                  <span className="block font-semibold">
                    {d.name} · {discountValueLabel(d)}
                  </span>
                  <span className="text-muted block text-sm">
                    {validity(d)}
                    {discName(d.disciplineId)
                      ? ` · só ${discName(d.disciplineId)}`
                      : ""}
                    {d.isActive ? "" : " · desligado"}
                  </span>
                </span>
                <button
                  type="button"
                  className={btnSecondary}
                  aria-label={`Editar ${d.name}`}
                  onClick={() => {
                    setNotice(null);
                    setEditing(d.id);
                  }}
                >
                  Editar
                </button>
              </li>
            ),
          )}
        </ul>
      ) : (
        <p className="text-muted text-sm">Ainda não há descontos.</p>
      )}
    </section>
  );
}
