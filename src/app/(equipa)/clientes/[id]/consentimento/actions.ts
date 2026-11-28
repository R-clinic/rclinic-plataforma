"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/agenda/booking";
import { CONSENT_RELATION_LABEL } from "@/lib/clinical/types";

type Result = { ok: true; id: string } | { ok: false; message: string };

/** Guardar o consentimento assinado (texto e versão ficam como estavam no momento). */
export async function signConsent(input: {
  clientId: string;
  templateId: string;
  signerName: string;
  relation: string;
  signature: string;
}): Promise<Result> {
  const name = String(input?.signerName ?? "").trim();
  const sig = String(input?.signature ?? "");
  if (!isUuid(input?.clientId) || !isUuid(input.templateId))
    return { ok: false, message: "Escolhe o texto de consentimento." };
  if (name.length < 2 || name.length > 120)
    return { ok: false, message: "Escreve o nome de quem assina." };
  if (!(input.relation in CONSENT_RELATION_LABEL))
    return { ok: false, message: "Indica quem assina." };
  if (!/^[A-Za-z0-9+/=]{150,540000}$/.test(sig))
    return { ok: false, message: "Falta a assinatura." };
  if (
    !Buffer.from(sig, "base64")
      .subarray(0, 4)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))
  )
    return { ok: false, message: "Assinatura inválida." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("consent_sign", {
    p_client: input.clientId,
    p_template: input.templateId,
    p_signer_name: name,
    p_relation: input.relation,
    p_signature_b64: sig,
  });
  if (error || !data)
    return {
      ok: false,
      message:
        error?.code === "42501"
          ? "Não tens permissão para recolher consentimentos."
          : error?.hint === "template_inactive"
            ? "Este texto de consentimento não está ativo."
            : "Não foi possível guardar.",
    };
  refresh();
  return { ok: true, id: data };
}

export async function revokeConsent(
  id: string,
  reason: string,
): Promise<{ ok: boolean; message: string }> {
  if (!isUuid(id)) return { ok: false, message: "Pedido inválido." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("consent_revoke", {
    p_id: id,
    p_reason: String(reason ?? "").slice(0, 300),
  });
  if (error)
    return {
      ok: false,
      message:
        error.hint === "reason_required"
          ? "Indica o motivo da revogação."
          : "Não foi possível revogar.",
    };
  refresh();
  return { ok: true, message: "Consentimento revogado." };
}
