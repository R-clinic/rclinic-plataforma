export type HrSettingsInput = {
  requireLocation: boolean;
  lat: string;
  lng: string;
  radius: string;
  requireNetwork: boolean;
  ips: string;
  annualLeaveDays: string;
};

export type HrSettingsRow = {
  require_location: boolean;
  clinic_lat: number | null;
  clinic_lng: number | null;
  radius_m: number;
  require_network: boolean;
  allowed_ips: string[];
  annual_leave_days: number;
};

const IP = /^(?:\d{1,3}(?:\.\d{1,3}){3}|[0-9a-fA-F:]{2,45})$/;

export function parseHrSettings(
  v: HrSettingsInput,
): { ok: true; row: HrSettingsRow } | { ok: false; message: string } {
  const num = (s: string) =>
    s.trim() === "" ? null : Number(s.replace(",", "."));
  const lat = num(v.lat);
  const lng = num(v.lng);
  if (
    (lat === null) !== (lng === null) ||
    (lat !== null && (!Number.isFinite(lat) || Math.abs(lat) > 90)) ||
    (lng !== null && (!Number.isFinite(lng) || Math.abs(lng) > 180))
  )
    return { ok: false, message: "Localização da clínica inválida." };
  if (v.requireLocation && lat === null)
    return {
      ok: false,
      message:
        "Para exigir localização, grava primeiro a localização da clínica.",
    };
  const radius = Number(v.radius);
  if (!Number.isInteger(radius) || radius < 20 || radius > 2000)
    return { ok: false, message: "Raio entre 20 e 2000 metros." };
  const ips = [
    ...new Set(
      v.ips
        .split(/[\s,;]+/)
        .map((x) => x.trim())
        .filter(Boolean),
    ),
  ];
  if (ips.some((x) => !IP.test(x)))
    return { ok: false, message: "Há um endereço de rede inválido." };
  if (v.requireNetwork && ips.length === 0)
    return {
      ok: false,
      message:
        "Para exigir a rede da clínica, junta primeiro o endereço da rede.",
    };
  const days = Number(v.annualLeaveDays);
  if (!Number.isInteger(days) || days < 0 || days > 60)
    return { ok: false, message: "Dias de férias entre 0 e 60." };
  return {
    ok: true,
    row: {
      require_location: v.requireLocation,
      clinic_lat: lat,
      clinic_lng: lng,
      radius_m: radius,
      require_network: v.requireNetwork,
      allowed_ips: ips,
      annual_leave_days: days,
    },
  };
}
