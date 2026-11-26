/* eslint-disable @next/next/no-img-element -- logótipo SVG estático, não precisa de otimização */
export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-4 py-16">
      <div className="bg-surface w-full max-w-md rounded-2xl p-8 text-center shadow-sm">
        <h1>
          <img
            src="/brand/logo-vertical.svg"
            alt="Rclinic"
            width={254}
            height={307}
            className="mx-auto h-auto w-48"
          />
        </h1>
        <div
          aria-hidden="true"
          className="bg-accent mx-auto mt-8 h-1 w-12 rounded-full"
        />
        <p className="text-muted mt-6">
          A nova plataforma de marcações está a ser preparada.
        </p>
        <a
          href="/cliente"
          className="bg-brand text-brand-contrast mt-6 flex h-12 items-center justify-center rounded-xl font-semibold"
        >
          Área de cliente
        </a>
        <a
          href="/entrar"
          className="text-brand mt-4 inline-block text-sm font-semibold"
        >
          Área da equipa
        </a>
      </div>
    </main>
  );
}
