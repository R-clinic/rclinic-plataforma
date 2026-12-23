import { cookies } from "next/headers";
import { BOOKING_COOKIE, readBookingCookie } from "@/lib/site/booking-cookie";
import { loadSite } from "@/lib/site/data";
import { bookingPath } from "@/lib/site/format";
import { formatDateKey, formatShortDateTime } from "@/lib/time/format";
import { dateKeyOf } from "@/lib/time/lisbon";
import { portalPackNotice } from "@/lib/billing/pack-alerts";
import type { Metadata } from "next";
import Link from "next/link";
import { CompleteProfileForm } from "@/components/portal/AccountForms";
import { clientSignOutAction } from "@/app/cliente/actions";
import { MyAppointments } from "@/components/portal/MyAppointments";
import { getPortalSession, portalIsOpen } from "@/lib/portal/session";
import { loadPortalPayables } from "@/lib/payments/queries";
import { myAppointments } from "@/lib/portal/queries";
import { myQuestionnaires } from "@/lib/portal/questionnaires";
import { createClient } from "@/lib/supabase/server";

type MyPack = {
  name: string;
  sessions_total: number;
  remaining: number;
  expires_on: string | null;
};

export const metadata: Metadata = { title: "As minhas marcações" };
export const instant = false;

export default async function ClientHomePage() {
  const session = await getPortalSession();
  if (session.state === "anonymous") return null; // o layout já redirecionou

  if (session.state === "staff") {
    return (
      <section className="flex flex-col gap-3">
        <p>
          Está com a sessão da equipa. Use a{" "}
          <Link href="/agenda" className="font-semibold underline">
            área da equipa
          </Link>
          , ou saia para entrar como cliente.
        </p>
        <form action={clientSignOutAction}>
          <button
            type="submit"
            className="h-11 rounded-xl bg-[#083050] px-4 font-semibold text-white"
          >
            Sair para entrar como cliente
          </button>
        </form>
        <p className="text-muted text-sm">
          Para testar como cliente sem sair, abre uma janela privada do
          navegador.
        </p>
      </section>
    );
  }

  if (session.state === "no_client") {
    if (!(await portalIsOpen())) {
      return (
        <p>
          As marcações online estão quase prontas. Por agora, marca pelo
          telefone.
        </p>
      );
    }
    return (
      <section className="flex flex-col gap-4">
        <h1 className="text-2xl font-semibold">Falta só um passo</h1>
        <p className="text-muted">
          Confirme os seus dados para a clínica encontrar a sua ficha.
        </p>
        <CompleteProfileForm initial={session.metadata} />
      </section>
    );
  }

  const supabase = await createClient();
  const [items, questionnaires, packsRes, payables] = await Promise.all([
    myAppointments(),
    myQuestionnaires(),
    supabase.rpc("portal_packs"),
    loadPortalPayables(),
  ]);
  // Pagar antes da consulta (só com essa opção ligada nas Definições).
  const payable = Object.fromEntries(
    (payables?.lines ?? [])
      .filter((l) => l.kind === "upcoming")
      .map((l) => [l.key.slice(2), l.amountCents]),
  );
  // Marcações online à espera do pagamento (pagar ao marcar): id → até quando.
  const holds = Object.fromEntries(
    (payables?.lines ?? []).flatMap((l) =>
      l.holdUntil ? [[l.key.slice(2), l.holdUntil]] : [],
    ),
  );
  const packs = (packsRes.data ?? []) as unknown as MyPack[];
  // Pack a acabar ou a expirar: aviso para marcar o que falta ou renovar.
  const today = dateKeyOf(new Date());
  const notice = (p: MyPack) =>
    portalPackNotice(
      {
        name: p.name,
        sessionsTotal: p.sessions_total,
        remaining: p.remaining,
        expiresOn: p.expires_on,
      },
      today,
    );
  const pendingQ = questionnaires.filter((q) => !q.reviewed);
  // Veio do site com uma especialidade escolhida e teve de entrar primeiro.
  const fromSite = readBookingCookie(
    (await cookies()).get(BOOKING_COOKIE)?.value,
  );
  const fromSiteName = fromSite
    ? ((await loadSite()).disciplines.find((d) => d.slug === fromSite.slug)
        ?.name ?? null)
    : null;
  const open = session.isOpen;
  const firstName = session.me.fullName.split(" ")[0];

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Olá, {firstName}</h1>
        {open ? (
          <Link
            href="/cliente/marcar"
            className="flex h-11 items-center rounded-xl bg-[#083050] px-4 font-semibold text-white"
          >
            Marcar
          </Link>
        ) : null}
      </div>
      {open && fromSite && fromSiteName ? (
        <p
          data-testid="continue-booking"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#f1f4f8] p-3 text-sm"
        >
          <span>
            Estava a marcar <strong>{fromSiteName.toLowerCase()}</strong>.
          </span>
          <Link
            href={bookingPath(fromSite.slug, fromSite.staff)}
            className="font-semibold text-[#083050] underline"
          >
            Continuar a marcar
          </Link>
        </p>
      ) : null}
      {!open ? (
        <p className="rounded-xl bg-[#fbf6ec] p-3 text-sm">
          As marcações online estão em pausa. Para marcar, liga para a clínica.
        </p>
      ) : null}
      {pendingQ.length ? (
        <section
          aria-labelledby="q-title"
          className="flex flex-col gap-2 rounded-2xl border border-[#c89d56] bg-[#fbf6ec] p-4"
        >
          <h2 id="q-title" className="font-semibold">
            Antes da consulta
          </h2>
          <ul className="flex flex-col gap-1 text-sm">
            {pendingQ.map((q) => (
              <li key={q.appointmentId}>
                <Link
                  href={`/cliente/questionario/${q.appointmentId}`}
                  className="font-semibold underline"
                >
                  {q.submittedAt
                    ? "Rever o questionário"
                    : "Preencher o questionário"}
                </Link>{" "}
                · {q.serviceName}, {formatShortDateTime(new Date(q.startsAt))}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {packs.length ? (
        <section aria-labelledby="packs-title" className="flex flex-col gap-2">
          <h2 id="packs-title" className="text-lg font-semibold">
            Os meus packs
          </h2>
          <ul className="flex flex-col gap-2">
            {packs.map((p, i) => (
              <li
                key={i}
                className="shadow-card rounded-2xl bg-white px-4 py-3 text-sm"
              >
                <span className="block font-semibold">{p.name}</span>
                <span className="text-muted">
                  {Math.max(p.remaining, 0)} de {p.sessions_total} sessões por
                  usar
                  {p.expires_on ? ` · até ${formatDateKey(p.expires_on)}` : ""}
                </span>
                {notice(p) ? (
                  <span
                    data-testid="pack-notice"
                    className="mt-1 block font-semibold text-[#8a5a14]"
                  >
                    {notice(p)}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <MyAppointments
        items={items}
        cutoffHours={session.cutoffHours}
        now={new Date().getTime()}
        payable={payable}
        holds={holds}
      />
    </>
  );
}
