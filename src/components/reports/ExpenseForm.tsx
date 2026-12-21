"use client";

import { useId, useState } from "react";
import { addExpense } from "@/app/(equipa)/relatorios/despesas/actions";
import { EXPENSE_CATEGORIES } from "@/lib/reports/finance";
import { parseEurosToCents } from "@/lib/money";
import {
  btnPrimary,
  inputCls,
  SaveMessage,
  useSave,
} from "@/components/settings/useSave";

/** Registar uma despesa (ou uma despesa fixa, que se repete todos os meses). */
export function ExpenseForm({ today }: { today: string }) {
  const id = useId();
  const empty = {
    date: today,
    category: "",
    description: "",
    amount: "",
    note: "",
    repeat: false,
  };
  const [d, setD] = useState(empty);
  const { msg, pending, run } = useSave();
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const cents = parseEurosToCents(d.amount);
    run(async () => {
      if (cents === null || cents <= 0)
        return { ok: false, message: "Escreva o valor (ex.: 214,30)." };
      const r = await addExpense({ ...d, amountCents: cents });
      if (r.ok) setD({ ...empty, date: d.date });
      return r;
    });
  };
  return (
    <form
      onSubmit={submit}
      aria-label="Nova despesa"
      className="flex flex-col gap-3 text-sm"
    >
      <label htmlFor={`${id}-date`} className="flex flex-col gap-1 font-medium">
        Data
        <input
          id={`${id}-date`}
          type="date"
          required
          className={inputCls}
          value={d.date}
          onChange={(e) => setD({ ...d, date: e.target.value })}
        />
      </label>
      <label htmlFor={`${id}-cat`} className="flex flex-col gap-1 font-medium">
        Categoria
        <select
          id={`${id}-cat`}
          required
          className={inputCls}
          value={d.category}
          onChange={(e) => setD({ ...d, category: e.target.value })}
        >
          <option value="">Escolher…</option>
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </label>
      <label htmlFor={`${id}-desc`} className="flex flex-col gap-1 font-medium">
        Descrição / fornecedor
        <input
          id={`${id}-desc`}
          required
          maxLength={120}
          placeholder="Ex.: Eletricidade"
          className={inputCls}
          value={d.description}
          onChange={(e) => setD({ ...d, description: e.target.value })}
        />
      </label>
      <label
        htmlFor={`${id}-amount`}
        className="flex flex-col gap-1 font-medium"
      >
        Valor pago, com IVA (€)
        <input
          id={`${id}-amount`}
          required
          inputMode="decimal"
          placeholder="0,00"
          className={inputCls}
          value={d.amount}
          onChange={(e) => setD({ ...d, amount: e.target.value })}
        />
      </label>
      <label className="flex min-h-11 items-center gap-2">
        <input
          type="checkbox"
          className="size-5"
          checked={d.repeat}
          onChange={(e) => setD({ ...d, repeat: e.target.checked })}
        />
        Repete-se todos os meses (renda, salários, avenças…)
      </label>
      {d.repeat ? null : (
        <label
          htmlFor={`${id}-note`}
          className="flex flex-col gap-1 font-medium"
        >
          Nota (opcional)
          <input
            id={`${id}-note`}
            maxLength={200}
            className={inputCls}
            value={d.note}
            onChange={(e) => setD({ ...d, note: e.target.value })}
          />
        </label>
      )}
      <button type="submit" disabled={pending} className={btnPrimary}>
        {pending ? "A guardar…" : "Guardar despesa"}
      </button>
      <SaveMessage msg={msg} testId="expense-msg" />
    </form>
  );
}
