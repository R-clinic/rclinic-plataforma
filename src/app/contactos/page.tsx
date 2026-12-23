import { CallbackCard } from "@/components/site/CallbackForm";
import type { Metadata } from "next";
import {
  appLink,
  Section,
  SiteFooter,
  SiteHeader,
} from "@/components/site/SiteChrome";
import { loadSite } from "@/lib/site/data";
import { formatPhonePt } from "@/lib/site/format";
import { pageMetadata } from "@/lib/site/seo";
import { ClinicJsonLd } from "@/components/site/ClinicJsonLd";

export const metadata: Metadata = pageMetadata({
  title: "Contactos — Rclinic, Vagos",
  description: "Morada, telefone, email e horário da Rclinic em Vagos.",
  path: "/contactos",
});

export default async function ContactsPage() {
  const data = await loadSite();
  const { site } = data;
  const phone = formatPhonePt(site.phone);
  const rows: { label: string; value: React.ReactNode }[] = [];
  if (site.address)
    rows.push({
      label: "Morada",
      value: (
        <>
          {site.address}
          <br />
          {[site.postalCode, site.city].filter(Boolean).join(" ")}
        </>
      ),
    });
  if (phone)
    rows.push({
      label: "Telefone",
      value: <a href={`tel:${site.phone}`}>{phone}</a>,
    });
  if (site.email)
    rows.push({
      label: "Email",
      value: <a href={`mailto:${site.email}`}>{site.email}</a>,
    });
  if (site.openingHours)
    rows.push({
      label: "Horário",
      value: <span className="whitespace-pre-line">{site.openingHours}</span>,
    });

  return (
    <div className="flex min-h-full flex-1 flex-col bg-white">
      <ClinicJsonLd data={data} />
      <SiteHeader current="contactos" closures={data.closures} />
      <main className="flex flex-1 flex-col">
        <Section label="Contactos">
          <p className="m-0 flex items-center gap-3 text-xs font-bold tracking-[0.18em] text-[#7a5a22] uppercase">
            <span aria-hidden="true" className="h-px w-7 bg-[#c89d56]" />
            Rclinic · Vagos
          </p>
          <h1 className="text-brand m-0 text-4xl font-bold sm:text-5xl">
            Contactos
          </h1>
          {rows.length ? (
            <dl className="m-0 grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-6 text-[17px]">
              {rows.map((r) => (
                <div key={r.label} className="flex flex-col gap-1">
                  <dt className="text-sm text-[#4a5b6b]">{r.label}</dt>
                  <dd className="m-0 font-semibold">{r.value}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="m-0 text-[#4a5b6b]">
              Os contactos estão a ser atualizados.
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <a
              href={appLink("/cliente")}
              className="bg-brand inline-flex min-h-13 items-center rounded-[14px] px-6 text-[17px] font-bold text-white shadow-[0_10px_24px_rgba(8,48,80,0.22),inset_0_1px_0_rgba(255,255,255,0.12)]"
            >
              Marcar online
            </a>
            {site.mapsUrl ? (
              <a
                href={site.mapsUrl}
                target="_blank"
                rel="noreferrer"
                className="text-brand inline-flex min-h-13 items-center rounded-[14px] bg-white px-6 text-[17px] font-bold shadow-[inset_0_0_0_1px_#e6e2d9]"
              >
                Como chegar (mapa)
              </a>
            ) : null}
          </div>
        </Section>
        <Section tone="grey" label="Pedir que lhe liguem">
          <CallbackCard />
        </Section>
        <Section label="Informação legal">
          <div className="flex flex-wrap gap-x-12 gap-y-6 text-[15px] leading-relaxed text-[#33475a]">
            <div className="flex flex-[1_1_320px] flex-col gap-1.5">
              <strong className="text-brand">Informação legal</strong>
              {site.companyName || site.nif ? (
                <span>
                  {[site.companyName, site.nif ? `NIF ${site.nif}` : null]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              ) : null}
              {site.ersNumber ? (
                <span>
                  Registo na Entidade Reguladora da Saúde n.º {site.ersNumber}
                </span>
              ) : null}
              <a href="https://www.livroreclamacoes.pt">
                Livro de Reclamações Eletrónico
              </a>
            </div>
            <div className="flex flex-[1_1_320px] flex-col gap-1.5">
              <strong className="text-brand">Os seus dados</strong>
              <span>
                Este site não usa cookies de publicidade nem de seguimento.
              </span>
              <a href="/privacidade">Política de privacidade</a>
            </div>
          </div>
        </Section>
      </main>
      <SiteFooter site={site} />
    </div>
  );
}
