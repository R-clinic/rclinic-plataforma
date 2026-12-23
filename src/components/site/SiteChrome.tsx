import { SiteBeacon } from "@/components/site/SiteBeacon";
import type { ReactNode } from "react";
import Link from "next/link";
import { siteUrl } from "@/lib/supabase/env";
import { formatPhonePt } from "@/lib/site/format";
import { hostsFrom } from "@/lib/site/hosts";
import type { SiteInfo } from "@/lib/site/data";
import { closureNotice, type SiteClosure } from "@/lib/site/closures";
import { SiteMobileMenu } from "./SiteMobileMenu";

/**
 * Endereço da plataforma (agenda) para os botões "Marcar online". Com domínio próprio
 * (agenda.…) é absoluto; sem ele (local, pré-visualizações) site e agenda estão no
 * mesmo endereço e o link é relativo.
 */
export function appLink(path: string) {
  const app = siteUrl();
  return hostsFrom(app) ? `${app}${path}` : path;
}

const NAV = [
  { href: "/", label: "Início", key: "inicio" },
  { href: "/#especialidades", label: "Especialidades", key: "especialidades" },
  { href: "/pilates", label: "Pilates", key: "pilates" },
  { href: "/#equipa", label: "Equipa", key: "equipa" },
  { href: "/contactos", label: "Contactos", key: "contactos" },
];

export function SiteHeader({
  current,
  closures = [],
}: {
  current: string;
  /** Dias fechados que vêm aí: faixa por cima do menu. */
  closures?: SiteClosure[];
}) {
  const notice = closureNotice(closures);
  return (
    <>
      <SiteBeacon />
      {notice ? (
        <p
          role="note"
          data-testid="closure-notice"
          className="m-0 w-full bg-[#fbf3e2] px-4 py-2.5 text-center text-sm font-semibold text-[#5c4515] shadow-[inset_0_-1px_0_#ecdcb8]"
        >
          {notice}
        </p>
      ) : null}
      <header className="glass-bar w-full">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-x-8 gap-y-3 px-4 py-3 sm:px-6 md:py-4">
          <Link
            href="/"
            aria-label="Rclinic — início"
            className="flex items-center"
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- SVG estático */}
            <img
              src="/brand/logo-horizontal.svg"
              alt="Rclinic"
              width={378}
              height={142}
              className="h-9 w-auto md:h-10"
            />
          </Link>
          {/* Telemóvel: «Marcar online» à vista e o resto no menu ☰. */}
          <div className="ml-auto flex items-center gap-2 md:hidden">
            <a
              href={appLink("/cliente")}
              className="bg-brand inline-flex min-h-11 items-center rounded-[12px] px-4 text-[15px] font-bold whitespace-nowrap text-white shadow-[0_6px_14px_rgba(8,48,80,0.22)]"
            >
              Marcar online
            </a>
            <SiteMobileMenu
              nav={NAV}
              current={current}
              teamHref={appLink("/entrar")}
              bookHref={appLink("/cliente")}
            />
          </div>
          <nav
            aria-label="Principal"
            className="hidden flex-1 flex-wrap gap-x-6 gap-y-1 text-base font-semibold md:flex"
          >
            {NAV.map((n) => (
              <Link
                key={n.key}
                href={n.href}
                aria-current={current === n.key ? "page" : undefined}
                className={`border-b-2 py-2.5 text-[15px] ${current === n.key ? "border-accent text-brand" : "hover:text-brand border-transparent text-[#4a5b6b]"}`}
              >
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="hidden flex-wrap items-center gap-3 md:flex">
            <a
              href={appLink("/entrar")}
              className="text-brand inline-flex min-h-11 items-center rounded-[12px] bg-[#f1f4f8] px-4 text-[15px] font-semibold"
            >
              Área da equipa
            </a>
            <a
              href={appLink("/cliente")}
              className="bg-brand inline-flex min-h-11 items-center rounded-[12px] px-5 text-[15px] font-bold text-white shadow-[0_6px_14px_rgba(8,48,80,0.22)]"
            >
              Marcar online
            </a>
          </div>
        </div>
      </header>
    </>
  );
}

export function SiteFooter({ site }: { site: SiteInfo }) {
  const phone = formatPhonePt(site.phone);
  return (
    <footer className="w-full bg-[#0b1f33] text-[#dfe7ef]">
      <div className="mx-auto flex max-w-[1200px] flex-wrap gap-x-16 gap-y-8 px-4 py-12 sm:px-6">
        <div className="flex flex-[1_1_260px] flex-col gap-2 text-[15px] leading-relaxed">
          <strong className="text-lg text-white">Rclinic</strong>
          {site.address ? (
            <span>
              {site.address}
              {site.postalCode ? `, ${site.postalCode}` : ""} {site.city}
            </span>
          ) : (
            <span>{site.city}</span>
          )}
          {phone || site.email ? (
            <span>{[phone, site.email].filter(Boolean).join(" · ")}</span>
          ) : null}
          {site.openingHours ? (
            <span className="whitespace-pre-line">{site.openingHours}</span>
          ) : null}
        </div>
        <nav
          aria-label="Rodapé"
          className="flex flex-[1_1_200px] flex-col gap-2 text-[15px]"
        >
          <Link href="/#especialidades">Especialidades</Link>
          <Link href="/#o-que-nos-distingue">O que nos distingue</Link>
          <Link href="/pilates">Pilates</Link>
          <Link href="/conselhos">Conselhos e novidades</Link>
          <Link href="/contactos">Contactos</Link>
          <a href={appLink("/cliente")}>Área de cliente</a>
          <a href={appLink("/entrar")}>Área da equipa</a>
        </nav>
        <div className="flex flex-[1_1_260px] flex-col gap-2 text-sm leading-relaxed text-[#b9c6d3]">
          <a href="https://www.livroreclamacoes.pt" className="text-[#dfe7ef]">
            Livro de Reclamações
          </a>
          <Link href="/privacidade" className="text-[#dfe7ef]">
            Política de privacidade
          </Link>
          {site.companyName || site.nif ? (
            <span>
              {[site.companyName, site.nif ? `NIF ${site.nif}` : null]
                .filter(Boolean)
                .join(" · ")}
            </span>
          ) : null}
          {site.ersNumber ? (
            <span>Registo na ERS n.º {site.ersNumber}</span>
          ) : null}
        </div>
      </div>
    </footer>
  );
}

export function Section({
  id,
  tone = "white",
  children,
  label,
}: {
  id?: string;
  tone?: "white" | "grey" | "brand";
  children: ReactNode;
  label?: string;
}) {
  const bg =
    tone === "grey"
      ? "bg-[#f4f3ef]"
      : tone === "brand"
        ? "bg-brand"
        : "bg-white";
  return (
    <section id={id} aria-label={label} className={`w-full ${bg}`}>
      <div className="mx-auto flex max-w-[1200px] flex-col gap-7 px-4 py-16 sm:px-6 sm:py-[72px]">
        {children}
      </div>
    </section>
  );
}
