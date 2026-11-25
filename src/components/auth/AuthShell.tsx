import type { ReactNode } from "react";

/** Moldura dos ecrãs de entrada: logótipo + cartão centrado. */
export function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-4 py-12">
      <div className="bg-surface w-full max-w-md rounded-2xl p-6 shadow-sm sm:p-8">
        {/* eslint-disable-next-line @next/next/no-img-element -- SVG estático */}
        <img
          src="/brand/logo-horizontal.svg"
          alt="Rclinic"
          width={378}
          height={142}
          className="mb-6 h-10 w-auto"
        />
        <h1 className="text-2xl font-semibold">{title}</h1>
        {subtitle ? <p className="text-muted mt-1">{subtitle}</p> : null}
        <div className="mt-6">{children}</div>
      </div>
    </main>
  );
}
