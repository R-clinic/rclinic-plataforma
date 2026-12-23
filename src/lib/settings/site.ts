import { isValidNif, normalizeNif } from "@/lib/nif";
import { normalizePhone } from "@/lib/phone";
import { normalizePostalCode } from "@/lib/clients/form";
import { isDateKey } from "@/lib/time/lisbon";

export type SiteInfoInput = {
  address: string;
  postalCode: string;
  city: string;
  phone: string;
  email: string;
  openingHours: string;
  mapsUrl: string;
  companyName: string;
  nif: string;
  ersNumber: string;
  pilatesInfo: string;
};

export type SiteInfoRow = {
  address: string | null;
  postal_code: string | null;
  city: string;
  phone_e164: string | null;
  email: string | null;
  opening_hours: string | null;
  maps_url: string | null;
  company_name: string | null;
  nif: string | null;
  ers_number: string | null;
  pilates_info: string | null;
};

const opt = (s: string, max: number) => {
  const t = s.trim();
  return t ? t.slice(0, max) : null;
};

export function parseSiteInfo(
  v: SiteInfoInput,
): { ok: true; row: SiteInfoRow } | { ok: false; message: string } {
  let phone: string | null = null;
  if (v.phone.trim()) {
    phone = normalizePhone(v.phone);
    if (!phone) return { ok: false, message: "Telefone inválido." };
  }
  const email = v.email.trim().toLowerCase() || null;
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
    return { ok: false, message: "Email inválido." };
  let postal: string | null = null;
  if (v.postalCode.trim()) {
    postal = normalizePostalCode(v.postalCode);
    if (!postal)
      return { ok: false, message: "Código postal no formato 0000-000." };
  }
  let nif: string | null = null;
  if (v.nif.trim()) {
    nif = normalizeNif(v.nif);
    if (!isValidNif(nif)) return { ok: false, message: "NIF inválido." };
  }
  const maps = v.mapsUrl.trim() || null;
  if (maps && (!/^https:\/\//.test(maps) || maps.length > 500))
    return {
      ok: false,
      message: "A ligação do mapa tem de começar por https://",
    };
  const city = v.city.trim() || "Vagos";
  if (city.length > 80)
    return { ok: false, message: "Localidade demasiado longa." };
  return {
    ok: true,
    row: {
      address: opt(v.address, 200),
      postal_code: postal,
      city,
      phone_e164: phone,
      email,
      opening_hours: opt(v.openingHours, 300),
      maps_url: maps,
      company_name: opt(v.companyName, 160),
      nif,
      ers_number: opt(v.ersNumber, 40),
      pilates_info: opt(v.pilatesInfo, 2000),
    },
  };
}

export type PromoInput = {
  title: string;
  body: string;
  startsOn: string;
  endsOn: string;
  isActive: boolean;
};

export function parsePromo(v: PromoInput):
  | {
      ok: true;
      row: {
        title: string;
        body: string | null;
        starts_on: string;
        ends_on: string | null;
        is_active: boolean;
      };
    }
  | { ok: false; message: string } {
  const title = v.title.trim().replace(/\s+/g, " ");
  if (title.length < 3 || title.length > 120)
    return { ok: false, message: "Título entre 3 e 120 caracteres." };
  const body = v.body.trim();
  if (body.length > 1000)
    return { ok: false, message: "Texto com no máximo 1000 caracteres." };
  if (!isDateKey(v.startsOn))
    return { ok: false, message: "Escolhe a data de início." };
  if (v.endsOn && !isDateKey(v.endsOn))
    return { ok: false, message: "Data de fim inválida." };
  if (v.endsOn && v.endsOn < v.startsOn)
    return { ok: false, message: "O fim tem de ser depois do início." };
  return {
    ok: true,
    row: {
      title,
      body: body || null,
      starts_on: v.startsOn,
      ends_on: v.endsOn || null,
      is_active: v.isActive,
    },
  };
}

/** Avaliações do Google (Definições → Site): ligar exige o Place ID. */
export function parseGoogleReviews(v: { enabled: boolean; placeId: string }):
  | {
      ok: true;
      row: { google_reviews_enabled: boolean; google_place_id: string | null };
    }
  | { ok: false; message: string } {
  const placeId = v.placeId.trim() || null;
  if (placeId && !/^[A-Za-z0-9_-]{10,200}$/.test(placeId))
    return {
      ok: false,
      message:
        "O Place ID só tem letras, números, «_» e «-» (ex.: ChIJ…). Não é o link do mapa.",
    };
  if (v.enabled && !placeId)
    return { ok: false, message: "Para ligar, falta o Place ID." };
  return {
    ok: true,
    row: { google_reviews_enabled: v.enabled, google_place_id: placeId },
  };
}

/** «O que nos distingue» (página inicial do site). */
export type HighlightInput = { title: string; body: string; isActive: boolean };

export function parseHighlight(v: HighlightInput):
  | {
      ok: true;
      row: { title: string; body: string; is_active: boolean };
    }
  | { ok: false; message: string } {
  const title = v.title.trim().replace(/\s+/g, " ");
  if (title.length < 2 || title.length > 80)
    return { ok: false, message: "Título entre 2 e 80 caracteres." };
  const body = v.body.trim().replace(/[ \t]+/g, " ");
  if (body.length < 2 || body.length > 500)
    return { ok: false, message: "Texto entre 2 e 500 caracteres." };
  return { ok: true, row: { title, body, is_active: v.isActive } };
}

export type FaqInput = {
  question: string;
  answer: string;
  /** Especialidade (página dela) ou "" = página inicial. */
  disciplineId: string;
  isActive: boolean;
};

/** Pergunta frequente do site (Definições → Site). */
export function parseFaq(v: FaqInput):
  | {
      ok: true;
      row: {
        question: string;
        answer: string;
        discipline_id: string | null;
        is_active: boolean;
      };
    }
  | { ok: false; message: string } {
  const question = v.question.trim().replace(/\s+/g, " ");
  if (question.length < 5 || question.length > 200)
    return { ok: false, message: "Pergunta entre 5 e 200 caracteres." };
  const answer = v.answer.trim().replace(/[ \t]+/g, " ");
  if (answer.length < 2 || answer.length > 1500)
    return { ok: false, message: "Resposta entre 2 e 1500 caracteres." };
  const d = v.disciplineId.trim();
  if (d && !/^[a-z0-9_]{1,40}$/.test(d))
    return { ok: false, message: "Escolhe onde aparece." };
  return {
    ok: true,
    row: { question, answer, discipline_id: d || null, is_active: v.isActive },
  };
}

/** Nova ordem depois de subir/descer um ponto (lista de ids pela ordem a gravar). */
export function moveInList(ids: string[], id: string, dir: -1 | 1): string[] {
  const i = ids.indexOf(id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= ids.length) return ids;
  const out = [...ids];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}
