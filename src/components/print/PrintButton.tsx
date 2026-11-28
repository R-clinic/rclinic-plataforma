"use client";

/** Botão "Imprimir / guardar PDF" (o navegador permite guardar como PDF). */
export function PrintButton({
  label = "Imprimir / guardar PDF",
}: {
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="h-11 rounded-xl bg-[#083050] px-5 font-semibold text-white print:hidden"
    >
      {label}
    </button>
  );
}
