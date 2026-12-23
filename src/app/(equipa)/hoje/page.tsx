import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { getStaffSession } from "@/lib/auth/staff";
import { TodayRowActions } from "@/components/agenda/TodayRowActions";
import { birthdayText } from "@/lib/agenda/today";
import { loadToday } from "@/lib/agenda/today-data";
import { loadFollowups } from "@/lib/agenda/no-show-data";
import { getMyPermissions } from "@/lib/auth/permissions";
import { FollowupList } from "@/components/agenda/FollowupList";
import {
  CallbackRequests,
  type CallbackRow,
} from "@/components/agenda/CallbackRequests";
import { createClient } from "@/lib/supabase/server";
import { formatEuros } from "@/lib/money";
import { formatHour } from "@/lib/time/format";
import { addDays, dateKeyOf, formatLongDate } from "@/lib/time/lisbon";

export const metadata: Metadata = { title: "Hoje" };
export const instant = false;

/**
 * Ecrã «Hoje» (melhoria n.º 4): numa página, quem vem hoje e o que a receção precisa
 * de saber de cada um (confirmou, deve, questionário, pack a acabar, faltas) e quem faz
 * anos. `?dia=amanha` mostra o dia seguinte (para preparar a véspera). A lista
 * «Contactar» (quem faltou ou desmarcou tarde) aparece nos dois.
 */
