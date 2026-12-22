import type { Metadata } from "next";
import Link from "next/link";
import { getStaffSession } from "@/lib/auth/staff";
import { getMyPermissions } from "@/lib/auth/permissions";
import { ReportsTabs } from "@/components/reports/ReportsTabs";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/time/format";
import { dateKeyOf } from "@/lib/time/lisbon";
import { reportRange } from "@/lib/reports/range";
import {
  type QuestionStat,
  type ScoreCount,
  questionStatShare,
  questionStatText,
  scoreBars,
  surveySummary,
} from "@/lib/messages/survey";

export const metadata: Metadata = { title: "Inquérito de satisfação" };
export const instant = false;

type Results = {
  sent: number;
  scores: ScoreCount[];
  questions: QuestionStat[];
  by_discipline: { discipline: string; n: number; avg: number }[];
  min_staff: number;
  /** Só para quem tem `surveys.staff` (administrador); senão null. */
  by_staff:
    | {
        staff: string;
        n: number;
        avg: number | null;
        questions: QuestionStat[];
      }[]
    | null;
  comments: {
    at: string;
    score: number;
    question: string;
    comment: string;
    /** Profissional da consulta (só para o administrador). */
    staff: string | null;
  }[];
};

const PERIODS = [
  { id: "mes", label: "Mês" },
  { id: "ano", label: "Ano" },
] as const;

