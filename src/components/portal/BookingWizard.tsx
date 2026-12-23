"use client";

import { formatHour, formatLongDateTime } from "@/lib/time/format";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { bookAction, getSlotsAction } from "@/app/cliente/actions";
import { previewSlotsAction } from "@/app/(equipa)/definicoes/simulator-actions";
import { formatEuros } from "@/lib/money";
import type { PortalService } from "@/lib/portal/queries";
import {
  bookingNeedsPayment,
  payHref,
  type BookingPayInfo,
} from "@/lib/payments/rules";

const dayFmt = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "UTC",
  weekday: "short",
  day: "numeric",
  month: "short",
});

const ANY = "any";
const chip = (on: boolean) =>
  `min-h-11 rounded-xl border px-3 py-2 text-left font-semibold ${on ? "border-[#083050] bg-[#083050] text-white" : "border-[#d5dbe2] bg-white text-[#0b1f33]"}`;

export function BookingWizard({
  services,
  days,
  reschedule,
  simulate = false,
  payInfo = null,
  discipline = null,
  preferredStaff = null,
}: {
  services: PortalService[];
  /** Dias que se podem escolher (AAAA-MM-DD), de hoje até ao limite. */
  days: string[];
  /** Mudar a hora de uma marcação: o serviço fica fixo. */
  reschedule?: { id: string; serviceId: string; label: string };
  /** Simulador da equipa: horas verdadeiras, mas "Confirmar" não marca nada. */
  simulate?: boolean;
  /** Pagar ao marcar online (Definições → Pagamentos online). */
  payInfo?: BookingPayInfo | null;
  /** Vindo do site («Marcar fisioterapia»): mostra primeiro os serviços desta especialidade. */
  discipline?: string | null;
  /** «Marcar com …» no site: só os serviços desta pessoa, já com ela escolhida. */
  preferredStaff?: string | null;
}) {
  const router = useRouter();
  const [payLink, setPayLink] = useState<string | null>(null);
  const getSlots = simulate ? previewSlotsAction : getSlotsAction;
  const [onlyDiscipline, setOnlyDiscipline] = useState(
    () => !!discipline && services.some((s) => s.discipline === discipline),
  );
  const doesIt = (s: PortalService, id: string | null) =>
    !!id && s.staff.some((p) => p.id === id);
  const preferredName =
    services.flatMap((s) => s.staff).find((p) => p.id === preferredStaff)
      ?.name ?? null;
  // Só se a pessoa fizer algum serviço desta especialidade online.
  const withStaff =
    onlyDiscipline &&
    !!preferredName &&
    services.some(
      (s) => s.discipline === discipline && doesIt(s, preferredStaff),
    );
  const shown = onlyDiscipline
    ? services.filter(
        (s) =>
          s.discipline === discipline &&
          (!withStaff || doesIt(s, preferredStaff)),
      )
    : services;
  const [serviceId, setServiceId] = useState(
    reschedule?.serviceId ?? (shown.length === 1 ? shown[0].id : ""),
  );
  const [staff, setStaff] = useState<string>(() => {
    const first = services.find((s) => s.id === serviceId);
    return withStaff && first && doesIt(first, preferredStaff)
      ? preferredStaff!
      : ANY;
  });
  const [day, setDay] = useState(days[0]);
  const [slots, setSlots] = useState<string[] | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [loading, startLoading] = useTransition();
  const [saving, startSaving] = useTransition();
  const service = services.find((s) => s.id === serviceId);
  const needsPay =
    !simulate &&
    !!service &&
    bookingNeedsPayment(payInfo, service, !!reschedule);

  useEffect(() => {
    if (!serviceId || !day) return;
    let stale = false;
    startLoading(async () => {
      const r = await getSlots(serviceId, staff === ANY ? null : staff, day);
      if (stale) return;
      if (r.ok) {
        setSlots(r.slots);
        setError(null);
      } else {
        setSlots([]);
        setError(r.message);
      }
    });
    return () => {
      stale = true;
    };
  }, [serviceId, staff, day, getSlots]);

  if (done) {
    return (
      <div
        role="status"
        className="flex flex-col gap-3 rounded-2xl bg-[#e8f4ee] p-5 text-[#1f5139]"
      >
        <p className="text-lg font-semibold">{done}</p>
        {payLink ? (
          <Link
            href={payLink}
            className="self-start rounded-xl bg-[#083050] px-4 py-2 font-semibold text-white"
            data-testid="booking-pay-now"
          >
            Pagar agora
          </Link>
        ) : simulate ? (
          <button
            type="button"
            className="self-start font-semibold underline"
            onClick={() => {
              setDone(null);
              setSlot(null);
            }}
          >
            Simular outra marcação
          </button>
        ) : (
          <Link href="/cliente" className="font-semibold underline">
            Ver as minhas marcações
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {reschedule ? (
        <p className="rounded-xl bg-[#fbf6ec] p-3 text-sm">
          A mudar: <strong>{reschedule.label}</strong>. Escolha a nova hora.
        </p>
      ) : (
        <section aria-labelledby="s1" className="flex flex-col gap-2">
          <h2 id="s1" className="text-lg font-semibold">
            1. Serviço
          </h2>
          {services.length === 0 ? (
            <p className="text-muted">
              De momento não há serviços para marcar online. Ligue para a
              clínica.
            </p>
          ) : null}
          {onlyDiscipline ? (
            <p
              data-testid="booking-discipline"
              className="m-0 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[#4a5b6b]"
            >
              <span>
                Serviços de <strong>{discipline}</strong>
                {withStaff ? (
                  <>
                    {" "}
                    com <strong>{preferredName}</strong>
                  </>
                ) : null}
              </span>
              <button
                type="button"
                className="font-semibold text-[#083050] underline"
                onClick={() => setOnlyDiscipline(false)}
              >
                Ver todos os serviços
              </button>
            </p>
          ) : null}
          <div
            role="radiogroup"
            aria-label="Serviço"
            className="grid grid-cols-1 gap-2 sm:grid-cols-2"
          >
            {shown.map((s) => (
              <button
                key={s.id}
                type="button"
                role="radio"
                aria-checked={serviceId === s.id}
                onClick={() => {
                  setServiceId(s.id);
                  setStaff(
                    withStaff && doesIt(s, preferredStaff)
                      ? preferredStaff!
                      : ANY,
                  );
                  setSlot(null);
                }}
                className={chip(serviceId === s.id)}
              >
                <span className="block">{s.name}</span>
                <span className="block text-sm font-normal opacity-80">
                  {s.discipline} · {s.durationMin} min
                  {s.priceCents ? ` · ${formatEuros(s.priceCents)}` : ""}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {service ? (
        <section aria-labelledby="s2" className="flex flex-col gap-2">
          <h2 id="s2" className="text-lg font-semibold">
            {reschedule ? "1." : "2."} Profissional
          </h2>
          <div
            role="radiogroup"
            aria-label="Profissional"
            className="flex flex-wrap gap-2"
          >
            {[{ id: ANY, name: "Qualquer profissional" }, ...service.staff].map(
              (p) => (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={staff === p.id}
                  onClick={() => {
                    setStaff(p.id);
                    setSlot(null);
                  }}
                  className={chip(staff === p.id)}
                >
                  {p.name}
                </button>
              ),
            )}
          </div>
        </section>
      ) : null}

      {service ? (
        <section aria-labelledby="s3" className="flex flex-col gap-2">
          <h2 id="s3" className="text-lg font-semibold">
            {reschedule ? "2." : "3."} Dia e hora
          </h2>
          <div
            role="radiogroup"
            aria-label="Dia"
            className="flex gap-2 overflow-x-auto pb-1"
          >
            {days.slice(0, 14).map((d) => (
              <button
                key={d}
                type="button"
                role="radio"
                aria-checked={day === d}
                onClick={() => {
                  setDay(d);
                  setSlot(null);
                }}
                className={`${chip(day === d)} flex-none text-center text-sm capitalize`}
              >
                {dayFmt.format(new Date(`${d}T00:00:00Z`))}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-sm">
            Outro dia:
            <input
              type="date"
              min={days[0]}
              max={days.at(-1)}
              value={day}
              onChange={(e) => {
                if (e.target.value) {
                  setDay(e.target.value);
                  setSlot(null);
                }
              }}
              className="h-10 rounded-[10px] border-0 bg-[#f6f5f1] px-2 shadow-[inset_0_0_0_1px_#e6e2d9]"
            />
          </label>
          <div aria-live="polite" className="min-h-12">
            {loading || slots === null ? (
              <p className="text-muted">A procurar horas livres…</p>
            ) : slots.length === 0 ? (
              <p className="text-muted">
                Sem horas livres neste dia. Experimente outro dia ou outro
                profissional.
              </p>
            ) : (
              <div
                role="radiogroup"
                aria-label="Hora"
                className="grid grid-cols-4 gap-2 sm:grid-cols-6"
              >
                {slots.map((s) => (
                  <button
                    key={s}
                    type="button"
                    role="radio"
                    aria-checked={slot === s}
                    onClick={() => setSlot(s)}
                    className={`${chip(slot === s)} text-center`}
                  >
                    {formatHour(new Date(s))}
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>
      ) : null}

      {error ? (
        <p
          role="alert"
          data-testid="booking-error"
          className="rounded-xl bg-[#fdecec] p-3 text-sm text-[#8a1c1c]"
        >
          {error}
        </p>
      ) : null}

      {service && slot ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-[#083050] bg-white p-4">
          <p>
            <strong>{service.name}</strong>
            <br />
            <span className="first-letter:uppercase">
              {formatLongDateTime(new Date(slot))}
            </span>
            {staff !== ANY
              ? ` · ${service.staff.find((p) => p.id === staff)?.name}`
              : ""}
          </p>
          {service.requiresConfirmation ? (
            <p className="text-sm text-[#5c4415]">
              A clínica confirma esta marcação antes de ficar fechada.
            </p>
          ) : null}
          {needsPay ? (
            <p
              className="rounded-xl bg-[#fbf6ec] p-3 text-sm text-[#5c4415]"
              data-testid="booking-pay-notice"
            >
              Para ficar marcada, pague{" "}
              <strong>{formatEuros(service.priceCents)}</strong> por MB WAY nos{" "}
              <strong>{payInfo?.holdMinutes} minutos</strong> seguintes. Se não
              pagar, a hora fica livre outra vez.
            </p>
          ) : null}
          <button
            type="button"
            disabled={saving}
            onClick={() =>
              startSaving(async () => {
                if (simulate) {
                  setDone(
                    `Simulação: o cliente veria «${
                      service.requiresConfirmation
                        ? "Pedido enviado: a clínica vai confirmar."
                        : "Marcação feita!"
                    }». Nada foi marcado.`,
                  );
                  return;
                }
                const r = await bookAction({
                  serviceId: service.id,
                  staffId: staff === ANY ? null : staff,
                  startsAt: slot,
                  rescheduleId: reschedule?.id,
                });
                if (r.ok && r.payment) {
                  const href = payHref([r.payment.key]);
                  setPayLink(href);
                  setDone(
                    `Hora guardada até às ${formatHour(new Date(r.payment.holdUntil))}. Falta pagar por MB WAY.`,
                  );
                  router.push(href);
                } else if (r.ok) {
                  setDone(
                    reschedule
                      ? "Marcação mudada."
                      : service.requiresConfirmation
                        ? "Pedido enviado: a clínica vai confirmar."
                        : "Marcação feita!",
                  );
                } else {
                  setError(r.message);
                  setSlot(null);
                  // Recarregar as horas (a escolhida pode ter sido ocupada).
                  const again = await getSlots(
                    service.id,
                    staff === ANY ? null : staff,
                    day,
                  );
                  if (again.ok) setSlots(again.slots);
                }
              })
            }
            className="h-12 rounded-xl bg-[#083050] font-semibold text-white disabled:opacity-60"
          >
            {reschedule
              ? "Confirmar a nova hora"
              : needsPay
                ? "Marcar e pagar"
                : "Confirmar marcação"}
          </button>
        </div>
      ) : null}
    </div>
  );
}