export default async function TodayPage({ searchParams }: PageProps<"/hoje">) {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;

  const sp = await searchParams;
  const tomorrow = sp.dia === "amanha";
  const today = dateKeyOf(new Date());
  const day = tomorrow ? addDays(today, 1) : today;
  const [data, perms] = await Promise.all([loadToday(day), getMyPermissions()]);
  // Lista «Contactar»: só para quem marca para todos (a receção).
  const followups = perms.has("agenda.manage") ? await loadFollowups() : null;
  const callbacks = perms.has("agenda.manage") ? await loadCallbacks() : [];
  const s = data.summary;

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 px-4 py-6 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-[#083050]">
            {tomorrow ? "Amanhã" : "Hoje"}
          </h1>
          <p className="text-sm text-[#5b6b7a] first-letter:uppercase">
            {formatLongDate(day)}
          </p>
        </div>
        <nav aria-label="Dia" className="flex gap-1 text-sm font-semibold">
          <DayLink href="/hoje" on={!tomorrow}>
            Hoje
          </DayLink>
          <DayLink href="/hoje?dia=amanha" on={tomorrow}>
            Amanhã
          </DayLink>
          <Link
            href={`/agenda?vista=dia&data=${day}`}
            className="rounded-full bg-[#f1f4f8] px-3 py-1.5 text-[#083050]"
          >
            Abrir na agenda
          </Link>
        </nav>
      </header>

      <ul
        aria-label="Resumo do dia"
        data-testid="today-summary"
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6"
      >
        <Tile label="Marcações" value={s.appointments} />
        <Tile label="Por chegar" value={s.toArrive} />
        <Tile label="Confirmaram" value={s.confirmed} />
        {data.canSeeDebts ? (
          <Tile label="Com dívida" value={s.withDebt} warn />
        ) : null}
        <Tile label="Questionários por preencher" value={s.questionnaires} />
        <Tile label="Packs a acabar" value={s.packs} />
      </ul>

      <CallbackRequests rows={callbacks} />

      {followups ? (
        <FollowupList rows={followups} canSeeClients={data.canSeeClients} />
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <section
          aria-labelledby="today-list"
          className="shadow-card overflow-hidden rounded-[22px] bg-white"
        >
          <h2
            id="today-list"
            className="border-b border-[#ece9e2] px-4 py-3 font-semibold text-[#083050]"
          >
            Quem vem
          </h2>
          {data.rows.length ? (
            <ul className="divide-y divide-[#ece9e2]">
              {data.rows.map((r) => (
                <li
                  key={r.id}
                  data-testid="today-row"
                  className={`flex flex-wrap gap-3 px-4 py-3 sm:flex-nowrap ${r.done ? "bg-[#faf9f6]" : ""}`}
                >
                  <span
                    aria-hidden
                    className="mt-1 h-10 w-1 shrink-0 rounded-full"
                    style={{ backgroundColor: r.staffColor }}
                  />
                  <span className="w-12 shrink-0 pt-0.5 text-sm font-semibold text-[#083050] tabular-nums">
                    {formatHour(new Date(r.startsAt))}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      {data.canSeeClients && r.clientId ? (
                        <Link
                          href={`/clientes/${r.clientId}`}
                          className="font-semibold hover:underline"
                        >
                          {r.clientName}
                        </Link>
                      ) : (
                        <span className="font-semibold">{r.clientName}</span>
                      )}
                      <span
                        data-testid={r.standby ? "today-standby" : undefined}
                        className={`rounded-full px-2 py-0.5 text-xs font-semibold ${r.standby ? "bg-[#fdf1dc] text-[#7a4e0e]" : "bg-[#f1f4f8] text-[#33475a]"}`}
                      >
                        {r.statusLabel}
                      </span>
                      {r.confirmedByClient && !r.done ? (
                        <span
                          data-testid="today-confirmed"
                          className="rounded-full bg-[#e3f1e6] px-2 py-0.5 text-xs font-semibold text-[#1d5b2c]"
                        >
                          ✓ Confirmou
                        </span>
                      ) : null}
                    </p>
                    <p className="truncate text-sm text-[#5b6b7a]">
                      {[r.serviceName, r.staffName].filter(Boolean).join(" · ")}
                    </p>
                    <Flags r={r} />
                  </div>
                  <div className="shrink-0 self-center max-sm:w-full max-sm:pl-[76px]">
                    <TodayRowActions
                      appointmentId={r.id}
                      clientId={r.clientId}
                      clientName={r.clientName}
                      status={r.status}
                      canArrive={!tomorrow}
                      canSell={data.canSeeDebts}
                      canCreateClient={false}
                    />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-6 text-sm text-[#5b6b7a]">
              Não há marcações {tomorrow ? "amanhã" : "hoje"}.
            </p>
          )}
        </section>

        {data.canSeeClients ? (
          <section
            aria-labelledby="today-bdays"
            data-testid="today-birthdays"
            className="shadow-card h-fit rounded-[22px] bg-white"
          >
            <h2
              id="today-bdays"
              className="border-b border-[#ece9e2] px-4 py-3 font-semibold text-[#083050]"
            >
              🎂 Fazem anos {tomorrow ? "amanhã" : "hoje"}
            </h2>
            {data.birthdays.length ? (
              <ul className="divide-y divide-[#ece9e2]">
                {data.birthdays.map((b) => (
                  <li key={b.id} className="px-4 py-2.5">
                    <Link
                      href={`/clientes/${b.id}`}
                      className="block font-semibold hover:underline"
                    >
                      {b.name}
                    </Link>
                    <span className="text-sm text-[#5b6b7a]">
                      {birthdayText(b.age)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-4 py-4 text-sm text-[#5b6b7a]">Ninguém.</p>
            )}
          </section>
        ) : null}
      </div>
    </main>
  );
}

function Flags({
  r,
}: {
  r: {
    debtCents: number;
    questionnairePending: boolean;
    packAlerts: string[];
    attendance: string;
    done: boolean;
  };
}) {
  const items: { key: string; text: string; tone: "red" | "amber" | "blue" }[] =
    [];
  if (r.debtCents > 0)
    items.push({
      key: "debt",
      text: `Deve ${formatEuros(r.debtCents)}`,
      tone: "red",
    });
  if (r.questionnairePending && !r.done)
    items.push({
      key: "quest",
      text: "Questionário por preencher",
      tone: "blue",
    });
  for (const [i, p] of r.packAlerts.entries())
    items.push({ key: `pack${i}`, text: p, tone: "amber" });
  if (r.attendance)
    items.push({ key: "att", text: r.attendance, tone: "amber" });
  if (!items.length) return null;
  const tone = {
    red: "bg-[#fbeaea] text-[#8a1f1f]",
    amber: "bg-[#fbf6ec] text-[#5c4415]",
    blue: "bg-[#eaf1f8] text-[#083050]",
  };
  return (
    <ul className="mt-1.5 flex flex-wrap gap-1.5">
      {items.map((i) => (
        <li
          key={i.key}
          data-testid={`today-flag-${i.key.replace(/\d+$/, "")}`}
          className={`rounded-lg px-2 py-0.5 text-xs font-medium ${tone[i.tone]}`}
        >
          {i.text}
        </li>
      ))}
    </ul>
  );
}

function Tile({
  label,
  value,
  warn,
}: {
  label: string;
  value: number;
  warn?: boolean;
}) {
  return (
    <li className="shadow-card rounded-2xl bg-white px-4 py-3">
      <span
        className={`block text-2xl font-semibold tabular-nums ${warn && value ? "text-[#8a1f1f]" : "text-[#083050]"}`}
      >
        {value}
      </span>
      <span className="block text-xs leading-snug text-[#5b6b7a]">{label}</span>
    </li>
  );
}

function DayLink({
  href,
  on,
  children,
}: {
  href: string;
  on: boolean;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={on ? "page" : undefined}
      className={`rounded-full px-3 py-1.5 ${on ? "bg-[#083050] text-white" : "bg-[#f1f4f8] text-[#083050]"}`}
    >
      {children}
    </Link>
  );
}

/** Pedidos «Ligamos-lhe» do site por tratar (só quem marca para todos). */
async function loadCallbacks(): Promise<CallbackRow[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("callback_requests_open");
  return (data ?? []).map((r) => ({
    id: r.id,
    createdAt: r.created_at,
    name: r.name,
    phone: r.phone_e164,
    preferred: (["morning", "afternoon"].includes(r.preferred)
      ? r.preferred
      : "any") as CallbackRow["preferred"],
    discipline: r.discipline ?? null,
    attempts: r.attempts,
  }));
}
