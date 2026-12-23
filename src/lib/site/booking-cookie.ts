import { SPECIALTY_SLUG } from "./format";

/** Especialidade (e profissional) escolhidos no site, guardados enquanto o cliente entra (30 min). */
export const BOOKING_COOKIE = "rc_marcar";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Valor do cookie: «especialidade» ou «especialidade~id-do-profissional». */
export function bookingCookieFor(
  slug: string | null | undefined,
  staff: string | null | undefined,
): string | null {
  if (!bookingCookieValue(slug)) return null;
  return staff && UUID.test(staff) ? `${slug}~${staff}` : slug!;
}

/** Só endereços de especialidade válidos (nunca outra coisa no cookie). */
export function bookingCookieValue(
  v: string | null | undefined,
): string | null {
  return v && v.length <= 40 && SPECIALTY_SLUG.test(v) && v !== "pilates"
    ? v
    : null;
}

/** Lê o cookie: especialidade e, se veio de «Marcar com …», o profissional. */
export function readBookingCookie(
  v: string | null | undefined,
): { slug: string; staff: string | null } | null {
  if (!v) return null;
  const [slug, staff, extra] = v.split("~");
  if (extra !== undefined) return null;
  const ok = bookingCookieValue(slug);
  if (!ok) return null;
  return { slug: ok, staff: staff && UUID.test(staff) ? staff : null };
}
