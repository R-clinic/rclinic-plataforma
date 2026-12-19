import Link from "next/link";
import { formatEuros } from "@/lib/money";
import { payHref, type Payable } from "@/lib/payments/rules";

/**
 * «Por pagar» curto (ex.: aulas avulsas/experimentais no Pilates do cliente), com
 * «Pagar agora» que abre «Pagamentos» já com a linha escolhida.
 */
export function PayNowList({
  title,
  lines,
}: {
  title: string;
  lines: Payable[];
}) {
  if (!lines.length) return null;
  return (
    <section
      aria-label={title}
      data-testid="pay-now"
      className="shadow-card flex flex-col gap-2 rounded-[22px] bg-white p-4 sm:p-5"
    >
      <h2 className="font-semibold">{title}</h2>
      <ul className="flex flex-col">
        {lines.map((l) => (
          <li
            key={l.key}
            className="flex flex-wrap items-center justify-between gap-2 border-t border-[#f1eee8] py-2 first:border-0"
          >
            <span className="flex flex-col">
              <span>{l.label}</span>
              <span className="text-sm text-[#5b6b7a]">
                {formatEuros(l.amountCents)}
              </span>
            </span>
            <Link
              href={payHref([l.key])}
              className="flex h-10 items-center rounded-xl bg-[#083050] px-3 text-sm font-semibold text-white"
            >
              Pagar agora
            </Link>
          </li>
        ))}
      </ul>
      <p className="text-sm text-[#5b6b7a]">Também pode pagar na receção.</p>
    </section>
  );
}
