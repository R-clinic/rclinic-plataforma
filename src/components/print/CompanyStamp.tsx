import type { ClinicInfo } from "./Letterhead";

/**
 * Carimbo da empresa no fim dos documentos impressos (pedido do Rodrigo):
 * símbolo da Rclinic, nome da empresa, NIF e morada (Definições → Site).
 * Só mostra o que estiver preenchido.
 */
export function CompanyStamp({ info }: { info: ClinicInfo | null }) {
  const name = info?.company_name || "Rclinic";
  const place = [
    info?.address,
    [info?.postal_code, info?.city].filter(Boolean).join(" "),
  ]
    .filter(Boolean)
    .join(", ");
  const ids = [
    info?.nif ? `NIF ${info.nif}` : null,
    info?.ers_number ? `ERS n.º ${info.ers_number}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <div
      data-testid="company-stamp"
      className="flex w-64 shrink-0 items-center gap-3 rounded-lg border-[3px] border-double border-[#083050] px-3 py-2 text-[#083050] print:break-inside-avoid"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/symbol.svg" alt="" className="h-10 w-auto" />
      <div className="min-w-0 text-[11px] leading-4">
        <p className="text-[12px] font-bold tracking-wide uppercase">{name}</p>
        {place ? <p>{place}</p> : null}
        {ids ? <p>{ids}</p> : null}
      </div>
    </div>
  );
}
