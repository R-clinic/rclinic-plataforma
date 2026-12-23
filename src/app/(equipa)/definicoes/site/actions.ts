"use server";

import { refresh, updateTag } from "next/cache";
import { SITE_CACHE_TAG } from "@/lib/site/data";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/agenda/booking";
import {
  moveInList,
  parseGoogleReviews,
  parseHighlight,
  type HighlightInput,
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

/** «O que nos distingue»: criar ou mudar um ponto (desligar em vez de apagar). */
export async function saveHighlight(input: {
  id?: string;
  values: HighlightInput;
}): Promise<Result> {
  if (input?.id !== undefined && !isUuid(input.id))
    return { ok: false, message: "Pedido inválido." };
  const parsed = parseHighlight({
    title: str(input?.values?.title),
    body: str(input?.values?.body),
    isActive: input?.values?.isActive !== false,
  });
  if (!parsed.ok) return parsed;
  const supabase = await createClient();
  let q;
  if (input.id) {
    q = supabase.from("site_highlights").update(parsed.row).eq("id", input.id);
  } else {
    const { data: last } = await supabase
      .from("site_highlights")
      .select("sort")
      .order("sort", { ascending: false })
      .limit(1);
    q = supabase
      .from("site_highlights")
      .insert({ ...parsed.row, sort: (last?.[0]?.sort ?? 0) + 1 });
  }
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
    message: input.id ? "Guardado." : "Ponto acrescentado ao site.",
  };
}

/** Sobe ou desce um ponto de «O que nos distingue». */
export async function moveHighlight(input: {
  id: string;
  dir: -1 | 1;
}): Promise<Result> {
  if (!isUuid(input?.id) || (input.dir !== -1 && input.dir !== 1))
    return { ok: false, message: "Pedido inválido." };
  const supabase = await createClient();
  const { data: rows, error } = await supabase
    .from("site_highlights")
    .select("id")
    .order("sort")
    .order("created_at");
  if (error || !rows) return { ok: false, message: "Não foi possível mudar." };
  const order = moveInList(
    rows.map((r) => r.id),
    input.id,
    input.dir,
  );
  for (const [i, id] of order.entries()) {
    const { data, error: e } = await supabase
      .from("site_highlights")
      .update({ sort: i + 1 })
      .eq("id", id)
      .select("id");
    if (e || !data?.length) return { ok: false, message: NO_PERMISSION };
  }
  updateTag(SITE_CACHE_TAG);
  refresh();
  return { ok: true, message: "Ordem mudada." };
}
