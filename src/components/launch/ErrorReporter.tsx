"use client";

import { useEffect } from "react";

/**
 * Envia os erros do navegador para /api/erros (no máximo 5 por página aberta). Só os do
 * código do próprio site: os das extensões do navegador ficam de fora. O endereço vai
 * sem a pesquisa (o servidor ainda tira os ids) e a mensagem é limpa no servidor.
 */
export function ErrorReporter() {
  useEffect(() => {
    let sent = 0;
    const send = (name: string | undefined, message: string | undefined) => {
      if (sent >= 5 || !message) return;
      sent += 1;
      const body = JSON.stringify({
        path: window.location.pathname,
        name,
        message: message.slice(0, 1000),
      });
      try {
        void fetch("/api/erros", {
          method: "POST",
          body,
          keepalive: true,
          headers: { "content-type": "application/json" },
        }).catch(() => {});
      } catch {
        // nada
      }
    };
    const onError = (e: ErrorEvent) => {
      if (e.filename && !e.filename.startsWith(window.location.origin)) return;
      const err = e.error as Error | undefined;
      send(err?.name, err?.message ?? e.message);
    };
    const onRejection = (e: PromiseRejectionEvent) => {
      const r = e.reason as Error | undefined;
      if (r instanceof Error) send(r.name, r.message);
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);
  return null;
}
