import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Os seus dados" };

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
      <h1 className="text-2xl font-semibold">Os seus dados na Rclinic</h1>
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Que dados guardamos</h2>
        <p>
          Nome, email, telemóvel, data de nascimento e as suas marcações (dia,
          hora, serviço e profissional). No portal não pedimos nem guardamos
          informação clínica.
        </p>
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Para quê</h2>
        <p>
          Para marcar, mudar e cancelar sessões, e para a clínica o poder
          contactar sobre as suas marcações.
        </p>
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">«Prefere que lhe liguemos?»</h2>
        <p>
          Se pedir no site que lhe liguemos, guardamos só o nome, o telemóvel e
          a melhor altura, e usamo-los apenas para lhe ligar. Apagam-se 30 dias
          depois de tratado o pedido (ou ao fim de 60 dias, se não o
          conseguirmos contactar).
        </p>
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Visitas ao site</h2>
        <p>
          Para contar as visitas não usamos cookies. Contamos só quantas vezes
          cada página é vista e quantas vezes se carrega em «Marcar» ou no
          telefone, por dia, com a origem geral (por exemplo, Google) e se é
          telemóvel ou computador. Não guardamos o endereço IP nem nada que o
          identifique.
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
        <h2 className="text-lg font-semibold">Os seus direitos</h2>
        <p>
          Pode pedir para ver, corrigir ou levar os seus dados, e opor-se a
          comunicações de marketing. Fale connosco na receção.
        </p>
      </section>
      <Link href="/cliente" className="font-semibold underline">
        Voltar
      </Link>
    </main>
  );
}
