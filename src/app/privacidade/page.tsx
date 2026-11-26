import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Os teus dados" };

/**
 * Informação sobre o tratamento de dados (art. 13.º RGPD).
 * VERSÃO PROVISÓRIA: o texto final tem de ser validado por jurista
 * (docs/DUVIDAS-LEGAIS.md, n.º 10) antes de abrir o portal a clientes.
 */
export default function PrivacyPage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 px-4 py-10 leading-relaxed">
      <p className="rounded-xl bg-[#fbf6ec] p-3 text-sm">
        Versão provisória, em revisão. O texto final será publicado antes de as
        marcações online abrirem.
      </p>
      <h1 className="text-2xl font-semibold">Os teus dados na Rclinic</h1>
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Que dados guardamos</h2>
        <p>
          Nome, email, telemóvel, data de nascimento e as tuas marcações (dia,
          hora, serviço e profissional). No portal não pedimos nem guardamos
          informação clínica.
        </p>
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Para quê</h2>
        <p>
          Para marcares, mudares e cancelares sessões, e para a clínica te
          contactar sobre as tuas marcações.
        </p>
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Onde ficam</h2>
        <p>
          Em servidores na União Europeia (Irlanda). O acesso é limitado à
          equipa da clínica e fica registado.
        </p>
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Os teus direitos</h2>
        <p>
          Podes pedir para ver, corrigir ou levar os teus dados, e opor-te a
          comunicações de marketing. Fala connosco na receção.
        </p>
      </section>
      <Link href="/cliente" className="font-semibold underline">
        Voltar
      </Link>
    </main>
  );
}
