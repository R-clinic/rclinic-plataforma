import { formatPhonePt } from "@/lib/site/format";

export type ClinicInfo = {
  company_name: string | null;
  nif: string | null;
  address: string | null;
  postal_code: string | null;
  city: string | null;
  phone_e164: string | null;
  email: string | null;
  ers_number: string | null;
};

/** Cabeçalho dos documentos impressos (dados em Definições → Site). */
export function Letterhead({ info }: { info: ClinicInfo | null }) {
  const place = [
    info?.address,
    [info?.postal_code, info?.city].filter(Boolean).join(" "),
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <header className="flex items-start justify-between gap-6 border-b-2 border-[#083050] pb-4">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/logo-horizontal.svg"
        alt="Rclinic"
        className="h-12 w-auto"
      />
      <div className="text-right text-xs leading-5 text-[#33475a]">
        {info?.company_name ? (
          <p className="font-semibold">{info.company_name}</p>
        ) : null}
        {place ? <p>{place}</p> : null}
        <p>
          {[formatPhonePt(info?.phone_e164), info?.email]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <p>
          {[
            info?.nif ? `NIF ${info.nif}` : null,
            info?.ers_number ? `ERS n.º ${info.ers_number}` : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
    </header>
  );
}
