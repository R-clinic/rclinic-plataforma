"use client";

import { useState, useTransition } from "react";
import { markErrorsSeen } from "@/app/(equipa)/definicoes/arranque/actions";
import { formatDateKey, formatHour } from "@/lib/time/format";

export type AppErrorRow = {
  id: string;
  day: string;
  source: string;
  route: string;
  error_name: string | null;
  message: string | null;
  digest: string | null;
  hits: number;
  last_at: string;
  seen_at: string | null;
};

/** Erros da plataforma dos últimos dias (sem dados de clientes: só o sítio e o tipo). */
export function AppErrorsList({ errors }: { errors: AppErrorRow[] }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const open = errors.filter((e) => !e.seen_at);
  return (
    <section
      id="erros"
      aria-labelledby="errors-title"
      className="shadow-card flex scroll-mt-24 flex-col gap-3 rounded-[22px] bg-white p-5"
      data-testid="app-errors"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="errors-title" className="font-semibold text-[#083050]">
          Erros da plataforma
        </h3>
        {open.length > 0 && (
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await markErrorsSeen(open.map((e) => e.id));
                setMsg(r.message);
              })
            }
            className="min-h-10 rounded-xl bg-[#f1f4f8] px-3 text-sm font-semibold text-[#083050] disabled:opacity-60"
          >
            Já vi todos
          </button>
        )}
      </div>
      <p className="text-sm text-[#5b6b7a]">
        Quando uma página falha, fica aqui e chega uma notificação ao
        administrador (se as notificações estiverem ligadas). Guarda-se só a
        página e o tipo de erro, nunca dados de clientes. Para o programador, o
        «código» liga o erro aos registos da Vercel.
      </p>
      {msg && (
        <p role="status" className="text-sm text-[#5b6b7a]">
          {msg}
        </p>
      )}
      {errors.length === 0 ? (
        <p className="text-sm">Nenhum erro registado. 🎉</p>
      ) : (
        <ul className="flex flex-col divide-y divide-[#f1eee8]">
          {errors.map((e) => (
            <li
              key={e.id}
              className="flex flex-col gap-0.5 py-3"
              data-testid="app-error"
            >
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                    e.seen_at
                      ? "bg-[#f1f4f8] text-[#083050]"
                      : "bg-[#fdecea] text-[#a3261b]"
                  }`}
                >
                  {e.seen_at ? "Visto" : "Por ver"}
                </span>
                <span className="font-medium">
                  {e.source === "server" ? "Servidor" : "Navegador"} ·{" "}
                  <code className="text-[13px]">{e.route}</code>
                </span>
              </div>
              <p className="text-sm text-[#5b6b7a]">
                {formatDateKey(e.day)}, última vez às{" "}
                {formatHour(new Date(e.last_at))} ·{" "}
                {e.hits === 1 ? "1 vez" : `${e.hits} vezes`}
                {e.digest ? ` · código ${e.digest}` : ""}
              </p>
              {(e.error_name || e.message) && (
                <p className="text-sm break-words">
                  {[e.error_name, e.message].filter(Boolean).join(": ")}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
