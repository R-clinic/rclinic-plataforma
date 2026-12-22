"use server";

import { refresh, updateTag } from "next/cache";
import { SITE_CACHE_TAG } from "@/lib/site/data";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/agenda/booking";
import {
  parseGoogleReviews,
  parsePromo,
  parseSiteInfo,
  type PromoInput,
  type SiteInfoInput,
} from "@/lib/settings/site";

type Result = { ok: boolean; message: string };
const NO_PERMISSION = "Não tens permissão para alterar o site.";
const str = (v: unknown) => (typeof v === "string" ? v : "");

export async function saveSiteInfo(input: SiteInfoInput): Promise<Result> {
  const parsed = parseSiteInfo({
    address: str(input?.address),
    postalCode: str(input?.postalCode),
    city: str(input?.city),
    phone: str(input?.phone),
    email: str(input?.email),
    openingHours: str(input?.openingHours),
    mapsUrl: str(input?.mapsUrl),
    companyName: str(input?.companyName),
    nif: str(input?.nif),
    ersNumber: str(input?.ersNumber),
    pilatesInfo: str(input?.pilatesInfo),
  });
  if (!parsed.ok) return parsed;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("site_settings")
    .update(parsed.row)
    .eq("id", true)
    .select("id");
  if (error) return { ok: false, message: "Não foi possível guardar." };
  if (!data?.length) return { ok: false, message: NO_PERMISSION };
  updateTag(SITE_CACHE_TAG);
  refresh();
  return { ok: true, message: "Guardado. O site já mostra os dados novos." };
}

export async function saveGoogleReviews(input: {
  enabled: boolean;
  placeId: string;
}): Promise<Result> {
  const parsed = parseGoogleReviews({
    enabled: input?.enabled === true,
    placeId: str(input?.placeId),
  });
  if (!parsed.ok) return parsed;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("site_settings")
    .update(parsed.row)
    .eq("id", true)
    .select("id");
  if (error) return { ok: false, message: "Não foi possível guardar." };
  if (!data?.length) return { ok: false, message: NO_PERMISSION };
  updateTag(SITE_CACHE_TAG);
  refresh();
  return {
    ok: true,
    message: parsed.row.google_reviews_enabled
      ? "Guardado. O site já mostra as avaliações."
      : "Guardado. As avaliações não aparecem no site.",
  };
}

export async function savePromo(input: {
  id?: string;
  values: PromoInput;
}): Promise<Result> {
  if (input?.id !== undefined && !isUuid(input.id))
    return { ok: false, message: "Pedido inválido." };
  const v = input?.values;
  const parsed = parsePromo({
    title: str(v?.title),
    body: str(v?.body),
    startsOn: str(v?.startsOn),
    endsOn: str(v?.endsOn),
    isActive: v?.isActive !== false,
  });
  if (!parsed.ok) return parsed;
  const supabase = await createClient();
  const q = input.id
    ? supabase.from("site_promotions").update(parsed.row).eq("id", input.id)
    : supabase.from("site_promotions").insert(parsed.row);
  const { data, error } = await q.select("id");
  if (error)
    return {
      ok: false,
      message:
        error.code === "42501" ? NO_PERMISSION : "Não foi possível guardar.",
    };
  if (!data?.length) return { ok: false, message: NO_PERMISSION };
  updateTag(SITE_CACHE_TAG);
  refresh();
  return {
    ok: true,
    message: input.id ? "Promoção atualizada." : "Promoção criada.",
  };
}

export async function saveStaffSite(input: {
  staffId: string;
  show: boolean;
  title: string;
}): Promise<Result> {
  if (!isUuid(input?.staffId))
    return { ok: false, message: "Pedido inválido." };
  const title = str(input.title).trim().replace(/\s+/g, " ");
  if (title.length > 80)
    return { ok: false, message: "Função com no máximo 80 caracteres." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_staff_site", {
    p_staff: input.staffId,
    p_show: input.show === true,
    p_title: title,
  });
  if (error)
    return {
      ok: false,
      message:
        error.code === "42501" ? NO_PERMISSION : "Não foi possível guardar.",
    };
  updateTag(SITE_CACHE_TAG);
  refresh();
  return { ok: true, message: "Guardado." };
}