/** Resultados do inquérito: números e comentários, sem nomes de clientes. */
export default async function SurveyResultsPage({
  searchParams,
}: PageProps<"/relatorios/inquerito">) {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const perms = await getMyPermissions();
  if (!perms.has("reports.view"))
    return (
      <main className="flex-1 px-4 py-8 sm:px-6">
        <p>Os relatórios são só para o administrador.</p>
      </main>
    );

  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? sp[k] : undefined);
  const range = reportRange(
    { periodo: one("periodo") === "ano" ? "ano" : "mes", data: one("data") },
    dateKeyOf(new Date()),
  );
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("survey_results", {
    p_from: range.from,
    p_to: range.to,
  });
  if (error) throw error;
  const r = data as unknown as Results;
  const s = surveySummary(r.scores);
  const bars = scoreBars(r.scores);
  const max = Math.max(1, ...bars.map((b) => b.n));
  const href = (over: Record<string, string>) =>
    `/relatorios/inquerito?${new URLSearchParams({ periodo: range.period, data: range.from, ...over })}`;

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6">
      <h1 className="text-2xl font-semibold">Relatórios</h1>
      <ReportsTabs current="inquerito" perms={perms} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Inquérito de satisfação</h2>
          <p className="text-sm text-[#5b6b7a]">
            Respostas dos clientes, sem nomes de quem respondeu.
          </p>
        </div>
        <nav
          aria-label="Período"
          className="flex w-fit flex-wrap rounded-[18px] bg-[#f1efe9] p-0.5"
        >
          {PERIODS.map((p) => (
            <Link
              key={p.id}
              href={href({ periodo: p.id })}
              aria-current={range.period === p.id ? "page" : undefined}
              className={`flex h-8 items-center rounded-full px-3 text-[13px] ${
                range.period === p.id
                  ? "glass-pill font-bold text-[#083050]"
                  : "font-semibold text-[#4a5b6b]"
              }`}
            >
              {p.label}
            </Link>
          ))}
        </nav>
      </div>

      <div className="flex items-center gap-3">
        {range.prev ? (
          <Link
            href={href({ data: range.prev })}
            aria-label="Período anterior"
            className="flex size-9 items-center justify-center rounded-[10px] bg-white text-[#33475a] ring-1 ring-[#ece9e2] hover:bg-[#f6f5f1]"
          >
            ‹
          </Link>
        ) : null}
        <h2 className="text-lg font-semibold">{range.label}</h2>
        {range.next ? (
          <Link
            href={href({ data: range.next })}
            aria-label="Período seguinte"
            className="flex size-9 items-center justify-center rounded-[10px] bg-white text-[#33475a] ring-1 ring-[#ece9e2] hover:bg-[#f6f5f1]"
          >
            ›
          </Link>
        ) : null}
      </div>

      <ul
        data-testid="survey-summary"
        className="grid grid-cols-2 gap-3 sm:grid-cols-4"
      >
        <Tile label="Enviados" value={String(r.sent)} />
        <Tile label="Respostas" value={String(s.total)} />
        <Tile
          label="Nota média (0–10)"
          value={s.average === null ? "—" : s.average.toLocaleString("pt-PT")}
        />
        <Tile
          label="Índice de recomendação"
          value={s.nps === null ? "—" : String(s.nps)}
          help="% de 9–10 menos % de 0–6 (de −100 a 100)"
        />
      </ul>

      {r.questions.length ? (
        <section
          className="shadow-card rounded-[22px] bg-white p-5"
          data-testid="survey-questions"
        >
          <h2 className="mb-4 font-semibold text-[#083050]">Por pergunta</h2>
          <ul className="flex flex-col gap-3">
            {r.questions.map((q) => (
              <li
                key={q.q}
                className="grid gap-1 sm:grid-cols-[1fr_14rem] sm:items-center sm:gap-4"
              >
                <span className="text-sm">{q.label}</span>
                <span className="flex items-center gap-2">
                  <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#f1eee8]">
                    <span
                      className="block h-full rounded-full bg-[#083050]"
                      style={{
                        width: `${questionStatShare(q.kind, q.avg) * 100}%`,
                      }}
                    />
                  </span>
                  <span className="w-24 text-right text-sm font-semibold text-[#083050] tabular-nums">
                    {questionStatText(q.kind, q.avg)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {r.by_staff ? (
        <section
          className="shadow-card rounded-[22px] bg-white p-5"
          data-testid="survey-staff"
        >
          <h2 className="font-semibold text-[#083050]">Por profissional</h2>
          <p className="mb-3 text-sm text-[#5b6b7a]">
            Só o administrador vê esta parte. Com menos de {r.min_staff}{" "}
            respostas, as médias ainda dizem pouco.
          </p>
          {r.by_staff.length ? (
            <ul className="flex flex-col divide-y divide-[#ece9e2]">
              {r.by_staff.map((m) => (
                <li key={m.staff} className="py-2.5">
                  <details>
                    <summary className="flex cursor-pointer flex-wrap items-baseline justify-between gap-2">
                      <span className="font-semibold">{m.staff}</span>
                      <span className="text-sm text-[#33475a] tabular-nums">
                        {m.n} {m.n === 1 ? "resposta" : "respostas"} ·{" "}
                        {m.avg === null
                          ? "—"
                          : `nota ${Number(m.avg).toLocaleString("pt-PT")} de 10`}
                        {m.n < r.min_staff ? " · poucas respostas" : ""}
                      </span>
                    </summary>
                    {m.questions.length ? (
                      <table className="mt-2 w-full text-sm">
                        <thead className="text-left text-xs text-[#5b6b7a]">
                          <tr>
                            <th className="py-1 font-semibold">Pergunta</th>
                            <th className="py-1 text-right font-semibold">
                              {m.staff}
                            </th>
                            <th className="py-1 text-right font-semibold">
                              Clínica
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {m.questions.map((q) => (
                            <tr key={q.q} className="border-t border-[#ece9e2]">
                              <td className="py-1.5 pr-2">{q.label}</td>
                              <td className="py-1.5 pl-2 text-right whitespace-nowrap tabular-nums">
                                {questionStatText(q.kind, q.avg)}
                              </td>
                              <td className="py-1.5 pl-2 text-right whitespace-nowrap text-[#5b6b7a] tabular-nums">
                                {questionStatText(
                                  q.kind,
                                  r.questions.find((c) => c.q === q.q)?.avg ??
                                    null,
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <p className="mt-2 text-sm text-[#5b6b7a]">
                        Ainda sem respostas às outras perguntas.
                      </p>
                    )}
                  </details>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-[#5b6b7a]">Ainda sem respostas.</p>
          )}
        </section>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="shadow-card rounded-[22px] bg-white p-5">
          <h2 className="mb-1 font-semibold text-[#083050]">
            Recomendaria a Rclinic? (0 a 10)
          </h2>
          <p className="mb-4 text-xs text-[#5b6b7a]">
            Quantas pessoas deram cada nota
          </p>
          <div className="flex h-40 items-end gap-1.5" aria-hidden>
            {bars.map((b) => (
              <div
                key={b.score}
                className="flex flex-1 flex-col items-center gap-1"
              >
                <span className="text-xs text-[#5b6b7a] tabular-nums">
                  {b.n || ""}
                </span>
                <div
                  className={`w-full rounded-t-md ${b.score >= 9 ? "bg-[#2f7d5b]" : b.score <= 6 ? "bg-[#b5483c]" : "bg-[#c89d56]"}`}
                  style={{ height: `${(b.n / max) * 120}px` }}
                />
                <span className="text-xs font-semibold text-[#33475a] tabular-nums">
                  {b.score}
                </span>
              </div>
            ))}
          </div>
          <p className="mt-3 text-sm text-[#5b6b7a]">
            {s.promoters} deram 9 ou 10 · {s.detractors} deram 6 ou menos
          </p>
          {r.by_discipline.length ? (
            <table className="mt-4 w-full text-sm">
              <thead className="text-left text-xs text-[#5b6b7a]">
                <tr>
                  <th className="py-1 font-semibold">Especialidade</th>
                  <th className="py-1 text-right font-semibold">Respostas</th>
                  <th className="py-1 text-right font-semibold">Média</th>
                </tr>
              </thead>
              <tbody>
                {r.by_discipline.map((d) => (
                  <tr key={d.discipline} className="border-t border-[#ece9e2]">
                    <td className="py-1.5">{d.discipline}</td>
                    <td className="py-1.5 text-right tabular-nums">{d.n}</td>
                    <td className="py-1.5 text-right tabular-nums">
                      {Number(d.avg).toLocaleString("pt-PT")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
        </section>

        <section
          className="shadow-card rounded-[22px] bg-white p-5"
          data-testid="survey-comments"
        >
          <h2 className="mb-3 font-semibold text-[#083050]">Comentários</h2>
          {r.comments.length ? (
            <ul className="flex flex-col divide-y divide-[#ece9e2]">
              {r.comments.map((c, i) => (
                <li key={i} className="py-2.5">
                  <p className="text-xs text-[#5b6b7a]">
                    {formatDate(c.at)} · nota {c.score}
                    {c.staff ? ` · ${c.staff}` : ""}
                    {c.question ? ` · ${c.question}` : ""}
                  </p>
                  <p className="whitespace-pre-line">{c.comment}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-[#5b6b7a]">Ainda sem comentários.</p>
          )}
        </section>
      </div>
      <p className="text-sm text-[#5b6b7a]">
        Não mostramos quem respondeu. Perguntas: Definições → Inquérito de
        satisfação. Ligar ou desligar o envio: Definições → Mensagens.
      </p>
    </main>
  );
}

function Tile({
  label,
  value,
  help,
}: {
  label: string;
  value: string;
  help?: string;
}) {
  return (
    <li className="shadow-card rounded-2xl bg-white px-4 py-3">
      <span className="block text-2xl font-semibold text-[#083050] tabular-nums">
        {value}
      </span>
      <span className="block text-xs leading-snug text-[#5b6b7a]">{label}</span>
      {help ? (
        <span className="block text-xs leading-snug text-[#5b6b7a]">
          {help}
        </span>
      ) : null}
    </li>
  );
}
