import { SPECIALTY_SLUG } from "./format";

/** Especialidade escolhida no site, guardada enquanto o cliente entra (30 min). */
export const BOOKING_COOKIE = "rc_marcar";

/** Só endereços de especialidade válidos (nunca outra coisa no cookie). */
export function bookingCookieValue(
  v: string | null | undefined,
): string | null {
  return v && v.length <= 40 && SPECIALTY_SLUG.test(v) && v !== "pilates"
    ? v
    : null;
}
