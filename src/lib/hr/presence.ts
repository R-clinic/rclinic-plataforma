/**
 * Verificações de "está na clínica" no momento de picar.
 * Só se devolve sim/não; as coordenadas nunca se guardam.
 */

/** Distância em metros entre dois pontos (fórmula de haversine). */
export function distanceMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const R = 6_371_000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * Dentro do raio da clínica? Se o aparelho diz que a medição é pouco precisa
 * (accuracy maior do que o raio), não se aceita: mais vale pedir para tentar
 * outra vez do que aceitar uma localização duvidosa.
 */
export function insideClinic(
  here: { lat: number; lng: number; accuracy?: number } | null,
  clinic: { lat: number | null; lng: number | null; radius: number },
): boolean | null {
  if (!here || clinic.lat === null || clinic.lng === null) return null;
  if (!Number.isFinite(here.lat) || !Number.isFinite(here.lng)) return false;
  if (here.accuracy !== undefined && here.accuracy > clinic.radius)
    return false;
  return (
    distanceMeters(here, { lat: clinic.lat, lng: clinic.lng }) <= clinic.radius
  );
}

/** Endereço de quem pede (o primeiro da lista x-forwarded-for, posto pela Vercel). */
export function clientIp(headers: {
  get(name: string): string | null;
}): string | null {
  const fwd = headers.get("x-forwarded-for");
  const first = fwd?.split(",")[0]?.trim();
  const ip = first || headers.get("x-real-ip")?.trim() || null;
  return ip && /^[0-9a-fA-F:.]{3,45}$/.test(ip) ? ip : null;
}

/** Está na rede da clínica? (lista de endereços de internet da clínica) */
export function onClinicNetwork(ip: string | null, allowed: string[]): boolean {
  return ip !== null && allowed.some((a) => a.trim() === ip);
}
