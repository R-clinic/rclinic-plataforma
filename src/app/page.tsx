export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-4 py-16">
      <div className="bg-surface w-full max-w-md rounded-2xl p-8 text-center shadow-sm">
        <div
          aria-hidden="true"
          className="bg-brand text-brand-contrast mx-auto mb-6 flex size-16 items-center justify-center rounded-2xl text-3xl font-bold"
        >
          R
        </div>
        <h1 className="text-2xl font-semibold">Rclinic</h1>
        <p className="text-muted mt-2">
          Fisioterapia, terapias e Pilates em Vagos.
        </p>
        <p className="text-muted mt-6 text-sm">
          A nova plataforma de marcações está a ser preparada.
        </p>
      </div>
    </main>
  );
}
