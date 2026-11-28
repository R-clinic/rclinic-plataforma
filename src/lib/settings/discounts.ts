import { parseEurosToCents } from "@/lib/money";
import { formatEuros } from "@/lib/money";
import { isDateKey } from "@/lib/time/lisbon";

/** Um desconto como a app o usa (o valor a sério é calculado na BD). */
export type Discount = {
  id: string;
  name: string;
  percent: number | null;
  amountCents: number | null;
  startsOn: string | null;
  endsOn: string | null;
  disciplineId: string | null;
  isActive: boolean;
};

export type DiscountInput = {
  name: string;
  kind: "percent" | "amount";
  /** "10" (%) ou "5,00" (€). */
  value: string;
  startsOn: string;
  endsOn: string;
  disciplineId: string;
};

export type DiscountRow = {
  name: string;
  percent: number | null;
  amount_cents: number | null;
  starts_on: string | null;
  ends_on: string | null;
  discipline_id: string | null;
};

export function parseDiscount(
  v: DiscountInput,
  disciplines: string[],
): { ok: true; row: DiscountRow } | { ok: false; message: string } {
  const name = v.name.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 60)
    return { ok: false, message: "Nome entre 2 e 60 caracteres." };
  let percent: number | null = null;
  let amount: number | null = null;
  if (v.kind === "percent") {
    const n = Number(v.value.trim().replace(",", ".").replace("%", ""));
    if (!Number.isInteger(n) || n < 1 || n > 100)
      return { ok: false, message: "Percentagem de 1 a 100." };
    percent = n;
  } else {
    amount = parseEurosToCents(v.value);
    if (amount === null || amount < 1 || amount > 100000)
      return { ok: false, message: "Valor em euros (ex.: 5,00)." };
  }
  const startsOn = v.startsOn.trim() || null;
  const endsOn = v.endsOn.trim() || null;
  if ((startsOn && !isDateKey(startsOn)) || (endsOn && !isDateKey(endsOn)))
    return { ok: false, message: "Datas inválidas." };
  if (startsOn && endsOn && endsOn < startsOn)
    return { ok: false, message: "A data de fim é antes da de início." };
  const discipline = v.disciplineId.trim() || null;
  if (discipline && !disciplines.includes(discipline))
    return { ok: false, message: "Especialidade desconhecida." };
  return {
    ok: true,
    row: {
      name,
      percent,
      amount_cents: amount,
      starts_on: startsOn,
      ends_on: endsOn,
      discipline_id: discipline,
    },
  };
}

/** "10 %" ou "5,00 €". */
export function discountValueLabel(
  d: Pick<Discount, "percent" | "amountCents">,
) {
  return d.percent !== null
    ? `${d.percent} %`
    : formatEuros(d.amountCents ?? 0);
}

/** Pode usar-se neste dia e nesta especialidade? */
export function discountUsable(
  d: Discount,
  dateKey: string,
  disciplineId: string | null,
): boolean {
  if (!d.isActive) return false;
  if (d.startsOn && dateKey < d.startsOn) return false;
  if (d.endsOn && dateKey > d.endsOn) return false;
  return !d.disciplineId || d.disciplineId === disciplineId;
}

/** Quanto desconta (igual à BD: percentagem arredondada; valor fixo até ao preço). */
export function discountAmount(
  d: Pick<Discount, "percent" | "amountCents">,
  priceCents: number,
): number {
  if (d.percent !== null) return Math.round((priceCents * d.percent) / 100);
  return Math.min(d.amountCents ?? 0, priceCents);
}
