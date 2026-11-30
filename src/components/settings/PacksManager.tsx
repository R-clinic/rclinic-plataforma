"use client";

import { useId, useState } from "react";
import { savePackType } from "@/app/(equipa)/definicoes/catalog-actions";
import { formatEuros } from "@/lib/money";
import { validityLabel, type PackType } from "@/lib/billing/packs";
import {
  btnPrimary,
  btnSecondary,
  inputCls,
  SaveMessage,
  useSave,
} from "./useSave";

type ServiceOpt = { id: string; name: string; discipline: string };

function Form({
  initial,
  services,
  onDone,
}: {
  initial: PackType | null;
  services: ServiceOpt[];
  onDone: (msg?: string) => void;
}) {
  const uid = useId();
  const [name, setName] = useState(initial?.name ?? "");
  const [sessions, setSessions] = useState(String(initial?.sessions ?? ""));
  const [price, setPrice] = useState(
    initial ? (initial.priceCents / 100).toFixed(2).replace(".", ",") : "",
  );
  const [validity, setValidity] = useState(
    initial?.validityDays != null ? String(initial.validityDays) : "",
  );
  const [chosen, setChosen] = useState<string[]>(initial?.serviceIds ?? []);
  const [active, setActive] = useState(initial?.isActive ?? true);
  const { msg, pending, run } = useSave();
  const groups = [...new Set(services.map((s) => s.discipline))];

  return (
    <form
      aria-label={initial ? `Editar ${initial.name}` : "Novo pack"}
      className="flex flex-col gap-3 rounded-xl border border-[#e3e7ec] bg-white p-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          const r = await savePackType({
            id: initial?.id,
            values: {
              name,
              sessions,
              price,
              validityDays: validity,
              serviceIds: chosen,
            },
            isActive: active,
          });
          if (r.ok) onDone(r.message);
          return r;
        });
      }}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_7rem_8rem_9rem]">
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Nome do pack
          <input
            className={inputCls}
            maxLength={100}
            value={name}
            placeholder="Ex.: 10 sessões de fisioterapia"
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Sessões
          <input
            className={inputCls}
            inputMode="numeric"
            value={sessions}
            onChange={(e) => setSessions(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Preço (€)
          <input
            className={inputCls}
            inputMode="decimal"
            value={price}
            placeholder="350,00"
            onChange={(e) => setPrice(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Prazo (dias)
          <input
            className={inputCls}
            inputMode="numeric"
            value={validity}
            placeholder="vazio = sem prazo"
            onChange={(e) => setValidity(e.target.value)}
          />
        </label>
      </div>
      <fieldset className="flex flex-col gap-2 text-sm">
        <legend className="mb-1 font-semibold">
          Serviços em que se pode usar
        </legend>
        {groups.map((g) => (
          <div key={g} className="flex flex-col gap-1">
            <span className="text-muted text-xs font-semibold">{g}</span>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {services
                .filter((s) => s.discipline === g)
                .map((s) => (
                  <label
                    key={s.id}
                    htmlFor={`${uid}-${s.id}`}
                    className="flex items-center gap-2"
                  >
                    <input
                      id={`${uid}-${s.id}`}
                      type="checkbox"
                      className="size-4"
                      checked={chosen.includes(s.id)}
                      onChange={(e) =>
                        setChosen((c) =>
                          e.target.checked
                            ? [...c, s.id]
                            : c.filter((x) => x !== s.id),
                        )
                      }
                    />
                    {s.name}
                  </label>
                ))}
            </div>
          </div>
        ))}
      </fieldset>
      {initial ? (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-5"
            checked={active}
            onChange={(e) => setActive(e.target.checked)}
          />
          Disponível para vender (desligar não mexe nos packs já vendidos)
        </label>
      ) : null}
      <p className="text-muted text-xs">
        Mudar um pack só vale para as próximas vendas: os já vendidos mantêm
        sessões, preço e prazo.
      </p>
      <SaveMessage msg={msg} />
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={btnPrimary}>
          {initial ? "Guardar pack" : "Criar pack"}
        </button>
        <button type="button" className={btnSecondary} onClick={() => onDone()}>
          Fechar
        </button>
      </div>
    </form>
  );
}

/** Definições → Preçário → Packs. */
export function PacksManager({
  packs,
  services,
}: {
  packs: PackType[];
  services: ServiceOpt[];
}) {
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const done = (m?: string) => {
    if (m) setNotice({ ok: true, text: m });
    setEditing(null);
  };
  const serviceName = new Map(services.map((s) => [s.id, s.name]));
  return (
    <section aria-labelledby="packs-title" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="packs-title" className="text-xl font-semibold">
          Packs
        </h2>
        {editing !== "new" ? (
          <button
            type="button"
            className={btnSecondary}
            onClick={() => {
              setNotice(null);
              setEditing("new");
            }}
          >
            Novo pack
          </button>
        ) : null}
      </div>
      <p className="text-muted text-sm">
        Conjuntos de sessões pagas de uma vez (ex.: 10 sessões de fisioterapia).
        A receção vende-os na ficha do cliente e, em cada marcação, desconta uma
        sessão.
      </p>
      <SaveMessage msg={notice} testId="pack-result" />
      {editing === "new" ? (
        <Form initial={null} services={services} onDone={done} />
      ) : null}
      <ul aria-label="Packs" className="flex flex-col gap-2">
        {packs.map((p) =>
          editing === p.id ? (
            <li key={p.id}>
              <Form initial={p} services={services} onDone={done} />
            </li>
          ) : (
            <li
              key={p.id}
              className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-[#e3e7ec] bg-white px-4 py-3"
              style={{ opacity: p.isActive ? 1 : 0.6 }}
            >
              <span className="min-w-0 flex-[1_1_220px]">
                <span className="block font-semibold">{p.name}</span>
                <span className="text-muted block text-sm">
                  {p.sessions} sessões · {formatEuros(p.priceCents)} ·{" "}
                  {validityLabel(p.validityDays)}
                  {p.isActive ? "" : " · desligado"}
                </span>
                <span className="text-muted block text-xs">
                  {p.serviceIds
                    .map((id) => serviceName.get(id))
                    .filter(Boolean)
                    .join(", ")}
                </span>
              </span>
              <button
                type="button"
                className={btnSecondary}
                aria-label={`Editar ${p.name}`}
                onClick={() => {
                  setNotice(null);
                  setEditing(p.id);
                }}
              >
                Editar
              </button>
            </li>
          ),
        )}
      </ul>
    </section>
  );
}
