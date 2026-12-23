"use server";

import { createPublicClient } from "@/lib/supabase/public";
import { callbackError, parseCallbackForm } from "@/lib/site/callback";
import { SPECIALTY_SLUG } from "@/lib/site/format";

/** «Ligamos-lhe»: o visitante deixa o nome e o telemóvel; aparece à receção no ecrã «Hoje». */
export async function requestCallbackAction(input: {
  name: string;
  phone: string;
  preferred: string;
  consent: boolean;
  slug: string | null;
  /** Campo escondido: só robôs o preenchem. */
  website?: string;
}): Promise<{ ok: boolean; message: string }> {
  const done = {
    ok: true,
    message: "Obrigado! Vamos ligar-lhe assim que possível.",
  };
  if (input?.website) return done;
  const parsed = parseCallbackForm(input ?? {});
  if (!parsed.ok) return parsed;
  const slug =
    typeof input.slug === "string" && SPECIALTY_SLUG.test(input.slug)
      ? input.slug
      : null;
  const { error } = await createPublicClient().rpc("site_callback_request", {
    p_name: parsed.value.name,
    p_phone: parsed.value.phone,
    p_preferred: parsed.value.preferred,
    p_slug: slug ?? "",
    p_consent: true,
  });
  if (error) return { ok: false, message: callbackError(error.hint) };
  return done;
}
