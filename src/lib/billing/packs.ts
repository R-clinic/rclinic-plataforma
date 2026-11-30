import { parseEurosToCents } from "@/lib/money";
import { isUuid } from "@/lib/agenda/booking";

/** Tipo de pack (Definições → Preçário → Packs). */
export type PackType = {
  id: string;
  name: string;
  sessions: number;
  priceCents: number;
  validityDays: number | null;
  isActive: boolean;
  serviceIds: string[];
};

export type PackTypeInput = {
  name: string;
  sessions: string;
  price: string;
  /** Dias de validade; vazio = sem prazo. */
  validityDays: string;
  serviceIds: string[];
};

export function parsePackType(
  v: PackTypeInput,
  services: string[],
):
  | {
      ok: true;
      row: {
        name: string;
        sessions: number;
        priceCents: number;
        validityDays: number | null;
        serviceIds: string[];
      };
    }
  | { ok: false; message: string } {
  const name = v.name.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 100)
    return { ok: false, message: "Nome entre 2 e 100 caracteres." };
  const sessions = Number(v.sessions.trim());
  if (!Number.isInteger(sessions) || sessions < 1 || sessions > 200)
    return { ok: false, message: "Número de sessões de 1 a 200." };
  const price = parseEurosToCents(v.price);
  if (price === null || price < 0 || price > 10_000_00)
    return { ok: false, message: "Preço em euros (ex.: 350,00)." };
  let validity: number | null = null;
  if (v.validityDays.trim()) {
    validity = Number(v.validityDays.trim());
    if (!Number.isInteger(validity) || validity < 1 || validity > 1825)
      return {
        ok: false,
        message: "Prazo em dias, de 1 a 1825 (ou vazio = sem prazo).",
      };
  }
  const ids = [...new Set(v.serviceIds)].filter(
    (id) => isUuid(id) && services.includes(id),
  );
  if (!ids.length)
    return { ok: false, message: "Escolhe pelo menos um serviço." };
  return {
    ok: true,
    row: {
      name,
      sessions,
      priceCents: price,
      validityDays: validity,
      serviceIds: ids,
    },
  };
}

/** "6 meses", "90 dias", "sem prazo". */
export function validityLabel(days: number | null) {
  if (days === null) return "sem prazo";
  if (days % 365 === 0) return days === 365 ? "1 ano" : `${days / 365} anos`;
  if (days % 30 === 0) return days === 30 ? "1 mês" : `${days / 30} meses`;
  return days === 1 ? "1 dia" : `${days} dias`;
}
