import type { Instrumentation } from "next";

/**
 * Erros do servidor → Definições → Pronto para arrancar? (só o administrador vê).
 * Guarda o sítio pelo nome do ficheiro da página (`/clientes/[id]`), nunca o endereço com
 * ids ou pesquisas, e a mensagem sem números nem valores (ver src/lib/launch/errors.ts).
 */
export const onRequestError: Instrumentation.onRequestError = async (
  err,
  request,
  context,
) => {
  try {
    const { buildReport } = await import("@/lib/launch/errors");
    const { logError } = await import("@/lib/launch/log");
    const e = err as { name?: unknown; message?: unknown; digest?: unknown };
    await logError(
      buildReport({
        source: "server",
        route: `${request.method} ${context.routePath}`,
        name: typeof e?.name === "string" ? e.name : null,
        message: typeof e?.message === "string" ? e.message : String(err),
        digest: e?.digest,
      }),
    );
  } catch {
    // Nunca deixar o registo de erros causar outro erro.
  }
};
