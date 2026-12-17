"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useMemo, useState } from "react";
import {
  existingLegacyRefs,
  importClientChunk,
  startClientImport,
} from "@/app/(equipa)/definicoes/importar/actions";
import { parseCsv, parseXlsx, type Table } from "@/lib/migration/table";
import {
  buildImport,
  chunks,
  DUPLICATE_LABELS,
  guessMapping,
  IMPORT_FIELDS,
  parseImportDate,
  repeatedRefs,
  type ImportField,
  type ImportPreview,
} from "@/lib/migration/zappy";
import { formatDateKey } from "@/lib/time/format";
import { btnPrimary, btnSecondary, inputCls } from "./useSave";

const SHOW_MAX = 200;

type Done = { created: number; skipped: number; error?: string };

/**
 * Importar a lista de clientes exportada do Zappy: escolher o ficheiro (lido aqui, no
 * navegador), confirmar as colunas, ver o resumo e os problemas, importar.
 */
export function ClientImport({ today }: { today: string }) {
  const router = useRouter();
  const fileId = useId();
  const dateId = useId();
  const [table, setTable] = useState<Table | null>(null);
  const [fileName, setFileName] = useState("");
  const [readError, setReadError] = useState<string | null>(null);
  const [exportDate, setExportDate] = useState(today);
  const [mapping, setMapping] = useState<ImportField[]>([]);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [existing, setExisting] = useState<Set<string>>(new Set());
  const [checking, setChecking] = useState(false);
  const [progress, setProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [done, setDone] = useState<Done | null>(null);

  const headers = useMemo(() => table?.[0] ?? [], [table]);
  const samples = useMemo(
    () =>
      headers.map(
        (_, col) =>
          table?.slice(1).find((r) => (r[col] ?? "").trim())?.[col] ?? "",
      ),
    [table, headers],
  );

  async function onFile(file: File | undefined) {
    setTable(null);
    setPreview(null);
    setDone(null);
    setReadError(null);
    if (!file) return;
    setFileName(file.name);
    try {
      const lower = file.name.toLowerCase();
      let t: Table;
      if (lower.endsWith(".xlsx"))
        t = await parseXlsx(await file.arrayBuffer());
      else if (lower.endsWith(".csv") || lower.endsWith(".txt"))
        t = parseCsv(await file.text());
      else if (lower.endsWith(".xls"))
        throw new Error(
          "Ficheiro do Excel antigo (.xls). Abre-o no Excel e guarda como .xlsx ou CSV.",
        );
      else throw new Error("Escolhe um ficheiro .xlsx ou .csv.");
      if (t.length < 2)
        throw new Error("O ficheiro não tem linhas de clientes.");
      setTable(t);
      setMapping(guessMapping(t[0]));
    } catch (e) {
      setReadError(
        e instanceof Error ? e.message : "Não consegui ler o ficheiro.",
      );
    }
  }

  async function onPreview() {
    if (!table) return;
    const p = buildImport(table, mapping, exportDate, today);
    setChecking(true);
    const refs = p.rows
      .map((r) => r.legacy_ref)
      .filter((r): r is string => !!r);
    const r = await existingLegacyRefs(refs);
    setExisting(new Set(r.ok ? r.data : []));
    setChecking(false);
    setPreview(p);
  }

  const toCreate = useMemo(() => {
    if (!preview) return [];
    const seen = new Set<string>();
    return preview.rows.filter((r) => {
      if (!r.legacy_ref) return true;
      if (existing.has(r.legacy_ref) || seen.has(r.legacy_ref)) return false;
      seen.add(r.legacy_ref);
      return true;
    });
  }, [preview, existing]);

  async function onImport() {
    if (!preview || !toCreate.length) return;
    const parts = chunks(toCreate);
    setProgress({ done: 0, total: toCreate.length });
    const start = await startClientImport((table?.length ?? 1) - 1);
    if (!start.ok) {
      setProgress(null);
      setDone({ created: 0, skipped: 0, error: start.error });
      return;
    }
    let created = 0;
    let skipped = preview.rows.length - toCreate.length;
    for (const part of parts) {
      const r = await importClientChunk(start.data, part);
      if (!r.ok) {
        setProgress(null);
        setDone({ created, skipped, error: r.error });
        router.refresh();
        return;
      }
      created += r.data.created;
      skipped += r.data.skipped;
      setProgress((p) => (p ? { ...p, done: p.done + part.length } : p));
    }
    setProgress(null);
    setDone({ created, skipped });
    setPreview(null);
    setTable(null);
    router.refresh();
  }

  const repeated = preview ? repeatedRefs(preview.rows) : new Set<string>();
  const fieldProblems = preview
    ? preview.problems.filter((p) => !p.rejected).length
    : 0;
  // N.º do Zappy diferentes que já estão na plataforma.
  const alreadyIn = preview
    ? new Set(
        preview.rows
          .map((r) => r.legacy_ref)
          .filter((r): r is string => !!r && existing.has(r)),
      ).size
    : 0;

  return (
    <div className="flex flex-col gap-5">
      <ol className="text-muted flex list-decimal flex-col gap-1 pl-5 text-sm">
        <li>No Zappy: Clientes → exportar (Excel ou CSV).</li>
        <li>
          Escolhe aqui o ficheiro. É lido neste computador: não é enviado nem
          guardado.
        </li>
        <li>Confirma o que é cada coluna e vê o resumo antes de importar.</li>
      </ol>

      <div className="flex flex-wrap items-end gap-4 rounded-xl bg-[#f6f5f1] p-4 text-sm">
        <label htmlFor={fileId} className="flex flex-col gap-1 font-semibold">
          Ficheiro exportado do Zappy (.xlsx ou .csv)
          <input
            id={fileId}
            type="file"
            accept=".xlsx,.csv,.txt,.xls"
            className="text-sm font-normal"
            onChange={(e) => onFile(e.target.files?.[0])}
          />
        </label>
        <label htmlFor={dateId} className="flex flex-col gap-1 font-semibold">
          Dia em que foi exportado
          <input
            id={dateId}
            type="date"
            className={inputCls}
            value={exportDate}
            max={today}
            onChange={(e) => {
              setExportDate(e.target.value || today);
              setPreview(null);
            }}
          />
        </label>
      </div>
      {readError ? (
        <p
          role="alert"
          className="rounded-xl bg-[#fdecec] p-3 text-sm text-[#8a1c1c]"
        >
          {readError}
        </p>
      ) : null}

      {table ? (
        <section
          aria-label="Colunas do ficheiro"
          className="flex flex-col gap-3"
        >
          <h3 className="text-lg font-semibold">
            Colunas de «{fileName}» ({table.length - 1} linhas)
          </h3>
          <ul className="flex flex-col divide-y divide-[#ece9e2] text-sm">
            {headers.map((h, col) => (
              <li
                key={col}
                className="flex flex-wrap items-center gap-3 py-2"
                data-testid="import-column"
              >
                <span className="w-48 font-semibold">
                  {h || `Coluna ${col + 1}`}
                </span>
                <span className="text-muted min-w-[8rem] flex-1 truncate">
                  {samples[col]
                    ? `ex.: ${sampleText(samples[col], mapping[col], today)}`
                    : "(vazia)"}
                </span>
                <select
                  aria-label={`Coluna «${h || col + 1}»`}
                  className={`${inputCls} w-72`}
                  value={mapping[col] ?? "ignore"}
                  onChange={(e) => {
                    const next = [...mapping];
                    const field = e.target.value as ImportField;
                    // Cada campo só numa coluna.
                    if (field !== "ignore")
                      next.forEach((f, i) => {
                        if (f === field) next[i] = "ignore";
                      });
                    next[col] = field;
                    setMapping(next);
                    setPreview(null);
                  }}
                >
                  {(Object.keys(IMPORT_FIELDS) as ImportField[]).map((f) => (
                    <option key={f} value={f}>
                      {IMPORT_FIELDS[f]}
                    </option>
                  ))}
                </select>
              </li>
            ))}
          </ul>
          {!mapping.includes("fullName") ? (
            <p role="alert" className="text-sm text-[#8a1c1c]">
              Escolhe a coluna do nome.
            </p>
          ) : null}
          <div>
            <button
              type="button"
              className={btnPrimary}
              disabled={!mapping.includes("fullName") || checking}
              onClick={onPreview}
            >
              {checking ? "A verificar…" : "Ver o que vai ser importado"}
            </button>
          </div>
        </section>
      ) : null}

      {preview ? (
        <section
          aria-label="Resumo da importação"
          className="flex flex-col gap-3"
        >
          <h3 className="text-lg font-semibold">Resumo</h3>
          <ul
            className="flex flex-col gap-1 text-sm"
            data-testid="import-summary"
          >
            <li>
              <strong>{toCreate.length}</strong>{" "}
              {plural(toCreate.length, "ficha nova", "fichas novas")} a criar
            </li>
            {alreadyIn ? (
              <li>
                {alreadyIn} {plural(alreadyIn, "já está", "já estão")} na
                plataforma (mesmo n.º do Zappy):{" "}
                {plural(alreadyIn, "saltada", "saltadas")}
              </li>
            ) : null}
            {repeated.size ? (
              <li>
                {repeated.size}{" "}
                {plural(
                  repeated.size,
                  "n.º do Zappy repetido",
                  "n.º do Zappy repetidos",
                )}{" "}
                no ficheiro: entra só a 1.ª linha
              </li>
            ) : null}
            {preview.rejected ? (
              <li>
                {preview.rejected}{" "}
                {plural(
                  preview.rejected,
                  "linha sem nome: não entra",
                  "linhas sem nome: não entram",
                )}
              </li>
            ) : null}
            <li>
              {fieldProblems}{" "}
              {plural(fieldProblems, "campo fica", "campos ficam")} por
              preencher (ver lista)
            </li>
            <li>
              {preview.duplicates.length}{" "}
              {plural(preview.duplicates.length, "grupo", "grupos")} de fichas
              com o mesmo telemóvel, email ou NIF (entram todas; junta-as depois
              com «Juntar fichas»)
            </li>
          </ul>

          {preview.problems.length ? (
            <details
              className="shadow-card rounded-xl bg-white p-3 text-sm"
              open
            >
              <summary className="cursor-pointer font-semibold">
                Problemas ({preview.problems.length})
              </summary>
              <table
                className="mt-2 w-full text-left"
                data-testid="import-problems"
              >
                <thead className="text-muted">
                  <tr>
                    <th className="py-1 pr-3">Linha</th>
                    <th className="py-1 pr-3">Coluna</th>
                    <th className="py-1 pr-3">No ficheiro</th>
                    <th className="py-1">O que acontece</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.problems.slice(0, SHOW_MAX).map((p, i) => (
                    <tr key={i} className="border-t border-[#ece9e2] align-top">
                      <td className="py-1 pr-3 tabular-nums">{p.line}</td>
                      <td className="py-1 pr-3">{IMPORT_FIELDS[p.field]}</td>
                      <td className="py-1 pr-3 break-all">{p.value || "—"}</td>
                      <td className="py-1">{p.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {preview.problems.length > SHOW_MAX ? (
                <p className="text-muted mt-2">
                  … e mais {preview.problems.length - SHOW_MAX}.
                </p>
              ) : null}
            </details>
          ) : null}

          {preview.duplicates.length ? (
            <details className="shadow-card rounded-xl bg-white p-3 text-sm">
              <summary className="cursor-pointer font-semibold">
                Possíveis repetidos ({preview.duplicates.length})
              </summary>
              <ul
                className="mt-2 flex flex-col gap-1"
                data-testid="import-duplicates"
              >
                {preview.duplicates.slice(0, SHOW_MAX).map((d, i) => (
                  <li key={i}>
                    Linhas {d.lines.join(", ")}: {DUPLICATE_LABELS[d.kind]}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className={btnPrimary}
              disabled={!toCreate.length || !!progress}
              onClick={onImport}
            >
              {progress
                ? `A importar… ${progress.done} de ${progress.total}`
                : `Importar ${toCreate.length} fichas`}
            </button>
            <button
              type="button"
              className={btnSecondary}
              disabled={!!progress}
              onClick={() => setPreview(null)}
            >
              Mudar as colunas
            </button>
          </div>
        </section>
      ) : null}

      {done ? (
        <div
          role={done.error ? "alert" : "status"}
          data-testid="import-result"
          className={`flex flex-col gap-2 rounded-xl p-3 text-sm ${done.error ? "bg-[#fdecec] text-[#8a1c1c]" : "bg-[#e8f4ee] text-[#1f5139]"}`}
        >
          <p>
            Fichas criadas: <strong>{done.created}</strong>. Saltadas:{" "}
            {done.skipped}.
          </p>
          {done.error ? <p>{done.error}</p> : null}
          <Link href="/clientes" className="font-semibold underline">
            Ver a lista de clientes
          </Link>
        </div>
      ) : null}
    </div>
  );
}

function plural(n: number, one: string, many: string): string {
  return n === 1 ? one : many;
}

/** Exemplo da coluna; nas datas vindas do Excel (n.º de série) mostra a data. */
function sampleText(
  value: string,
  field: ImportField | undefined,
  today: string,
) {
  if (field !== "birthDate" && field !== "lastVisitDate") return value;
  const d = parseImportDate(value, today);
  return d && d !== "partial" ? formatDateKey(d) : value;
}
