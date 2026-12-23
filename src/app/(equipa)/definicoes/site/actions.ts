"use server";

import { refresh, updateTag } from "next/cache";
import { SITE_CACHE_TAG } from "@/lib/site/data";
import { parseArticle, type ArticleInput } from "@/lib/site/articles";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/agenda/booking";
import {
  moveInList,
  parseFaq,
  type FaqInput,
  parseGoogleReviews,
  parseHighlight,
  type HighlightInput,
  parsePromo,
  parseSiteInfo,
  type PromoInput,
  type SiteInfoInput,
} from "@/lib/settings/site";
import {
  checkPhotoBytes,
  parseAlt,
  photoErrorMessage,
} from "@/lib/site/photos";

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
  bio?: string;
}): Promise<Result> {
  if (!isUuid(input?.staffId))
    return { ok: false, message: "Pedido inválido." };
  const title = str(input.title).trim().replace(/\s+/g, " ");
  if (title.length > 80)
    return { ok: false, message: "Função com no máximo 80 caracteres." };
  const bio = str(input.bio).replace(/\r\n/g, "\n").trim();
  if (bio.length > 800)
    return {
      ok: false,
      message: "Apresentação com no máximo 800 caracteres.",
    };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_staff_site", {
    p_staff: input.staffId,
    p_show: input.show === true,
    p_title: title,
    p_bio: bio,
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

// --- Fotografias do espaço e da equipa ------------------------------------------------

const DISCIPLINE_ID = /^[a-z0-9_]{1,40}$/;

/**
 * Acrescenta uma fotografia (já reduzida no navegador). O servidor confirma que é um
 * JPEG e lê o tamanho verdadeiro. Equipa: exige a autorização da pessoa.
 */
export async function addSitePhoto(fd: FormData): Promise<Result> {
  const kind = fd.get("kind");
  const file = fd.get("file");
  if ((kind !== "space" && kind !== "team") || !(file instanceof File))
    return { ok: false, message: "Escolhe a fotografia." };
  const alt = parseAlt(fd.get("alt"));
  if (!alt.ok) return alt;
  const staffId = str(fd.get("staffId"));
  const disciplineId = str(fd.get("disciplineId"));
  if (kind === "team") {
    if (!isUuid(staffId)) return { ok: false, message: "Pedido inválido." };
    if (fd.get("consent") !== "1")
      return {
        ok: false,
        message: "Confirma que a pessoa autorizou a fotografia no site.",
      };
  } else if (disciplineId && !DISCIPLINE_ID.test(disciplineId)) {
    return { ok: false, message: "Pedido inválido." };
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const checked = checkPhotoBytes(bytes);
  if (!checked.ok) return checked;
  const supabase = await createClient();
  let sort = 0;
  if (kind === "space") {
    const { data: last } = await supabase
      .from("site_photos")
      .select("sort")
      .eq("kind", "space")
      .order("sort", { ascending: false })
      .limit(1);
    sort = (last?.[0]?.sort ?? 0) + 1;
  }
  const { error } = await supabase.from("site_photos").insert({
    kind,
    alt: alt.alt,
    sort,
    staff_id: kind === "team" ? staffId : null,
    discipline_id: kind === "space" && disciplineId ? disciplineId : null,
    consent_at: kind === "team" ? new Date().toISOString() : null,
    width: checked.width,
    height: checked.height,
    size_bytes: bytes.length,
    content: `\\x${Buffer.from(bytes).toString("hex")}`,
  });
  if (error) return { ok: false, message: photoErrorMessage(error) };
  updateTag(SITE_CACHE_TAG);
  refresh();
  return {
    ok: true,
    message:
      kind === "team"
        ? "Fotografia guardada: já aparece no site."
        : "Fotografia acrescentada ao site.",
  };
}

/** Muda a descrição, a página onde aparece ou se está à vista (nunca a imagem). */
export async function updateSitePhoto(input: {
  id: string;
  alt?: string;
  disciplineId?: string | null;
  isActive?: boolean;
}): Promise<Result> {
  if (!isUuid(input?.id)) return { ok: false, message: "Pedido inválido." };
  const row: {
    alt?: string;
    discipline_id?: string | null;
    is_active?: boolean;
  } = {};
  if (input.alt !== undefined) {
    const alt = parseAlt(input.alt);
    if (!alt.ok) return alt;
    row.alt = alt.alt;
  }
  if (input.disciplineId !== undefined) {
    const d = input.disciplineId || null;
    if (d !== null && !DISCIPLINE_ID.test(d))
      return { ok: false, message: "Pedido inválido." };
    row.discipline_id = d;
  }
  if (input.isActive !== undefined) row.is_active = input.isActive === true;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("site_photos")
    .update(row)
    .eq("id", input.id)
    .select("id");
  if (error) return { ok: false, message: photoErrorMessage(error) };
  if (!data?.length) return { ok: false, message: NO_PERMISSION };
  updateTag(SITE_CACHE_TAG);
  refresh();
  return {
    ok: true,
    message:
      input.isActive === false
        ? "Fotografia escondida do site."
        : input.isActive === true
          ? "Fotografia de novo no site."
          : "Guardado.",
  };
}

/** Sobe ou desce uma fotografia do espaço. */
export async function moveSitePhoto(input: {
  id: string;
  dir: -1 | 1;
}): Promise<Result> {
  if (!isUuid(input?.id) || (input.dir !== -1 && input.dir !== 1))
    return { ok: false, message: "Pedido inválido." };
  const supabase = await createClient();
  const { data: rows, error } = await supabase
    .from("site_photos")
    .select("id")
    .eq("kind", "space")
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
      .from("site_photos")
      .update({ sort: i + 1 })
      .eq("id", id)
      .select("id");
    if (e || !data?.length) return { ok: false, message: NO_PERMISSION };
  }
  updateTag(SITE_CACHE_TAG);
  refresh();
  return { ok: true, message: "Ordem mudada." };
}

// --- Perguntas frequentes ---------------------------------------------------------------

/** Criar ou mudar uma pergunta frequente (desligar em vez de apagar). */
export async function saveFaq(input: {
  id?: string;
  values: FaqInput;
}): Promise<Result> {
  if (input?.id !== undefined && !isUuid(input.id))
    return { ok: false, message: "Pedido inválido." };
  const parsed = parseFaq({
    question: str(input?.values?.question),
    answer: str(input?.values?.answer),
    disciplineId: str(input?.values?.disciplineId),
    isActive: input?.values?.isActive !== false,
  });
  if (!parsed.ok) return parsed;
  const supabase = await createClient();
  let q;
  if (input.id) {
    q = supabase.from("site_faqs").update(parsed.row).eq("id", input.id);
  } else {
    const { data: last } = await supabase
      .from("site_faqs")
      .select("sort")
      .order("sort", { ascending: false })
      .limit(1);
    q = supabase
      .from("site_faqs")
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
    message: input.id ? "Guardado." : "Pergunta acrescentada ao site.",
  };
}

/** Sobe ou desce uma pergunta frequente. */
export async function moveFaq(input: {
  id: string;
  dir: -1 | 1;
}): Promise<Result> {
  if (!isUuid(input?.id) || (input.dir !== -1 && input.dir !== 1))
    return { ok: false, message: "Pedido inválido." };
  const supabase = await createClient();
  const { data: rows, error } = await supabase
    .from("site_faqs")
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
      .from("site_faqs")
      .update({ sort: i + 1 })
      .eq("id", id)
      .select("id");
    if (e || !data?.length) return { ok: false, message: NO_PERMISSION };
  }
  updateTag(SITE_CACHE_TAG);
  refresh();
  return { ok: true, message: "Ordem mudada." };
}

// --- Conselhos e novidades (artigos) -------------------------------------------------------

/** Criar ou mudar um artigo (desligar em vez de apagar; o endereço não muda). */
export async function saveArticle(input: {
  id?: string;
  values: ArticleInput;
}): Promise<Result & { slug?: string }> {
  if (input?.id !== undefined && !isUuid(input.id))
    return { ok: false, message: "Pedido inválido." };
  const parsed = parseArticle({
    title: str(input?.values?.title),
    summary: str(input?.values?.summary),
    body: str(input?.values?.body),
    disciplineId: str(input?.values?.disciplineId),
    publishedOn: str(input?.values?.publishedOn),
    isActive: input?.values?.isActive !== false,
  });
  if (!parsed.ok) return parsed;
  const supabase = await createClient();
  const q = input.id
    ? supabase.from("site_articles").update(parsed.row).eq("id", input.id)
    : supabase.from("site_articles").insert(parsed.row);
  const { data, error } = await q.select("id, slug");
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
    slug: data[0].slug,
    message: input.id ? "Guardado." : "Artigo guardado.",
  };
}
