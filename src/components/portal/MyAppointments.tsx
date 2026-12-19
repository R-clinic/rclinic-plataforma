"use client";

import { formatHour, formatLongDateTime } from "@/lib/time/format";
import Link from "next/link";
import { useState, useTransition } from "react";
import { cancelAction } from "@/app/cliente/actions";
import { formatEuros } from "@/lib/money";
import { payHref } from "@/lib/payments/rules";
import type { PortalAppointment } from "@/lib/portal/queries";

const STATUS: Partial<Record<PortalAppointment["status"], string>> = {
  pending: "Por confirmar pela clínica",
  confirmed: "Confirmada",
  arrived: "Na clínica",
  completed: "Realizada",
  no_show: "Faltou",
  cancelled_on_time: "Cancelada",
  cancelled_late: "Cancelada",
};

function Item({
  a,
  cutoffHours,
  payCents,
  holdUntil,
}: {
  a: PortalAppointment;
  cutoffHours: number;
  /** Pode pagar-se antes, online (valor em falta). */
  payCents?: number;
  /** Marcada online e à espera do pagamento até esta hora. */
  holdUntil?: string;
}) {
  const [confirm, setConfirm] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const active = a.status === "pending" || a.status === "confirmed";

  return (
    <li
      aria-label={`${formatLongDateTime(new Date(a.startsAt))}, ${a.serviceName}`}
      className="shadow-card flex flex-col gap-2 rounded-2xl bg-white p-4"
    >
      <span className="text-lg font-semibold first-letter:uppercase">
        {formatLongDateTime(new Date(a.startsAt))}
      </span>
      <span className="text-[#33475a]">
        {a.serviceName} · {a.staffName}
      </span>
      <span className="text-muted text-sm">{STATUS[a.status]}</span>
      {active && holdUntil ? (
        <span
          className="w-fit rounded-full bg-[#fbeee0] px-2 py-0.5 text-sm font-semibold text-[#8a4b12]"
          data-testid="hold-badge"
        >
          Por pagar: pague até às {formatHour(new Date(holdUntil))} ou a hora
          fica livre
        </span>
      ) : null}
      {active && payCents ? (
        <Link
          href={payHref([`a:${a.id}`])}
          data-testid="pay-before"
          className="flex h-10 w-fit items-center rounded-xl bg-[#083050] px-3 text-sm font-semibold text-white"
        >
          Pagar já · {formatEuros(payCents)}
        </Link>
      ) : null}
      {active && a.canChange ? (
        confirm ? (
          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[#fdecec] p-3 text-sm">
            <span>Cancelar esta marcação?</span>
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const r = await cancelAction(a.id);
                  setMsg({ ok: r.ok, text: r.message });
                  setConfirm(false);
                })
              }
              className="h-10 rounded-lg bg-[#9b1c1c] px-3 font-semibold text-white"
            >
              Sim, cancelar
            </button>
            <button
              type="button"
              onClick={() => setConfirm(false)}
              className="h-10 rounded-lg bg-[#f1f4f8] px-3 font-semibold text-[#083050]"
            >
              Não
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/cliente/marcar?reagendar=${a.id}`}
              className="flex h-10 items-center rounded-xl border border-[#083050] px-3 text-sm font-semibold text-[#083050]"
            >
              Mudar de hora
            </Link>
            <button
              type="button"
              onClick={() => setConfirm(true)}
              className="h-10 rounded-[10px] bg-[#f1f4f8] px-3 text-sm font-semibold text-[#9b1c1c] text-[#083050]"
            >
              Cancelar
            </button>
          </div>
        )
      ) : active ? (
        <span className="text-sm text-[#5c4415]">
          Faltam menos de {cutoffHours} horas: para mudar ou cancelar, liga para
          a clínica.
        </span>
      ) : null}
      {msg ? (
        <span
          role={msg.ok ? "status" : "alert"}
          className={`text-sm ${msg.ok ? "text-[#1f5139]" : "text-[#8a1c1c]"}`}
        >
          {msg.text}
        </span>
      ) : null}
    </li>
  );
}

export function MyAppointments({
  items,
  cutoffHours,
  now,
  payable = {},
  holds = {},
}: {
  items: PortalAppointment[];
  /** Marcações online à espera do pagamento: id → até quando. */
  holds?: Record<string, string>;
  /** Consultas que se podem pagar antes: id → valor (cêntimos). */
  payable?: Record<string, number>;
  cutoffHours: number;
  /** Agora (ms), vindo do servidor, para separar próximas e anteriores. */
  now: number;
}) {
  const upcoming = items
    .filter(
      (a) =>
        new Date(a.endsAt).getTime() >= now &&
        a.status !== "cancelled_on_time" &&
        a.status !== "cancelled_late",
    )
    .sort((x, y) => x.startsAt.localeCompare(y.startsAt));
  const past = items.filter((a) => !upcoming.includes(a));

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="up-title" className="flex flex-col gap-3">
        <h2 id="up-title" className="text-xl font-semibold">
          Próximas marcações
        </h2>
        {upcoming.length ? (
          <ul className="flex flex-col gap-3">
            {upcoming.map((a) => (
              <Item
                key={a.id}
                a={a}
                cutoffHours={cutoffHours}
                payCents={payable[a.id]}
                holdUntil={holds[a.id]}
              />
            ))}
          </ul>
        ) : (
          <p className="text-muted">Não tens marcações futuras.</p>
        )}
      </section>
      {past.length ? (
        <section aria-labelledby="past-title" className="flex flex-col gap-3">
          <h2 id="past-title" className="text-xl font-semibold">
            Anteriores e canceladas
          </h2>
          <ul className="flex flex-col gap-3 opacity-80">
            {past.map((a) => (
              <Item key={a.id} a={a} cutoffHours={cutoffHours} />
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
