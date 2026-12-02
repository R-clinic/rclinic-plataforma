"use client";

import { useEffect, useState, useTransition } from "react";
import {
  pushSubscribeAction,
  pushTestAction,
  pushUnsubscribeAction,
} from "@/app/push-actions";

type State =
  "loading" | "unsupported" | "ios_install" | "denied" | "off" | "on";

function keyBytes(base64: string) {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function deviceLabel() {
  const ua = navigator.userAgent;
  const os = /iPhone|iPad/.test(ua)
    ? "iPhone/iPad"
    : /Android/.test(ua)
      ? "Android"
      : /Mac/.test(ua)
        ? "Mac"
        : /Windows/.test(ua)
          ? "Windows"
          : "Outro";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /Chrome\//.test(ua)
      ? "Chrome"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Safari\//.test(ua)
          ? "Safari"
          : "navegador";
  return `${os} · ${browser}`;
}

/**
 * Ligar/desligar as notificações neste aparelho. No iPhone só funciona com a app
 * adicionada ao ecrã principal (iOS 16.4 ou mais recente).
 */
export function PushToggle({
  vapidKey,
  audience,
}: {
  vapidKey: string | null;
  audience: "client" | "staff";
}) {
  const [state, setState] = useState<State>("loading");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
      const standalone =
        window.matchMedia("(display-mode: standalone)").matches ||
        (navigator as { standalone?: boolean }).standalone === true;
      let next: State;
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
        next = ios && !standalone ? "ios_install" : "unsupported";
      } else if (Notification.permission === "denied") {
        next = "denied";
      } else {
        const reg = await navigator.serviceWorker.register("/sw.js", {
          scope: "/",
          updateViaCache: "none",
        });
        const sub = await reg.pushManager.getSubscription();
        next = sub ? "on" : "off";
      }
      if (!cancelled) setState(next);
    })().catch(() => !cancelled && setState("unsupported"));
    return () => {
      cancelled = true;
    };
  }, []);

  function turnOn() {
    setMsg(null);
    start(async () => {
      try {
        const perm = await Notification.requestPermission();
        if (perm !== "granted") {
          setState(perm === "denied" ? "denied" : "off");
          return;
        }
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: keyBytes(vapidKey ?? ""),
        });
        const json = sub.toJSON();
        const r = await pushSubscribeAction({
          endpoint: sub.endpoint,
          p256dh: json.keys?.p256dh ?? "",
          auth: json.keys?.auth ?? "",
          device: deviceLabel(),
        });
        setMsg({ ok: r.ok, text: r.message });
        if (r.ok) setState("on");
        else await sub.unsubscribe();
      } catch {
        setMsg({
          ok: false,
          text: "Este aparelho não aceitou as notificações.",
        });
      }
    });
  }

  function turnOff() {
    setMsg(null);
    start(async () => {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await pushUnsubscribeAction(sub.endpoint);
        await sub.unsubscribe().catch(() => false);
      }
      setState("off");
      setMsg({ ok: true, text: "Notificações desligadas neste aparelho." });
    });
  }

  function test() {
    setMsg(null);
    start(async () => {
      const r = await pushTestAction();
      setMsg({ ok: r.ok, text: r.message });
    });
  }

  const what =
    audience === "staff"
      ? "Avisa-te quando um cliente marca, muda ou cancela online na tua agenda. Sem nomes nem serviços."
      : "Lembretes das marcações, avisos quando mudam e vagas no Pilates. Só o dia e a hora.";

  return (
    <section
      aria-label="Notificações neste aparelho"
      className="shadow-card flex flex-col gap-3 rounded-2xl bg-white p-5"
    >
      <h2 className="font-semibold">Notificações neste aparelho</h2>
      <p className="text-muted text-sm">{what}</p>
      {!vapidKey ? (
        <p className="text-sm" data-testid="push-state">
          As notificações ainda não estão ligadas na clínica.
        </p>
      ) : state === "loading" ? (
        <p className="text-muted text-sm" data-testid="push-state">
          A verificar…
        </p>
      ) : state === "ios_install" ? (
        <p className="text-sm" data-testid="push-state">
          No iPhone, primeiro adicione a app ao ecrã principal: botão Partilhar
          → &quot;Adicionar ao ecrã principal&quot;. Depois abra a app a partir
          do ícone e volte aqui.
        </p>
      ) : state === "unsupported" ? (
        <p className="text-sm" data-testid="push-state">
          Este navegador não recebe notificações.
        </p>
      ) : state === "denied" ? (
        <p className="text-sm" data-testid="push-state">
          As notificações estão bloqueadas neste navegador. Autorize-as nas
          definições do navegador e volte aqui.
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold" data-testid="push-state">
            {state === "on" ? "Ligadas" : "Desligadas"}
          </span>
          {state === "on" ? (
            <>
              <button
                type="button"
                disabled={pending}
                onClick={test}
                className="h-10 rounded-[10px] bg-[#f1f4f8] px-4 text-sm font-semibold text-[#083050]"
              >
                Enviar teste
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={turnOff}
                className="h-10 rounded-[10px] bg-[#f1f4f8] px-4 text-sm font-semibold text-[#083050]"
              >
                Desligar
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={pending}
              onClick={turnOn}
              className="h-10 rounded-[10px] bg-[#083050] px-4 text-sm font-semibold text-white"
            >
              Ligar notificações
            </button>
          )}
        </div>
      )}
      {msg ? (
        <p
          role="status"
          className={`text-sm ${msg.ok ? "text-[#1f5139]" : "text-[#8a1c1c]"}`}
        >
          {msg.text}
        </p>
      ) : null}
    </section>
  );
}
