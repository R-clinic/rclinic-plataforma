"use client";

import { formatLongDateTime } from "@/lib/time/format";
import Link from "next/link";
import { useState, useTransition, type ReactNode } from "react";
import {
  pilatesAnswerAction,
  pilatesBookAction,
  pilatesCancelAction,
  pilatesWaitlistAction,
} from "@/app/cliente/pilates-actions";
import { KIND_LABEL } from "@/lib/pilates/labels";
import { formatEuros } from "@/lib/money";
import type { PortalPilates, PortalPlan } from "@/lib/portal/pilates";
import { formatDateKey } from "@/lib/time/format";
import { formatMonth } from "@/lib/time/lisbon";

const dayFmt = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "Europe/Lisbon",
  day: "numeric",
  month: "long",
});
const shortFmt = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "Europe/Lisbon",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

const btn = "h-11 rounded-xl px-4 font-semibold disabled:opacity-60";
const primary = `${btn} bg-[#083050] text-white`;
const secondary = `${btn} border border-[#d5dbe2] bg-white`;

const PORTAL_MONTH: Record<
  PortalPlan["months"][number]["status"],
  { label: string; cls: string }
> = {
  paid: { label: "Pago", cls: "bg-[#e8f4ee] text-[#1f5139]" },
  due: { label: "Em atraso", cls: "bg-[#fdecec] text-[#8a1c1c]" },
  upcoming: { label: "Por pagar", cls: "bg-[#f1f4f8] text-[#4a5b6b]" },
};

