"use client";

import { useState, useTransition } from "react";
import {
  calendarFeedCreateAction,
  calendarFeedOffAction,
  type CalendarFeedState,
} from "@/app/(equipa)/conta/calendar-actions";
import { feedUrls } from "@/lib/agenda/ical";

/**
 * «Agenda no calendário do telemóvel»: link pessoal (iCal) que mostra só «Ocupado» nas horas
 * marcadas. Quem tiver o link vê as horas: por isso dá para trocar e desligar.
 */
export function CalendarFeedCard({
  initial,
  baseUrl,
  lastUsedLabel,
}: {
  initial: CalendarFeedState;
  baseUrl: string;
  lastUsedLabel: string | null;
}) {
  const [state, setState] = useState(initial);
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();
  const urls = state.token ? feedUrls(baseUrl, state.token) : null;

  const run = (fn: () => Promise<CalendarFeedState>) =>
    start(async () => {
      setCopied(false);
      setState(await fn());
    });

  return (
    <section
      data-testid="calendar-feed"
      className="shadow-card flex flex-col gap-3 rounded-[22px] bg-white p-5"
    >
      <h2 className="text-lg font-semibold text-[#083050]">
        Agenda no calendário do telemóvel
      </h2>
      <p className="text-sm text-[#5b6b7a]">
        As tuas horas marcadas aparecem no calendário do telemóvel (Google ou
        iPhone) só como <strong>«Ocupado»</strong>: sem nomes de clientes, sem
        serviços e sem notas. Atualiza sozinho (o calendário vai buscar as
        mudanças de tempos a tempos, pode demorar algumas horas).
      </p>
      {urls ? (
        <>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">O teu link</span>
            <input
              readOnly
              value={urls.https}
              data-testid="calendar-feed-url"
              onFocus={(e) => e.currentTarget.select()}
              className="rounded-xl bg-[#f6f5f1] px-3 py-2 font-mono text-xs shadow-[inset_0_0_0_1px_#e6e2d9]"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <a
              href={urls.webcal}
              className="rounded-full bg-[#083050] px-4 py-2 text-sm font-semibold text-white"
            >
              Abrir no calendário
            </a>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard?.writeText(urls.https);
                setCopied(true);
              }}
              className="rounded-full bg-[#f1f4f8] px-4 py-2 text-sm font-semibold text-[#083050]"
            >
              {copied ? "Copiado ✓" : "Copiar link"}
            </button>
          </div>
          <p className="text-sm text-[#5b6b7a]">
            No Google Calendar: no computador, «Outros calendários» → «+» → «A
            partir do URL» e cola o link. No iPhone: carrega em «Abrir no
            calendário» e confirma «Subscrever».
            {lastUsedLabel ? ` Último acesso: ${lastUsedLabel}.` : ""}
          </p>
          <p className="text-sm text-[#5b6b7a]">
            Quem tiver o link vê as tuas horas ocupadas. Não o partilhes; se o
            perderes ou mudares de telemóvel, cria um link novo (o antigo deixa
            de funcionar).
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={pending}
              onClick={() => run(() => calendarFeedCreateAction(true))}
              className="rounded-full bg-[#f1f4f8] px-4 py-2 text-sm font-semibold text-[#083050] disabled:opacity-60"
            >
              Criar link novo
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => run(calendarFeedOffAction)}
              className="rounded-full bg-[#f1f4f8] px-4 py-2 text-sm font-semibold text-[#9b1c1c] disabled:opacity-60"
            >
              Desligar
            </button>
          </div>
        </>
      ) : (
        <div>
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => calendarFeedCreateAction(false))}
            className="rounded-full bg-[#083050] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            Ligar a agenda no calendário
          </button>
        </div>
      )}
      {state.error && (
        <p role="alert" className="text-sm text-[#9b1c1c]">
          {state.error}
        </p>
      )}
    </section>
  );
}
