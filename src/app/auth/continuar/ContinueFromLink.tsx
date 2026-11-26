"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { adoptSession } from "./actions";
import { safeNext } from "@/lib/auth/routes";

/** Lê o token da parte "#…" do link de email e abre a sessão. */
export function ContinueFromLink() {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const nextParam = new URLSearchParams(window.location.search).get("next");
    const target = nextParam
      ? safeNext(nextParam, "/cliente")
      : "/definir-palavra-passe";
    // Tirar o token da barra de endereço (e do histórico) logo à partida.
    window.history.replaceState(null, "", window.location.pathname);
    const access = hash.get("access_token") ?? "";
    const refresh = hash.get("refresh_token") ?? "";
    // adoptSession recusa tokens vazios, por isso há sempre resposta.
    adoptSession(access, refresh).then((r) => {
      if (r.ok) window.location.replace(target);
      else setFailed(true);
    });
  }, []);

  if (!failed) {
    return (
      <p className="text-muted" aria-live="polite">
        A confirmar o link…
      </p>
    );
  }
  return (
    <div role="alert" className="flex flex-col gap-3">
      <p>Este link já não é válido (pode ter expirado ou já ter sido usado).</p>
      <Link href="/entrar/recuperar" className="font-semibold underline">
        Pedir um link novo
      </Link>
    </div>
  );
}
