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
  title: "Contactos — Rclinic, Vagos",
  description: "Morada, telefone, email e horário da Rclinic em Vagos.",
};
export const instant = false;

export default async function ContactsPage() {
  const { site } = await loadSite();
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
      <SiteHeader current="contactos" />
      <main className="flex flex-1 flex-col">
        <Section label="Contactos">
          <div aria-hidden="true" className="bg-accent h-1 w-14 rounded" />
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
              className="bg-brand inline-flex min-h-13 items-center rounded-xl px-6 text-[17px] font-bold text-white"
            >
              Marcar online
            </a>
            {site.mapsUrl ? (
              <a
                href={site.mapsUrl}
                target="_blank"
                rel="noreferrer"
                className="border-brand text-brand inline-flex min-h-13 items-center rounded-xl border-[1.5px] px-6 text-[17px] font-bold"
              >
                Como chegar (mapa)
              </a>
            ) : null}
          </div>
        </Section>
        <Section tone="grey" label="Informação legal">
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
