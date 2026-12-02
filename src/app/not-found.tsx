import Link from "next/link";

/** Página em falta (ou sem acesso): em português, com caminho de volta. */
export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 py-12">
      {/* eslint-disable-next-line @next/next/no-img-element -- SVG estático */}
      <img
        src="/brand/logo-horizontal.svg"
        alt="Rclinic"
        width={378}
        height={142}
        className="h-8 w-auto self-start"
      />
      <h1 className="text-2xl font-semibold">Página não encontrada</h1>
      <p className="text-[#33475a]">
        Esta página não existe ou não tens acesso a ela.
      </p>
      <Link href="/" className="font-semibold underline">
        Voltar ao início
      </Link>
    </main>
  );
}
