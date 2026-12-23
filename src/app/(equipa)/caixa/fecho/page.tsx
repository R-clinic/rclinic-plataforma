import type { Metadata } from "next";
import Link from "next/link";
import { CashClosingForm } from "@/components/billing/CashClosingForm";
import { getMyPermissions } from "@/lib/auth/permissions";
import { getStaffSession } from "@/lib/auth/staff";
import {
  differenceText,
  differenceTone,
  parseClosingInfo,
} from "@/lib/billing/cash-closing";
import { formatEuros } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { addDays, dateKeyOf, isDateKey } from "@/lib/time/lisbon";
import { formatDateKey, formatHour } from "@/lib/time/format";

export const metadata: Metadata = { title: "Fecho de caixa" };
export const instant = false;

const TONE = {
  ok: "text-[#1d6b3a]",
  over: "text-[#7a4a00]",
  short: "text-[#a3261b]",
};

/** Fecho de caixa do dia: contar o dinheiro e comparar com o registado. */
export default async function CashClosingPage({
  searchParams,
}: PageProps<"/caixa/fecho">) {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const perms = await getMyPermissions();
  const canEdit = perms.has("payments.manage");
  if (!canEdit && !perms.has("reports.billing"))
    return (
      <main className="p-8">
        <p>Não tens permissão para ver a caixa.</p>
      </main>
    );

  const sp = await searchParams;
  const today = dateKeyOf(new Date());
  const day =
    typeof sp.data === "string" && isDateKey(sp.data) && sp.data <= today
      ? sp.data
      : today;
  const supabase = await createClient();
  const { data: raw } = await supabase.rpc("cash_closing_info", { p_day: day });
  const info = parseClosingInfo(raw);
  const last = info?.closings[0] ?? null;
  const totalDay = info?.totals.reduce((s, t) => s + t.cents, 0) ?? 0;

  return (
    <main className="mx-auto flex w-full max-w-[1000px] flex-col gap-5 px-4 py-6 sm:px-8">
      <div className="flex flex-wrap items-center gap-3">
        <Link
          href={`/caixa?periodo=dia&data=${day}`}
          className="text-[13px] font-bold text-[#083050] hover:underline"
        >
          ‹ Livro de caixa
        </Link>
        <h1 className="mr-2 w-full text-2xl font-bold tracking-tight sm:w-auto">
          Fecho de caixa
        </h1>
        <div className="flex items-center gap-0.5 rounded-[10px] bg-white p-0.5 ring-1 ring-[#ece9e2]">
          <Link
            href={`/caixa/fecho?data=${addDays(day, -1)}`}
            aria-label="Dia anterior"
            className="flex size-8 items-center justify-center rounded-lg text-[#33475a] hover:bg-[#f6f5f1]"
          >
            ‹
          </Link>
          <span
            className="px-2 text-[13px] font-bold"
            data-testid="closing-day"
          >
            {day === today ? `Hoje, ${formatDateKey(day)}` : formatDateKey(day)}
          </span>
          {day < today ? (
            <Link
              href={`/caixa/fecho?data=${addDays(day, 1)}`}
              aria-label="Dia seguinte"
              className="flex size-8 items-center justify-center rounded-lg text-[#33475a] hover:bg-[#f6f5f1]"
            >
              ›
            </Link>
          ) : (
            <span className="size-8" />
          )}
        </div>
      </div>

      {!info ? (
        <p>Não foi possível ler a caixa deste dia.</p>
      ) : (
        <>
          <section className="shadow-card rounded-[22px] bg-white p-5">
            <h2 className="mb-3 text-base font-bold">Recebido neste dia</h2>
            {info.totals.length ? (
              <ul
                className="grid gap-2 sm:grid-cols-3"
                data-testid="closing-totals"
              >
                {info.totals.map((t) => (
                  <li
                    key={t.method}
                    className="flex items-center justify-between rounded-xl bg-[#faf9f6] px-3 py-2 text-sm"
                  >
                    <span className="font-semibold text-[#33475a]">
                      {t.label}
                    </span>
                    <span className="font-bold tabular-nums">
                      {formatEuros(t.cents)}
                    </span>
                  </li>
                ))}
                <li className="flex items-center justify-between rounded-xl bg-[#f1f4f8] px-3 py-2 text-sm">
                  <span className="font-bold text-[#083050]">Total</span>
                  <span className="font-bold tabular-nums">
                    {formatEuros(totalDay)}
                  </span>
                </li>
              </ul>
            ) : (
              <p className="text-sm text-[#5b6b7a]">
                Nenhum pagamento registado neste dia.
              </p>
            )}
            <p className="mt-3 text-xs text-[#5b6b7a]">
              Só o dinheiro se conta na gaveta; MB WAY, Multibanco e
              transferências confirmam-se no banco.
            </p>
          </section>

          {last ? (
            <section
              className="shadow-card rounded-[22px] bg-white p-5"
              data-testid="closing-done"
            >
              <h2 className="text-base font-bold">
                Caixa fechada às {formatHour(new Date(last.at))}
                {last.by ? ` por ${last.by}` : ""}
              </h2>
              <p
                className={`mt-1 text-sm font-bold ${TONE[differenceTone(last.difference)]}`}
              >
                Contado {formatEuros(last.counted)} ·{" "}
                {differenceText(last.difference)}
              </p>
              {last.reason ? (
                <p className="mt-1 text-sm text-[#33475a]">
                  Motivo: {last.reason}
                </p>
              ) : null}
              <p className="mt-1 text-sm text-[#5b6b7a]">
                Fundo {formatEuros(last.opening)} · ficou na caixa{" "}
                {formatEuros(last.kept)}
              </p>
              {last.cash_in !== info.cashIn ? (
                <p
                  className="mt-2 rounded-lg bg-[#fdf3e1] px-3 py-2 text-sm font-semibold text-[#7a4a00]"
                  data-testid="closing-changed"
                >
                  Os pagamentos em dinheiro mudaram depois do fecho (
                  {formatEuros(last.cash_in)} → {formatEuros(info.cashIn)}).
                  Confira e feche outra vez.
                </p>
              ) : null}
              {info.closings.length > 1 ? (
                <details className="mt-3">
                  <summary className="cursor-pointer text-[13px] font-bold text-[#083050]">
                    Fechos anteriores deste dia ({info.closings.length - 1})
                  </summary>
                  <ul className="mt-2 flex flex-col gap-1 text-sm text-[#33475a]">
                    {info.closings.slice(1).map((c) => (
                      <li key={c.id}>
                        {formatHour(new Date(c.at))}
                        {c.by ? ` · ${c.by}` : ""} · contado{" "}
                        {formatEuros(c.counted)} ·{" "}
                        {differenceText(c.difference)}
                        {c.reason ? ` · ${c.reason}` : ""}
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
            </section>
          ) : null}

          {canEdit ? (
            <section className="shadow-card rounded-[22px] bg-white p-5">
              <h2 className="mb-3 text-base font-bold">
                {last ? "Corrigir o fecho" : "Contar e fechar"}
              </h2>
              <CashClosingForm
                key={`${day}-${info.closings.length}`}
                day={day}
                cashIn={info.cashIn}
                suggestedOpening={last ? last.opening : info.suggestedOpening}
                closedBefore={Boolean(last)}
              />
            </section>
          ) : null}

          <section className="shadow-card rounded-[22px] bg-white p-5">
            <h2 className="mb-3 text-base font-bold">Últimos fechos</h2>
            {info.recent.length ? (
              <ul
                className="divide-y divide-[#f1eee8]"
                data-testid="closing-recent"
              >
                {info.recent.map((r) => (
                  <li
                    key={r.day}
                    className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm"
                  >
                    <Link
                      href={`/caixa/fecho?data=${r.day}`}
                      className="w-32 font-bold text-[#083050] hover:underline"
                    >
                      {formatDateKey(r.day)}
                    </Link>
                    <span className="tabular-nums">
                      {formatEuros(r.counted)}
                    </span>
                    <span
                      className={`font-bold ${TONE[differenceTone(r.difference)]}`}
                    >
                      {differenceText(r.difference)}
                    </span>
                    {r.by ? (
                      <span className="text-[#5b6b7a]">{r.by}</span>
                    ) : null}
                    {r.changed ? (
                      <span className="rounded-full bg-[#fdf3e1] px-2 py-0.5 text-xs font-bold text-[#7a4a00]">
                        Mudou depois do fecho
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-[#5b6b7a]">
                Ainda não há fechos nos últimos 30 dias.
              </p>
            )}
          </section>
        </>
      )}
    </main>
  );
}
