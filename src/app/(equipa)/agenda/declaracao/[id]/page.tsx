import { formatFullDate } from "@/lib/time/format";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CompanyStamp } from "@/components/print/CompanyStamp";
import { Letterhead } from "@/components/print/Letterhead";
import { PrintButton } from "@/components/print/PrintButton";
import { SendEmailButton } from "@/components/print/SendEmailButton";
import { SentEmails } from "@/components/print/SentEmails";
import { sendPresenceEmailAction } from "../actions";
import { presenceSegments, presenceTimes } from "@/lib/agenda/presence";
import { formatTime } from "@/lib/time/lisbon";
import { getStaffSession } from "@/lib/auth/staff";
import { isUuid } from "@/lib/agenda/booking";
import { createClient } from "@/lib/supabase/server";
import { clinicInfo } from "@/lib/site/clinic-info";
import { TimeInput } from "@/components/ui/TimeInput";

export const metadata: Metadata = { title: "Declaração de presença" };
export const instant = false;

/**
 * Declaração de presença (utente ou acompanhante), a partir de uma marcação em
 * que o utente chegou. Por omissão NÃO indica a especialidade (é um dado de saúde).
 * As horas vêm da marcação e podem mudar-se (`inicio`/`fim`); pode enviar-se em PDF
 * para o email da ficha.
 */
export default async function PresencePage({
  params,
  searchParams,
}: PageProps<"/agenda/declaracao/[id]">) {
  const session = await getStaffSession();
  if (session.state !== "ok") return null;
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const sp = await searchParams;
  const companion =
    typeof sp.acompanhante === "string"
      ? sp.acompanhante.trim().slice(0, 120)
      : "";
  const withSpecialty = sp.especialidade === "1";

  const supabase = await createClient();
  const { data: a } = await supabase
    .from("appointments")
    .select(
      "id, starts_at, ends_at, status, client:clients(full_name), service:services(discipline:disciplines(name))",
    )
    .eq("id", id)
    .maybeSingle();
  if (!a) notFound();
  const done = a.status === "arrived" || a.status === "completed";
  const info = await clinicInfo();
  const client = a.client?.full_name ?? "—";
  const discipline = a.service?.discipline?.name ?? "";
  const times = presenceTimes(
    new Date(a.starts_at),
    new Date(a.ends_at),
    sp.inicio,
    sp.fim,
  );
  const company = info?.company_name || "Rclinic";
  const segments = presenceSegments({
    client,
    companion,
    company,
    from: times.from,
    to: times.to,
    discipline: withSpecialty && discipline ? discipline : null,
  });
  const { data: sent } = done
    ? await supabase.rpc("document_emails_list", {
        p_appointment: id,
        p_document: null as unknown as string,
      })
    : { data: null };

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-6 sm:px-6 print:max-w-none print:p-0">
      <div className="flex flex-col gap-3 print:hidden">
        <Link
          href={`/agenda?vista=dia&data=${a.starts_at.slice(0, 10)}`}
          className="text-sm font-semibold underline"
        >
          ← Agenda
        </Link>
        {!done ? (
          <p
            role="alert"
            className="rounded-xl bg-[#fdecec] p-3 text-sm text-[#8a1c1c]"
          >
            Só se emite a declaração quando a marcação está como «Chegou» ou
            «Concluída».
          </p>
        ) : (
          <form className="shadow-card flex flex-wrap items-end gap-3 rounded-2xl bg-white p-4 text-sm">
            <input type="hidden" name="marcacao" value={a.id} />
            <label className="flex flex-col gap-1 font-semibold">
              Das
              <TimeInput
                name="inicio"
                required
                defaultValue={formatTime(times.from)}
                data-testid="presence-from"
                className="h-10 rounded-[10px] border-0 bg-[#f6f5f1] px-2 font-normal shadow-[inset_0_0_0_1px_#e6e2d9]"
              />
            </label>
            <label className="flex flex-col gap-1 font-semibold">
              às
              <TimeInput
                name="fim"
                required
                defaultValue={formatTime(times.to)}
                data-testid="presence-to"
                className="h-10 rounded-[10px] border-0 bg-[#f6f5f1] px-2 font-normal shadow-[inset_0_0_0_1px_#e6e2d9]"
              />
            </label>
            <label className="flex min-w-[14rem] flex-1 flex-col gap-1 font-semibold">
              Acompanhante (opcional)
              <input
                name="acompanhante"
                defaultValue={companion}
                maxLength={120}
                placeholder="Nome de quem acompanhou"
                className="h-10 rounded-[10px] border-0 bg-[#f6f5f1] px-2 font-normal shadow-[inset_0_0_0_1px_#e6e2d9]"
              />
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                name="especialidade"
                value="1"
                defaultChecked={withSpecialty}
              />
              Indicar a especialidade
            </label>
            <button
              type="submit"
              className="h-10 rounded-[10px] bg-[#f1f4f8] px-3 font-semibold text-[#083050]"
            >
              Atualizar
            </button>
            <PrintButton />
            <SendEmailButton action={sendPresenceEmailAction} inForm />
            {times.invalid ? (
              <p
                role="alert"
                className="basis-full rounded-xl bg-[#fdecec] p-3 text-sm text-[#8a1c1c]"
              >
                A hora de fim tem de ser depois da hora de início: ficaram as
                horas da marcação.
              </p>
            ) : times.edited ? (
              <p className="basis-full text-[13px] text-[#5b6b7a]">
                Horas mudadas: a marcação era das{" "}
                {formatTime(new Date(a.starts_at))} às{" "}
                {formatTime(new Date(a.ends_at))}.
              </p>
            ) : null}
            <SentEmails rows={sent ?? []} />
          </form>
        )}
      </div>
      {done ? (
        <article
          data-testid="printable"
          className="flex min-h-[27cm] flex-col gap-6 bg-white p-10 text-[15px] leading-7 text-[#0b1f33] shadow-sm print:min-h-0 print:p-0 print:shadow-none"
        >
          <Letterhead info={info} />
          <h1 className="text-center text-xl font-semibold tracking-wide uppercase">
            Declaração de presença
          </h1>
          <p>
            {segments.map((seg, i) =>
              seg.bold ? <strong key={i}>{seg.text}</strong> : seg.text,
            )}
          </p>
          <footer className="mt-auto flex flex-col gap-1 pt-12 text-sm">
            <p>
              {info?.city ? `${info.city}, ` : ""}
              {formatFullDate(new Date())}
            </p>
            <div className="mt-10 flex flex-wrap items-end justify-between gap-6">
              <div className="w-72 border-t border-[#0b1f33] pt-1">
                <p className="font-semibold">{session.staff.fullName}</p>
                <p>Pela {company}</p>
              </div>
              <CompanyStamp info={info} />
            </div>
          </footer>
        </article>
      ) : null}
    </main>
  );
}
