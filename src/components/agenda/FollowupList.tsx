import Link from "next/link";
import type { Followup } from "@/lib/agenda/no-show-data";
import {
  attemptsText,
  CONTACT_DAYS,
  followupWhat,
  nextBookingText,
} from "@/lib/agenda/no-show-contacts";
import { NoShowContactButtons } from "./NoShowContactButtons";

/** Ecrã «Hoje»: quem faltou ou desmarcou tarde e ainda não foi contactado. */
export function FollowupList({
  rows,
  canSeeClients,
}: {
  rows: Followup[];
  canSeeClients: boolean;
}) {
  const now = new Date();
  return (
    <section
      aria-labelledby="today-contact"
      data-testid="today-contact"
      className="shadow-card overflow-hidden rounded-[22px] bg-white"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 border-b border-[#ece9e2] px-4 py-3">
        <h2 id="today-contact" className="font-semibold text-[#083050]">
          📞 Contactar{" "}
          <span className="text-sm font-normal text-[#5b6b7a]">
            ({rows.length})
          </span>
        </h2>
        <p className="text-xs text-[#5b6b7a]">
          Faltaram ou desmarcaram tarde. Saem ao registar o contacto, ou ao fim
          de {CONTACT_DAYS} dias.
        </p>
      </div>
      {rows.length ? (
        <ul className="divide-y divide-[#ece9e2]">
          {rows.map((r) => {
            const tries = attemptsText(
              r.attempts,
              r.lastAttemptAt,
              r.lastAttemptBy,
              now,
            );
            const next = nextBookingText(r.nextStartsAt, now);
            return (
              <li
                key={r.appointmentId}
                data-testid="contact-row"
                className="flex flex-col gap-2 px-4 py-3 md:flex-row md:items-center md:justify-between"
              >
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-x-2">
                    {canSeeClients ? (
                      <Link
                        href={`/clientes/${r.clientId}`}
                        className="font-semibold hover:underline"
                      >
                        {r.clientName}
                      </Link>
                    ) : (
                      <span className="font-semibold">{r.clientName}</span>
                    )}
                    {r.phone ? (
                      <a
                        href={`tel:${r.phone}`}
                        className="text-sm text-[#083050] underline-offset-2 hover:underline"
                      >
                        {r.phone}
                      </a>
                    ) : null}
                  </p>
                  <p className="text-sm text-[#5b6b7a]">
                    {[
                      followupWhat(r.status, r.startsAt, now),
                      r.staffName && `com ${r.staffName}`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {tries || next ? (
                    <ul className="mt-1 flex flex-wrap gap-1.5">
                      {tries ? (
                        <li className="rounded-lg bg-[#fbf6ec] px-2 py-0.5 text-xs font-medium text-[#5c4415]">
                          {tries}
                        </li>
                      ) : null}
                      {next ? (
                        <li
                          data-testid="contact-next"
                          className="rounded-lg bg-[#e3f1e6] px-2 py-0.5 text-xs font-medium text-[#1d5b2c]"
                        >
                          {next}
                        </li>
                      ) : null}
                    </ul>
                  ) : null}
                </div>
                <NoShowContactButtons appointmentId={r.appointmentId} />
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="px-4 py-4 text-sm text-[#5b6b7a]">
          Ninguém por contactar.
        </p>
      )}
    </section>
  );
}
