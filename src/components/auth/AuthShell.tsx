import type { ReactNode } from "react";

const COPY = {
  team: {
    kicker: "Fisioterapia · Pilates · Vagos",
    title: (
      <>
        A clínica toda,
        <br />
        num só sítio.
      </>
    ),
    text: "Agenda, fichas clínicas, Pilates e caixa — para a equipa da Rclinic.",
    foot: "Ligação segura · a sessão termina ao fim de 1 hora sem uso",
  },
  client: {
    kicker: "Rclinic Vagos",
    title: <>Tudo o que precisa, no telemóvel.</>,
    text: "Marque e desmarque consultas, veja as suas aulas de Pilates e os exercícios para casa.",
    foot: "Precisa de ajuda? Ligue para a clínica.",
  },
};

/**
 * Moldura dos ecrãs de entrada: ecrã dividido — painel creme da marca (com
 * círculos dourados finos) e o formulário em branco. No telemóvel o painel
 * fica por cima, mais pequeno.
 */
export function AuthShell({
  title,
  subtitle,
  audience = "team",
  children,
}: {
  title: string;
  subtitle?: string;
  /** Equipa (painel à esquerda) ou cliente (painel à direita). */
  audience?: "team" | "client";
  children: ReactNode;
}) {
  const c = COPY[audience];
  const panel = (
    <section
      aria-hidden="true"
      className="relative flex flex-[1_1_480px] flex-col justify-between gap-8 overflow-hidden bg-[#f4f3ef] px-6 py-6 sm:px-14 sm:py-14 lg:min-h-screen"
    >
      <span className="absolute -right-52 -bottom-52 size-[620px] rounded-full shadow-[inset_0_0_0_1px_rgba(200,157,86,0.5)]" />
      <span className="absolute -right-32 -bottom-32 size-[440px] rounded-full shadow-[inset_0_0_0_1px_rgba(200,157,86,0.35)]" />
      <span className="absolute -right-10 -bottom-10 size-[280px] rounded-full shadow-[inset_0_0_0_1px_rgba(200,157,86,0.25)]" />
      {/* eslint-disable-next-line @next/next/no-img-element -- SVG estático */}
      <img
        src="/brand/logo-horizontal.svg"
        alt=""
        width={378}
        height={142}
        className="relative h-9 w-auto self-start sm:h-10"
      />
      <div className="relative hidden max-w-md flex-col gap-5 sm:flex">
        <p className="flex items-center gap-3 text-xs font-bold tracking-[0.18em] text-[#7a5a22] uppercase">
          <span className="h-px w-7 bg-[#c89d56]" />
          {c.kicker}
        </p>
        <p className="text-4xl leading-[1.08] font-bold tracking-tight text-[#083050] lg:text-[44px]">
          {c.title}
        </p>
        <p className="text-muted text-[17px] leading-relaxed">{c.text}</p>
      </div>
      <p className="relative hidden text-xs text-[#5b6b7a] sm:block">
        {c.foot}
      </p>
    </section>
  );
  return (
    <main
      className={`flex flex-1 flex-wrap content-start bg-white lg:content-stretch ${audience === "client" ? "flex-row-reverse" : ""}`}
    >
      {panel}
      <section className="flex flex-[1_1_420px] items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-[400px]">
          {/* O logótipo do painel é decorativo; este dá o nome à página. */}
          <p className="text-[11px] font-bold tracking-[0.14em] text-[#5b6b7a] uppercase">
            {audience === "client" ? "Área de cliente" : "Área da equipa"}
          </p>
          <h1 className="mt-2.5 text-[32px] leading-tight font-bold tracking-tight">
            {title}
          </h1>
          {subtitle ? (
            <p className="text-muted mt-1.5 text-[15px]">{subtitle}</p>
          ) : null}
          <div className="mt-7">{children}</div>
        </div>
      </section>
    </main>
  );
}
