import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Letterhead } from "@/components/print/Letterhead";
import { PrintButton } from "@/components/print/PrintButton";
import { getStaffSession } from "@/lib/auth/staff";
import { isUuid } from "@/lib/agenda/booking";
import { createClient } from "@/lib/supabase/server";
import { clinicInfo } from "@/lib/site/clinic-info";

export const metadata: Metadata = { title: "Declaração de presença" };
export const instant = false;

const dayFmt = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "Europe/Lisbon",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
const timeFmt = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "Europe/Lisbon",
  hour: "2-digit",
  minute: "2-digit",
});
const longDate = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "Europe/Lisbon",
  day: "numeric",
  month: "long",
  year: "numeric",
});

/**
 * Declaração de presença (utente ou acompanhante), a partir de uma marcação em
 * que o utente chegou. Por omissão NÃO indica a especialidade (é um dado de saúde).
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
  const start = new Date(a.starts_at);
  const end = new Date(a.ends_at);
  const when = `no dia ${dayFmt.format(start)}, entre as ${timeFmt.format(start)} e as ${timeFmt.format(end)}`;
  const place = `nas instalações da ${info?.company_name || "Rclinic"}`;
  const what =
    withSpecialty && discipline ? `, em consulta de ${discipline}` : "";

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
            Para os devidos efeitos, declara-se que{" "}
            {companion ? (
              <>
                <strong>{companion}</strong> esteve presente {place} {when},
                como acompanhante de <strong>{client}</strong>
                {what}.
              </>
            ) : (
              <>
                <strong>{client}</strong> esteve presente {place} {when}
                {what}.
              </>
            )}
          </p>
          <footer className="mt-auto flex flex-col gap-1 pt-12 text-sm">
            <p>
              {info?.city ? `${info.city}, ` : ""}
              {longDate.format(new Date())}
            </p>
            <div className="mt-10 w-72 border-t border-[#0b1f33] pt-1">
              <p className="font-semibold">{session.staff.fullName}</p>
              <p>Pela {info?.company_name || "Rclinic"}</p>
            </div>
          </footer>
        </article>
      ) : null}
    </main>
  );
}
