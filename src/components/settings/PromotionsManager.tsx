"use client";

import { useId, useState } from "react";
import { savePromo } from "@/app/(equipa)/definicoes/site/actions";
import type { PromoInput } from "@/lib/settings/site";
import { formatDateKey } from "@/lib/time/format";
import {
  btnPrimary,
  btnSecondary,
  inputCls,
  SaveMessage,
  useSave,
} from "./useSave";

type Promo = PromoInput & { id: string };

function status(p: Promo, today: string) {
  if (!p.isActive)
    return { text: "Desligada", cls: "bg-[#f3f0ea] text-[#4a5b6b]" };
  if (p.startsOn > today)
    return { text: "Agendada", cls: "bg-[#fff4dd] text-[#6b4b12]" };
  if (p.endsOn && p.endsOn < today)
    return { text: "Terminada", cls: "bg-[#f3f0ea] text-[#4a5b6b]" };
  return { text: "No site agora", cls: "bg-[#e8f4ee] text-[#1f5139]" };
}

function PromoForm({
  initial,
  id,
  onDone,
}: {
  initial: PromoInput;
  id?: string;
  onDone: () => void;
}) {
  const [v, setV] = useState(initial);
  const { msg, pending, run, clear } = useSave();
  const uid = useId();
  const set = <K extends keyof PromoInput>(k: K, val: PromoInput[K]) => {
    clear();
    setV((s) => ({ ...s, [k]: val }));
  };
  return (
    <form
      className="flex flex-col gap-3 rounded-xl border border-[#ece9e2] p-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          const r = await savePromo({ id, values: v });
          if (r.ok) onDone();
          return r;
        });
      }}
    >
      <div className="flex flex-col gap-1 text-sm">
        <label htmlFor={`${uid}-t`} className="font-semibold">
          Título
        </label>
        <input
          id={`${uid}-t`}
          className={inputCls}
          value={v.title}
          maxLength={120}
          onChange={(e) => set("title", e.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1 text-sm">
        <label htmlFor={`${uid}-b`} className="font-semibold">
          Texto (opcional)
        </label>
        <textarea
          id={`${uid}-b`}
          rows={3}
          maxLength={1000}
          className="rounded-xl border-0 bg-[#f6f5f1] p-3 shadow-[inset_0_0_0_1px_#e6e2d9] outline-none focus:border-[#083050] focus:ring-4 focus:ring-[#083050]/20"
          value={v.body}
          onChange={(e) => set("body", e.target.value)}
        />
      </div>
      <div className="flex flex-wrap gap-4">
        <div className="flex flex-col gap-1 text-sm">
          <label htmlFor={`${uid}-s`} className="font-semibold">
            Aparece a partir de
          </label>
          <input
            id={`${uid}-s`}
            type="date"
            className={inputCls}
            value={v.startsOn}
            onChange={(e) => set("startsOn", e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1 text-sm">
          <label htmlFor={`${uid}-e`} className="font-semibold">
            Até (inclusive, opcional)
          </label>
          <input
            id={`${uid}-e`}
            type="date"
            className={inputCls}
            value={v.endsOn}
            min={v.startsOn || undefined}
            onChange={(e) => set("endsOn", e.target.value)}
          />
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="size-5"
          checked={v.isActive}
          onChange={(e) => set("isActive", e.target.checked)}
        />
        Ligada (desliga para a tirar do site sem a apagar)
      </label>
      <SaveMessage msg={msg} testId="promo-result" />
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={btnPrimary}>
          {id ? "Guardar" : "Criar promoção"}
        </button>
        <button type="button" className={btnSecondary} onClick={onDone}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

export function PromotionsManager({
  promos,
  today,
}: {
  promos: Promo[];
  today: string;
}) {
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const { msg, run } = useSave();
  return (
    <div className="flex flex-col gap-3">
      <SaveMessage msg={msg} testId="promo-list-result" />
      {editing === "new" ? (
        <PromoForm
          initial={{
            title: "",
            body: "",
            startsOn: today,
            endsOn: "",
            isActive: true,
          }}
          onDone={() => setEditing(null)}
        />
      ) : (
        <button
          type="button"
          className={`${btnPrimary} self-start`}
          onClick={() => setEditing("new")}
        >
          Nova promoção
        </button>
      )}
      {promos.length === 0 && editing !== "new" && (
        <p className="text-muted text-sm">Ainda não há promoções.</p>
      )}
      <ul className="flex flex-col gap-3" aria-label="Promoções">
        {promos.map((p) =>
          editing === p.id ? (
            <li key={p.id}>
              <PromoForm
                initial={p}
                id={p.id}
                onDone={() => setEditing(null)}
              />
            </li>
          ) : (
            <li
              key={p.id}
              className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-[#ece9e2] p-4"
            >
              <div className="flex min-w-0 flex-col gap-1">
                <span className="font-semibold">{p.title}</span>
                <span className="text-muted text-sm">
                  {formatDateKey(p.startsOn)}
                  {p.endsOn ? ` a ${formatDateKey(p.endsOn)}` : " · sem fim"}
                </span>
                <span
                  className={`self-start rounded-full px-2 py-0.5 text-xs font-semibold ${status(p, today).cls}`}
                >
                  {status(p, today).text}
                </span>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  className={btnSecondary}
                  onClick={() => setEditing(p.id)}
                >
                  Editar
                </button>
                <button
                  type="button"
                  className={btnSecondary}
                  onClick={() =>
                    run(() =>
                      savePromo({
                        id: p.id,
                        values: { ...p, isActive: !p.isActive },
                      }),
                    )
                  }
                >
                  {p.isActive ? "Desligar" : "Ligar"}
                </button>
              </div>
            </li>
          ),
        )}
      </ul>
    </div>
  );
}
