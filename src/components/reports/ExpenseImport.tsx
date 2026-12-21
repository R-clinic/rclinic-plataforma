"use client";

import { useId, useState } from "react";
import { importExpenses } from "@/app/(equipa)/relatorios/despesas/actions";
import { parseCsv, parseXlsx, type Table } from "@/lib/migration/table";
import {
  buildExpenseImport,
  fromHeaderRow,
  guessExpenseColumns,
  type ExpenseColumns,
  type ExpenseImportRow,
} from "@/lib/reports/expense-import";
import { EXPENSE_CATEGORIES, isExpenseCategory } from "@/lib/reports/finance";
import { formatEuros } from "@/lib/money";
import {
  btnPrimary,
  inputCls,
  SaveMessage,
  useSave,
} from "@/components/settings/useSave";

const FIELDS: { key: keyof ExpenseColumns; label: string }[] = [
  { key: "description", label: "Descrição" },
  { key: "amount", label: "Valor" },
  { key: "account", label: "N.º da conta (opcional)" },
  { key: "date", label: "Data (opcional)" },
];

/**
 * Importar o Excel/CSV do contabilista. O ficheiro lê-se aqui no navegador; só seguem
 * para a plataforma as linhas escolhidas (data, categoria, descrição, valor).
 */
export function ExpenseImport({
  defaultMonth,
  today,
}: {
  defaultMonth: string;
  today: string;
}) {
  const id = useId();
  const [table, setTable] = useState<Table | null>(null);
  const [cols, setCols] = useState<ExpenseColumns | null>(null);
  const [month, setMonth] = useState(defaultMonth.slice(0, 7));
  const [rows, setRows] = useState<ExpenseImportRow[] | null>(null);
  const [replace, setReplace] = useState(true);
  const [readError, setReadError] = useState<string | null>(null);
  const { msg, pending, run } = useSave();

  async function onFile(file: File | undefined) {
    setTable(null);
    setRows(null);
    setReadError(null);
    if (!file) return;
    try {
      const lower = file.name.toLowerCase();
      let t: Table;
      if (lower.endsWith(".xlsx"))
        t = await parseXlsx(await file.arrayBuffer());
      else if (lower.endsWith(".csv") || lower.endsWith(".txt"))
        t = parseCsv(await file.text());
      else throw new Error("Escolha um ficheiro .xlsx ou .csv.");
      t = fromHeaderRow(t);
      if (t.length < 2) throw new Error("O ficheiro não tem linhas.");
      setTable(t);
      setCols(guessExpenseColumns(t[0]));
    } catch (e) {
      setReadError(
        e instanceof Error ? e.message : "Não consegui ler o ficheiro.",
      );
    }
  }

  const chosen = (rows ?? []).filter((r) => r.include && r.category);
  const total = chosen.reduce((a, r) => a + r.amountCents, 0);
  const set = (i: number, r: Partial<ExpenseImportRow>) =>
    setRows((rs) => rs && rs.map((x, j) => (j === i ? { ...x, ...r } : x)));

  return (
    <div className="flex flex-col gap-4 text-sm">
      <label htmlFor={`${id}-file`} className="flex flex-col gap-1 font-medium">
        Ficheiro do contabilista (Excel .xlsx ou CSV)
        <input
          id={`${id}-file`}
          type="file"
          accept=".xlsx,.csv,.txt"
          className="text-sm"
          onChange={(e) => onFile(e.target.files?.[0])}
        />
      </label>
      <p className="text-[#5b6b7a]">
        Peça-lhe o extrato dos gastos do mês (contas da classe 6, ou o
        balancete). O ficheiro é lido só neste computador e não fica guardado.
      </p>
      {readError ? (
        <p role="alert" className="rounded-xl bg-[#fdecec] p-3 text-[#8a1c1c]">
          {readError}
        </p>
      ) : null}
      {table && cols ? (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-3">
            {FIELDS.map((f) => (
              <label key={f.key} className="flex flex-col gap-1">
                {f.label}
                <select
                  className={inputCls}
                  value={cols[f.key]}
                  onChange={(e) =>
                    setCols({ ...cols, [f.key]: Number(e.target.value) })
                  }
                >
                  <option value={-1}>—</option>
                  {table[0].map((h, i) => (
                    <option key={i} value={i}>
                      {h || `Coluna ${i + 1}`}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <label className="flex flex-col gap-1">
              Mês (sem data na linha)
              <input
                type="month"
                className={inputCls}
                value={month}
                onChange={(e) => setMonth(e.target.value)}
              />
            </label>
          </div>
          <button
            type="button"
            className={`${btnPrimary} self-start`}
            disabled={
              cols.amount < 0 || (cols.description < 0 && cols.account < 0)
            }
            onClick={() =>
              setRows(buildExpenseImport(table, cols, `${month}-01`, today))
            }
          >
            Ver o que vai entrar
          </button>
        </div>
      ) : null}
      {rows ? (
        <div className="flex flex-col gap-3" data-testid="import-preview">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left">
              <thead className="text-[#5b6b7a]">
                <tr>
                  <th className="py-2 pr-2 font-medium">Entra</th>
                  <th className="py-2 pr-2 font-medium">Descrição</th>
                  <th className="py-2 pr-2 font-medium">Categoria</th>
                  <th className="py-2 pr-2 text-right font-medium">Valor</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr
                    key={r.line}
                    className="border-t border-[#f1eee8] align-top"
                  >
                    <td className="py-2 pr-2">
                      <input
                        type="checkbox"
                        className="size-5"
                        aria-label={`Importar linha ${r.line}`}
                        checked={r.include}
                        onChange={(e) => set(i, { include: e.target.checked })}
                      />
                    </td>
                    <td className="py-2 pr-2">
                      {r.description}
                      {r.note ? (
                        <span className="block text-xs text-[#5b6b7a]">
                          {r.note}
                        </span>
                      ) : null}
                    </td>
                    <td className="py-2 pr-2">
                      <select
                        className={`${inputCls} h-10`}
                        aria-label={`Categoria da linha ${r.line}`}
                        value={r.category ?? ""}
                        onChange={(e) =>
                          set(i, {
                            category: isExpenseCategory(e.target.value)
                              ? e.target.value
                              : null,
                            include: e.target.value ? true : r.include,
                          })
                        }
                      >
                        <option value="">Escolher…</option>
                        {EXPENSE_CATEGORIES.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2 pr-2 text-right tabular-nums">
                      {formatEuros(r.amountCents)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <label className="flex min-h-11 items-center gap-2">
            <input
              type="checkbox"
              className="size-5"
              checked={replace}
              onChange={(e) => setReplace(e.target.checked)}
            />
            Os números do contabilista substituem o que está registado nesses
            meses
          </label>
          <button
            type="button"
            className={`${btnPrimary} self-start`}
            disabled={pending || !chosen.length}
            onClick={() =>
              run(async () => {
                const r = await importExpenses(
                  chosen.map((x) => ({
                    date: x.date,
                    category: x.category as string,
                    description: x.description,
                    amountCents: x.amountCents,
                  })),
                  replace,
                );
                if (r.ok) {
                  setRows(null);
                  setTable(null);
                }
                return r;
              })
            }
          >
            Importar {chosen.length} despesas ({formatEuros(total)})
          </button>
        </div>
      ) : null}
      <SaveMessage msg={msg} testId="import-msg" />
    </div>
  );
}
