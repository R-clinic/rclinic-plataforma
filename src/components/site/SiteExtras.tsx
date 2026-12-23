import type { SiteData } from "@/lib/site/data";
import {
  classEnd,
  classesByDay,
  classTime,
  spotsText,
} from "@/lib/site/pilates-classes";
import { faqJsonLd, jsonLdText } from "@/lib/site/seo";
import { formatDateKey } from "@/lib/time/format";
import { Section } from "./SiteChrome";

type Tone = "white" | "grey";

/** «Perguntas frequentes»: abrem ao carregar (e vão para o Google como FAQPage). */
export function FaqSection({
  faqs,
  tone,
  title = "Perguntas frequentes",
}: {
  faqs: SiteData["faqs"];
  tone: Tone;
  title?: string;
}) {
  const ld = faqJsonLd(faqs);
  if (!ld) return null;
  return (
    <Section id="perguntas" tone={tone} label={title}>
      <script
        type="application/ld+json"
        // O texto é JSON com «<» escapado (jsonLdText): não pode fechar a etiqueta.
        dangerouslySetInnerHTML={{ __html: jsonLdText(ld) }}
      />
      <h2 className="text-brand m-0 text-3xl font-bold sm:text-4xl">{title}</h2>
      <ul
        className="m-0 flex list-none flex-col gap-3 p-0"
        data-testid="faq-list"
      >
        {faqs.map((f) => (
          <li key={f.id}>
            <details className="group shadow-card rounded-[18px] bg-white px-5 py-4 open:pb-5">
              <summary className="text-brand flex cursor-pointer list-none items-center justify-between gap-4 text-[17px] font-bold [&::-webkit-details-marker]:hidden">
                {f.question}
                <span
                  aria-hidden="true"
                  className="text-xl text-[#7a5a22] transition-transform group-open:rotate-45"
                >
                  +
                </span>
              </summary>
              <p className="m-0 mt-3 text-[15px] leading-relaxed whitespace-pre-line text-[#33475a]">
                {f.answer}
              </p>
            </details>
          </li>
        ))}
      </ul>
    </Section>
  );
}

const KIND_LABEL: Record<string, string> = {
  insurer: "Seguro",
  subsystem: "Subsistema",
  other: "Outro",
};

/** Seguros e subsistemas: só reembolso (a clínica não tem convenção). */
export function InsurersSection({
  insurers,
  tone,
}: {
  insurers: SiteData["insurers"];
  tone: Tone;
}) {
  if (!insurers.length) return null;
  return (
    <Section id="seguros" tone={tone} label="Seguros e subsistemas">
      <div className="flex flex-col gap-2.5">
        <h2 className="text-brand m-0 text-3xl font-bold sm:text-4xl">
          Seguros e subsistemas
        </h2>
        <p className="m-0 max-w-[720px] text-lg text-[#4a5b6b]">
          Não temos acordos diretos: paga a consulta na clínica e pede o
          reembolso ao seu seguro ou subsistema com a fatura-recibo. Se
          precisar, passamos uma declaração com as sessões feitas. Seguros e
          subsistemas com que os nossos clientes costumam pedir o reembolso:
        </p>
      </div>
      <ul
        className="m-0 flex list-none flex-wrap gap-2.5 p-0"
        data-testid="site-insurers"
      >
        {insurers.map((i) => (
          <li
            key={i.name}
            className="shadow-card flex items-baseline gap-2 rounded-full bg-white px-4 py-2"
          >
            <span className="text-brand font-bold">{i.name}</span>
            <span className="text-xs text-[#5b6b7a]">
              {KIND_LABEL[i.kind] ?? ""}
            </span>
          </li>
        ))}
      </ul>
      <p className="m-0 text-sm text-[#5b6b7a]">
        As condições do reembolso dependem do seu seguro ou subsistema.
      </p>
    </Section>
  );
}

/** Horário das turmas de Pilates com os lugares livres para lugar fixo. */
export function PilatesSchedule({
  classes,
}: {
  classes: SiteData["pilatesClasses"];
}) {
  const days = classesByDay(classes);
  if (!days.length) return null;
  return (
    <div className="flex flex-col gap-4" data-testid="pilates-schedule">
      <div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-4">
        {days.map((d) => (
          <section
            key={d.weekday}
            aria-label={d.day}
            className="shadow-card flex flex-col gap-3 rounded-[22px] bg-white p-5"
          >
            <h3 className="text-brand m-0 text-lg font-bold">{d.day}</h3>
            <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
              {d.classes.map((c) => (
                <li
                  key={c.id}
                  data-testid="pilates-class"
                  className="flex items-start justify-between gap-3 border-t border-[#f1eee8] pt-2.5 first:border-0 first:pt-0"
                >
                  <span className="flex min-w-0 flex-col">
                    <span className="text-brand font-bold">
                      {classTime(c.startTime)}–
                      {classEnd(c.startTime, c.durationMin)}
                    </span>
                    <span className="text-sm text-[#4a5b6b]">
                      {c.name}
                      {c.instructor ? ` · ${c.instructor}` : ""}
                    </span>
                    {c.startsOn ? (
                      <span className="text-xs text-[#5b6b7a]">
                        Começa a {formatDateKey(c.startsOn)}
                      </span>
                    ) : null}
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${
                      c.freeSpots > 0
                        ? "bg-[#e8f4ee] text-[#1f5139]"
                        : "bg-[#f3f0ea] text-[#4a5b6b]"
                    }`}
                  >
                    {spotsText(c.freeSpots)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <p className="m-0 text-sm text-[#5b6b7a]">
        Lugares livres para lugar fixo (todas as semanas), atualizados de hora a
        hora. Para aulas soltas, veja as vagas na área de cliente.
      </p>
    </div>
  );
}
