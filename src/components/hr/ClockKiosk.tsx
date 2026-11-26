"use client";

import { useState, useTransition } from "react";
import { punchAction } from "@/app/(equipa)/ponto/actions";
import { CLOCK_LABELS, nextKinds, type ClockKind } from "@/lib/hr/time";

export type KioskPerson = {
  id: string;
  name: string;
  color: string;
  hasPin: boolean;
  lastKind: ClockKind | null;
  lastAt: string | null;
};

const timeFmt = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "Europe/Lisbon",
  hour: "2-digit",
  minute: "2-digit",
});

function stateText(p: KioskPerson) {
  if (!p.lastKind || p.lastKind === "out")
    return p.lastAt
      ? `Saiu às ${timeFmt.format(new Date(p.lastAt))}`
      : "Ainda não entrou";
  if (p.lastKind === "break_start")
    return `Em pausa desde ${timeFmt.format(new Date(p.lastAt!))}`;
  return `A trabalhar desde ${timeFmt.format(new Date(p.lastAt!))}`;
}

/** Pede a localização só no momento de picar (nunca em contínuo). */
function getPosition(): Promise<{
  lat: number;
  lng: number;
  accuracy: number;
} | null> {
  return new Promise((resolve) => {
    if (!("geolocation" in navigator)) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) =>
        resolve({
          lat: p.coords.latitude,
          lng: p.coords.longitude,
          accuracy: p.coords.accuracy,
        }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  });
}

export function ClockKiosk({
  people,
  mode,
  requireLocation,
}: {
  people: KioskPerson[];
  mode: "kiosk" | "self";
  requireLocation: boolean;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(
    mode === "self" ? (people[0]?.id ?? null) : null,
  );
  // Sempre a versão mais recente (depois de picar, a página atualiza o estado).
  const selected = people.find((p) => p.id === selectedId) ?? null;
  const setSelected = (p: KioskPerson | null) => setSelectedId(p?.id ?? null);
  const [pin, setPin] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  function punch(kind: ClockKind) {
    if (!selected) return;
    setMsg(null);
    startTransition(async () => {
      const position = requireLocation ? await getPosition() : null;
      const r = await punchAction({
        staffId: selected.id,
        pin,
        kind,
        mode,
        position,
      });
      setMsg({ ok: r.ok, text: r.message });
      setPin("");
      if (r.ok && mode === "kiosk") setTimeout(() => setSelected(null), 2500);
    });
  }

  if (!selected) {
    return (
      <ul
        aria-label="Quem vai picar?"
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4"
      >
        {people.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              onClick={() => {
                setSelected(p);
                setMsg(null);
                setPin("");
              }}
              className="flex min-h-24 w-full flex-col items-start gap-1 rounded-2xl border border-[#e3e7ec] bg-white p-4 text-left hover:border-[#083050]"
            >
              <span className="flex items-center gap-2 text-lg font-semibold">
                <span
                  aria-hidden="true"
                  className="size-3 rounded-full"
                  style={{ background: p.color }}
                />
                {p.name}
              </span>
              <span className="text-muted text-sm">{stateText(p)}</span>
            </button>
          </li>
        ))}
      </ul>
    );
  }

  const kinds = nextKinds(selected.lastKind);
  return (
    <div className="mx-auto flex w-full max-w-sm flex-col gap-4 rounded-2xl border border-[#e3e7ec] bg-white p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold">{selected.name}</h2>
        {mode === "kiosk" ? (
          <button
            type="button"
            onClick={() => setSelected(null)}
            className="text-sm font-semibold underline"
          >
            Voltar
          </button>
        ) : null}
      </div>
      <p className="text-muted text-sm">{stateText(selected)}</p>
      {!selected.hasPin ? (
        <p className="rounded-xl bg-[#fbf6ec] p-3 text-sm">
          Ainda não tem PIN. Define-o em “O meu ponto”, no teu acesso à
          plataforma.
        </p>
      ) : (
        <>
          <label className="flex flex-col gap-1 text-sm font-semibold">
            PIN
            <input
              type="password"
              inputMode="numeric"
              autoComplete="off"
              maxLength={6}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
              className="h-14 rounded-xl border border-[#c3ccd5] text-center text-2xl tracking-[0.5em]"
              autoFocus
            />
          </label>
          <div className="grid grid-cols-1 gap-2">
            {kinds.map((k) => (
              <button
                key={k}
                type="button"
                disabled={pending || pin.length < 4}
                onClick={() => punch(k)}
                className={`h-14 rounded-xl text-lg font-semibold disabled:opacity-50 ${k === "in" || k === "break_end" ? "bg-[#083050] text-white" : "border border-[#083050] bg-white text-[#083050]"}`}
              >
                {CLOCK_LABELS[k]}
              </button>
            ))}
          </div>
        </>
      )}
      {requireLocation ? (
        <p className="text-muted text-xs">
          Ao picar, o aparelho confirma que está na clínica. Guarda-se só
          “dentro” ou “fora”, nunca a localização.
        </p>
      ) : null}
      {msg ? (
        <p
          role={msg.ok ? "status" : "alert"}
          data-testid="clock-result"
          className={`rounded-xl p-3 text-center font-semibold ${msg.ok ? "bg-[#e8f4ee] text-[#1f5139]" : "bg-[#fdecec] text-[#8a1c1c]"}`}
        >
          {msg.text}
        </p>
      ) : null}
    </div>
  );
}