/** A minha mensalidade: o que tenho, a mudança marcada e os meses pagos/por pagar. */
function PlanCard({ plan }: { plan: PortalPlan }) {
  return (
    <section
      aria-label="A minha mensalidade"
      className="flex flex-col gap-3 rounded-2xl bg-white p-4 shadow-[0_1px_3px_rgba(11,31,51,0.08)]"
    >
      <h2 className="text-lg font-semibold">A minha mensalidade</h2>
      {plan.current ? (
        <p>
          <strong>{plan.current.name}</strong> ·{" "}
          {formatEuros(plan.current.priceCents)} por mês
          {plan.current.endsOn
            ? ` · termina a ${formatDateKey(plan.current.endsOn)}`
            : ""}
        </p>
      ) : null}
      {plan.next ? (
        <p className="text-sm">
          A partir de {formatDateKey(plan.next.startsOn)}:{" "}
          <strong>{plan.next.name}</strong> ·{" "}
          {formatEuros(plan.next.priceCents)} por mês
        </p>
      ) : null}
      {plan.months.length > 0 && (
        <ul aria-label="Meses" className="flex flex-col gap-1 text-sm">
          {plan.months.map((m) => (
            <li
              key={m.month}
              className="flex items-center justify-between gap-3"
            >
              <span className="first-letter:uppercase">
                {formatMonth(m.month)}
              </span>
              <span className="flex items-center gap-2">
                {formatEuros(m.priceCents)}
                <span
                  className={`w-20 rounded-full px-2 py-0.5 text-center text-xs font-semibold ${PORTAL_MONTH[m.status].cls}`}
                >
                  {PORTAL_MONTH[m.status].label}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="text-sm text-[#5b6b7a]">
        As mensalidades pagam-se na receção. Dúvidas? Fala connosco.
      </p>
    </section>
  );
}

export function PortalPilatesView({
  data,
  from,
  to,
  prev,
  next,
  now,
  payNow,
}: {
  data: PortalPilates;
  /** Aulas avulsas/experimentais por pagar online (se a opção estiver ligada). */
  payNow?: ReactNode;
  from: string;
  to: string;
  prev: string | null;
  next: string | null;
  now: number;
}) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const [confirming, setConfirming] = useState<string | null>(null);
  const act = (fn: () => Promise<{ ok: boolean; message: string }>) => {
    setMsg(null);
    start(async () => {
      const r = await fn();
      setMsg({ ok: r.ok, text: r.message });
      setConfirming(null);
    });
  };
  const offers = data.waitlist.filter((w) => w.status === "offered");
  const waiting = data.waitlist.filter((w) => w.status === "waiting");

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">Pilates</h1>
      {msg && (
        <p
          role={msg.ok ? "status" : "alert"}
          data-testid="pilates-result"
          className={`rounded-xl p-3 text-sm ${msg.ok ? "bg-[#e8f4ee] text-[#1f5139]" : "bg-[#fdecec] text-[#8a1c1c]"}`}
        >
          {msg.text}
        </p>
      )}
      {payNow}

      {offers.length > 0 && (
        <section aria-label="Vagas para ti" className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold">Abriu uma vaga para ti</h2>
          {offers.map((w) => (
            <div
              key={w.id}
              className="flex flex-col gap-2 rounded-2xl border-2 border-[#c89d56] bg-white p-4"
            >
              <span className="font-semibold first-letter:uppercase">
                {w.startsAt
                  ? formatLongDateTime(new Date(w.startsAt))
                  : `Lugar fixo em ${w.name}`}
              </span>
              {w.startsAt && <span className="text-[#33475a]">{w.name}</span>}
              {w.offerExpiresAt && (
                <span className="text-muted text-sm">
                  Aceita até {shortFmt.format(new Date(w.offerExpiresAt))}.
                </span>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={pending}
                  className={primary}
                  onClick={() => act(() => pilatesAnswerAction(w.id, true))}
                >
                  Aceitar
                </button>
                <button
                  type="button"
                  disabled={pending}
                  className={secondary}
                  onClick={() => act(() => pilatesAnswerAction(w.id, false))}
                >
                  Não quero
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      <section aria-label="As minhas aulas" className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">As minhas aulas</h2>
        <p className="text-muted text-sm">
          Desmarca com mais de {data.noticeHours} horas e ficas com uma
          reposição para usar noutra aula. Com menos tempo, perdes a aula.
        </p>
        {data.mine.length === 0 && (
          <p className="text-muted">Não tens aulas marcadas.</p>
        )}
        <ul className="flex flex-col gap-2">
          {data.mine.map((m) => {
            const onTime = now < new Date(m.onTimeUntil).getTime();
            return (
              <li
                key={m.id}
                aria-label={`${formatLongDateTime(new Date(m.startsAt))}, ${m.name}`}
                className="shadow-card flex flex-col gap-2 rounded-2xl bg-white p-4"
              >
                <span className="text-lg font-semibold first-letter:uppercase">
                  {formatLongDateTime(new Date(m.startsAt))}
                </span>
                <span className="text-[#33475a]">
                  {m.name} · {m.room} · {m.instructor}
                </span>
                <span className="text-muted text-sm">{KIND_LABEL[m.kind]}</span>
                {confirming === m.id ? (
                  <div className="flex flex-col gap-2 rounded-xl bg-[#fbf6ec] p-3 text-sm">
                    <span>
                      {!onTime
                        ? "Falta pouco para a aula: se desmarcares agora, perdes esta aula."
                        : m.kind === "trial"
                          ? "Podes marcar a aula experimental noutro dia."
                          : m.kind === "makeup"
                            ? "A reposição volta para ti."
                            : "Vais ficar com uma reposição para usar noutra aula."}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={pending}
                        className={primary}
                        onClick={() =>
                          act(() => pilatesCancelAction(m.id, m.kind))
                        }
                      >
                        Desmarcar
                      </button>
                      <button
                        type="button"
                        className={secondary}
                        onClick={() => setConfirming(null)}
                      >
                        Manter
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    className={`${secondary} self-start`}
                    onClick={() => setConfirming(m.id)}
                  >
                    Desmarcar
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section
        aria-label="Reposições"
        className="rounded-2xl bg-[#f4f6f9] p-4 text-sm"
      >
        {data.credits.length === 0 ? (
          <p>Não tens reposições por usar.</p>
        ) : (
          <p>
            Tens <strong>{data.credits.length}</strong> reposição(ões) por usar
            {" — "}a primeira vale até{" "}
            {dayFmt.format(new Date(data.credits[0]))}. Escolhe uma aula com
            vaga abaixo.
          </p>
        )}
        {waiting.length > 0 && (
          <p className="mt-2">
            Estás na lista de espera de {waiting.length} aula(s). Se abrir vaga,
            aparece no topo desta página.
          </p>
        )}
      </section>

      {data.plan && <PlanCard plan={data.plan} />}

      <section aria-label="Aulas com vaga" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Aulas</h2>
          <div className="flex gap-2 text-sm">
            {prev && (
              <Link
                href={`/cliente/pilates?de=${prev}`}
                className={`${secondary} flex items-center`}
              >
                ← Anteriores
              </Link>
            )}
            {next && (
              <Link
                href={`/cliente/pilates?de=${next}`}
                className={`${secondary} flex items-center`}
              >
                Seguintes →
              </Link>
            )}
          </div>
        </div>
        <p className="text-muted text-sm">
          De {dayFmt.format(new Date(`${from}T12:00:00Z`))} a{" "}
          {dayFmt.format(new Date(`${to}T12:00:00Z`))}.
          {!data.trialUsed &&
            " Ainda não experimentaste? A primeira aula é grátis."}
        </p>
        {data.sessions.length === 0 && (
          <p className="text-muted">Não há aulas nestas datas.</p>
        )}
        <ul className="flex flex-col gap-2">
          {data.sessions.map((s) => {
            const full = s.freeSpots <= 0;
            return (
              <li
                key={s.id}
                aria-label={`${formatLongDateTime(new Date(s.startsAt))}, ${s.name}`}
                className="shadow-card flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4"
              >
                <span className="flex flex-col">
                  <span className="font-semibold first-letter:uppercase">
                    {formatLongDateTime(new Date(s.startsAt))}
                  </span>
                  <span className="text-muted text-sm">
                    {s.name} · {s.room} · {s.instructor} ·{" "}
                    {full
                      ? "cheia"
                      : `${s.freeSpots} ${s.freeSpots === 1 ? "lugar livre" : "lugares livres"}`}
                  </span>
                </span>
                <span className="flex flex-wrap gap-2">
                  {s.enrolled ? (
                    <span className="rounded-full bg-[#e8f4ee] px-3 py-1 text-sm font-semibold text-[#1f5139]">
                      Inscrito
                    </span>
                  ) : !s.isOpen ? (
                    <span className="text-muted text-sm">
                      Inscrições ainda não abriram
                    </span>
                  ) : full ? (
                    s.waiting ? (
                      <span className="text-muted text-sm">
                        Na lista de espera
                      </span>
                    ) : s.canMakeup ? (
                      <button
                        type="button"
                        disabled={pending}
                        className={secondary}
                        onClick={() => act(() => pilatesWaitlistAction(s.id))}
                      >
                        Lista de espera
                      </button>
                    ) : null
                  ) : (
                    <>
                      {s.canMakeup && (
                        <button
                          type="button"
                          disabled={pending}
                          className={primary}
                          onClick={() =>
                            act(() => pilatesBookAction(s.id, "makeup"))
                          }
                        >
                          Usar reposição
                        </button>
                      )}
                      {!data.trialUsed && (
                        <button
                          type="button"
                          disabled={pending}
                          className={s.canMakeup ? secondary : primary}
                          onClick={() =>
                            act(() => pilatesBookAction(s.id, "trial"))
                          }
                        >
                          Aula experimental
                        </button>
                      )}
                    </>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
        {data.trialUsed && !data.hasFixed && (
          <p className="text-muted text-sm">
            Para um lugar fixo semanal, fala com a receção.
          </p>
        )}
      </section>
    </div>
  );
}
