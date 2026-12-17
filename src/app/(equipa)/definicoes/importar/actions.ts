"use server";

import { createClient } from "@/lib/supabase/server";
import { getMyPermissions } from "@/lib/auth/permissions";
import type { ImportRow } from "@/lib/migration/zappy";

/**
 * Importação de clientes do Zappy. O ficheiro é lido no navegador; aqui só chegam as
 * fichas já validadas, aos bocados (a BD aceita até 500 de cada vez).
 */

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

async function allowed(): Promise<boolean> {
  return (await getMyPermissions()).has("clients.import");
}

const NO_PERMISSION = "Não tens permissão para importar clientes.";

/** N.º do Zappy que já existem na plataforma (essas linhas serão saltadas). */
export async function existingLegacyRefs(
  refs: string[],
): Promise<Result<string[]>> {
  if (!(await allowed())) return { ok: false, error: NO_PERMISSION };
  const supabase = await createClient();
  const found: string[] = [];
  const unique = [...new Set(refs.filter(Boolean))];
  for (let i = 0; i < unique.length; i += 300) {
    const { data, error } = await supabase
      .from("clients")
      .select("legacy_ref")
      .in("legacy_ref", unique.slice(i, i + 300));
    if (error)
      return {
        ok: false,
        error: "Não consegui confirmar os números do Zappy.",
      };
    for (const r of data ?? []) if (r.legacy_ref) found.push(r.legacy_ref);
  }
  return { ok: true, data: found };
}

export async function startClientImport(
  total: number,
): Promise<Result<string>> {
  if (!(await allowed())) return { ok: false, error: NO_PERMISSION };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("client_import_start", {
    p_total: Math.max(0, Math.floor(total)),
  });
  if (error || !data)
    return { ok: false, error: "Não consegui começar a importação." };
  return { ok: true, data };
}

export async function importClientChunk(
  importId: string,
  rows: ImportRow[],
): Promise<Result<{ created: number; skipped: number }>> {
  if (!(await allowed())) return { ok: false, error: NO_PERMISSION };
  if (rows.length > 500)
    return { ok: false, error: "No máximo 500 de cada vez." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("clients_import", {
    p_import: importId,
    p_rows: rows,
  });
  if (error || !data)
    // Sem dados dos clientes na mensagem (nunca nos registos).
    return {
      ok: false,
      error: `A base de dados recusou um bocado da importação (${error?.code ?? "erro"}). As fichas anteriores ficaram importadas; podes repetir: as fichas com n.º do Zappy que já entraram são saltadas.`,
    };
  const d = data as { created: number; skipped: number };
  return { ok: true, data: { created: d.created, skipped: d.skipped } };
}
