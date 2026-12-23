"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * Conta as visitas ao site sem cookies: a página vista, os cliques em «Marcar» (links para a
 * área de cliente) e no telefone. Só o endereço da página e de onde veio; nada fica no
 * aparelho de quem visita.
 */
export function SiteBeacon() {
  const path = usePathname();
  const first = useRef(true);

  useEffect(() => {
    const ref = first.current ? document.referrer : "internal";
    first.current = false;
    send({ path, kind: "view", ref });
  }, [path]);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      const a = (e.target as Element | null)?.closest?.("a");
      const href = a?.getAttribute("href") ?? "";
      if (href.startsWith("tel:"))
        send({ path: location.pathname, kind: "call", ref: "internal" });
      else if (/\/cliente(\/|$|\?)/.test(href))
        send({ path: location.pathname, kind: "book", ref: "internal" });
    }
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  return null;
}

function send(data: { path: string; kind: string; ref: string }) {
  const body = JSON.stringify(data);
  try {
    if (
      navigator.sendBeacon?.(
        "/api/visita",
        new Blob([body], { type: "application/json" }),
      )
    )
      return;
  } catch {
    // segue para o fetch
  }
  void fetch("/api/visita", {
    method: "POST",
    body,
    keepalive: true,
    headers: { "content-type": "application/json" },
  }).catch(() => {});
}
