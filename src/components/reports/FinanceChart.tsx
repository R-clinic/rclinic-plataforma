import { formatEuros } from "@/lib/money";
import { formatShortMonth } from "@/lib/time/lisbon";

type Point = { month: string; revenue: number; ebitda: number; has: boolean };

/** Receita (barra clara) e EBITDA (barra azul; vermelha se negativo) por mês. */
export function FinanceChart({ points }: { points: Point[] }) {
  const max = Math.max(1, ...points.map((p) => Math.max(p.revenue, p.ebitda)));
  const min = Math.min(0, ...points.map((p) => (p.has ? p.ebitda : 0)));
  const span = max - min;
  const zero = (-min / span) * 100;
  const pct = (v: number) => (Math.abs(v) / span) * 100;
  return (
    <figure className="flex flex-col gap-2" data-testid="finance-chart">
      <figcaption className="flex flex-wrap gap-4 text-sm text-[#5b6b7a]">
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-[#d9d2c4]" /> Receita
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-[#083050]" /> EBITDA
        </span>
      </figcaption>
      <div className="flex h-48 items-stretch gap-1 sm:gap-2" role="list">
        {points.map((p) => (
          <div
            key={p.month}
            role="listitem"
            aria-label={`${formatShortMonth(p.month)}: receita ${formatEuros(p.revenue)}${p.has ? `, EBITDA ${formatEuros(p.ebitda)}` : ", sem despesas registadas"}`}
            className="relative flex-1 border-b border-[#d9d2c4]"
            style={{ borderBottomWidth: 0 }}
          >
            <div
              className="absolute inset-x-0 border-t border-[#d9d2c4]"
              style={{ bottom: `${zero}%` }}
            />
            <div
              className="absolute left-[8%] w-[40%] rounded-t-[3px] bg-[#d9d2c4]"
              style={{ bottom: `${zero}%`, height: `${pct(p.revenue)}%` }}
            />
            {p.has ? (
              <div
                className={`absolute left-[52%] w-[40%] ${p.ebitda >= 0 ? "rounded-t-[3px] bg-[#083050]" : "rounded-b-[3px] bg-[#b4443f]"}`}
                style={
                  p.ebitda >= 0
                    ? { bottom: `${zero}%`, height: `${pct(p.ebitda)}%` }
                    : { top: `${100 - zero}%`, height: `${pct(p.ebitda)}%` }
                }
              />
            ) : null}
          </div>
        ))}
      </div>
      <div className="flex gap-1 text-center text-xs text-[#5b6b7a] sm:gap-2">
        {points.map((p) => (
          <span key={p.month} className="flex-1 truncate">
            {formatShortMonth(p.month).split(" ")[0].replace(".", "")}
          </span>
        ))}
      </div>
    </figure>
  );
}
