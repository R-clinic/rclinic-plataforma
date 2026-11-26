import type { Metadata } from "next";
import {
  appLink,
  Section,
  SiteFooter,
  SiteHeader,
} from "@/components/site/SiteChrome";
import { loadSite } from "@/lib/site/data";
import { formatPhonePt } from "@/lib/site/format";

export const metadata: Metadata = {
  title: "Pilates em Vagos — Rclinic",
  description:
    "Aulas de Pilates em grupos pequenos, com horário fixo semanal, em Vagos.",
};
export const instant = false;

export default async function PilatesPage() {
  const { site } = await loadSite();
  const phone = formatPhonePt(site.phone);
  return (
    <div className="flex min-h-full flex-1 flex-col bg-white">
      <SiteHeader current="pilates" />
      <main className="flex flex-1 flex-col">
        <section className="w-full bg-[#f4f6f9]">
          <div className="mx-auto flex max-w-[1200px] flex-col gap-5 px-4 py-16 sm:px-6 sm:py-[72px]">
            <div aria-hidden="true" className="bg-accent h-1 w-14 rounded" />
            <h1 className="text-brand m-0 text-4xl leading-tight font-bold sm:text-5xl">
              Pilates em grupos pequenos
            </h1>
            <p className="m-0 max-w-[560px] text-xl leading-normal text-[#33475a]">
              Aulas com horário fixo semanal, em dois estúdios próprios, com
              profissionais da clínica.
            </p>
            <div className="mt-2 flex flex-wrap gap-3">
              <a
                href={appLink("/cliente")}
                className="bg-brand inline-flex min-h-13 items-center rounded-xl px-6 text-[17px] font-bold text-white"
              >
                Marcar aula experimental
              </a>
              {phone ? (
                <a
                  href={`tel:${site.phone}`}
                  className="border-brand text-brand inline-flex min-h-13 items-center rounded-xl border-[1.5px] px-6 text-[17px] font-bold"
                >
                  Ligar {phone}
                </a>
              ) : null}
            </div>
          </div>
        </section>

        <Section label="Como funciona">
          <h2 className="text-brand m-0 text-4xl font-bold">Como funciona</h2>
          <ul className="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-5 p-0">
            {[
              [
                "1 ou 2 vezes por semana",
                "Escolhe o seu horário fixo e fica com o lugar garantido todas as semanas.",
              ],
              [
                "Grupos pequenos",
                "Turmas pequenas, para o professor acompanhar cada pessoa.",
              ],
              [
                "Faltou? Há reposição",
                "Avisando com mais de 24 horas, repõe a aula noutro horário até um mês depois.",
              ],
              [
                "Primeira aula grátis",
                "Experimente uma aula antes de se inscrever.",
              ],
            ].map(([t, d]) => (
              <li
                key={t}
                className="flex flex-col gap-2 rounded-[18px] border border-[#e3e7ec] p-6"
              >
                <h3 className="text-brand m-0 text-[19px] font-bold">{t}</h3>
                <p className="m-0 text-[15px] leading-relaxed text-[#33475a]">
                  {d}
                </p>
              </li>
            ))}
          </ul>
        </Section>

        <Section tone="grey" label="Horários e preços">
          <h2 className="text-brand m-0 text-4xl font-bold">
            Horários e preços
          </h2>
          {site.pilatesInfo ? (
            <div className="rounded-[18px] border border-[#e3e7ec] bg-white p-6 text-base leading-relaxed whitespace-pre-line text-[#33475a]">
              {site.pilatesInfo}
            </div>
          ) : (
            <p className="m-0 text-base text-[#4a5b6b]">
              Fale connosco para saber os horários das turmas e os preços
              {phone ? ` (${phone})` : ""}.
            </p>
          )}
        </Section>
      </main>
      <SiteFooter site={site} />
    </div>
  );
}
