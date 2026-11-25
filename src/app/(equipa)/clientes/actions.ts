"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  CLIENT_FIELDS,
  parseClientForm,
  type ClientFormErrors,
  type ClientFormInput,
} from "@/lib/clients/form";
import { dateKeyOf } from "@/lib/time/lisbon";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ClientDuplicate = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  nif: string | null;
  /** O que coincide: telemóvel, email ou NIF. */
  match: string[];
};

export type SaveClientResult =
  | { ok: true; id: string }
  | {
      ok: false;
      message: string;
      errors?: ClientFormErrors;
      duplicates?: ClientDuplicate[];
    };

/** Criar (sem id) ou atualizar (com id) a ficha administrativa. */
export async function saveClient(input: {
  id?: string;
  values: ClientFormInput;
  ignoreDuplicates?: boolean;
}): Promise<SaveClientResult> {
  if (input.id !== undefined && !UUID.test(input.id)) {
    return { ok: false, message: "Pedido inválido." };
  }
  // Só aceitar os campos conhecidos, sempre como texto.
  const values = Object.fromEntries(
    CLIENT_FIELDS.map((f) => [f, String(input.values?.[f] ?? "")]),
  ) as ClientFormInput;

  const parsed = parseClientForm(values, dateKeyOf(new Date()));
  if (!parsed.ok) {
    return {
      ok: false,
      message: "Corrige os campos assinalados.",
      errors: parsed.errors,
    };
  }
  const row = parsed.row;
  const supabase = await createClient();

  // Possíveis duplicados (familiares podem partilhar contactos → só avisar).
  // Ao editar, só se avisa sobre o que mudou (o aviso já foi dado ao criar).
  let before: {
    phone_e164: string | null;
    email: string | null;
    nif: string | null;
  } | null = null;
  if (input.id && !input.ignoreDuplicates) {
    const { data } = await supabase
      .from("clients")
      .select("phone_e164, email, nif")
      .eq("id", input.id)
      .maybeSingle();
    before = data;
  }
  const changed = (k: "phone_e164" | "email" | "nif") =>
    row[k] && (!before || before[k] !== row[k]);
  if (!input.ignoreDuplicates) {
    const ors = [
      changed("phone_e164") &&
        `phone_e164.eq.${row.phone_e164},phone_alt_e164.eq.${row.phone_e164}`,
      changed("email") && `email.eq.${row.email}`,
      changed("nif") && `nif.eq.${row.nif}`,
    ].filter(Boolean);
    if (ors.length) {
      let q = supabase
        .from("clients")
        .select("id, full_name, phone_e164, phone_alt_e164, email, nif")
        .or(ors.join(","))
        .limit(5);
      if (input.id) q = q.neq("id", input.id);
      const { data: dups } = await q;
      if (dups?.length) {
        return {
          ok: false,
          message: "Já existe uma ficha com dados iguais.",
          duplicates: dups.map((d) => ({
            id: d.id,
            name: d.full_name,
            phone: d.phone_e164,
            email: d.email,
            nif: d.nif,
            match: [
              row.phone_e164 &&
              (d.phone_e164 === row.phone_e164 ||
                d.phone_alt_e164 === row.phone_e164)
                ? "telemóvel"
                : null,
              row.email && d.email === row.email ? "email" : null,
              row.nif && d.nif === row.nif ? "NIF" : null,
            ].filter((m): m is string => !!m),
          })),
        };
      }
    }
  }

  if (input.id) {
    const { data, error } = await supabase
      .from("clients")
      .update(row)
      .eq("id", input.id)
      .select("id");
    if (error) return { ok: false, message: "Não foi possível guardar." };
    if (!data?.length)
      return { ok: false, message: "Não tens permissão para editar fichas." };
    return { ok: true, id: input.id };
  }

  const { data, error } = await supabase
    .from("clients")
    .insert(row)
    .select("id")
    .single();
  if (error) {
    return {
      ok: false,
      message:
        error.code === "42501"
          ? "Não tens permissão para criar fichas."
          : "Não foi possível guardar.",
    };
  }
  return { ok: true, id: data.id };
}

/** Desativar (não se apagam clientes) ou voltar a ativar. */
export async function setClientActive(
  id: string,
  active: boolean,
): Promise<{ ok: boolean; message?: string }> {
  if (!UUID.test(id)) return { ok: false, message: "Pedido inválido." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("clients")
    .update({ is_active: active })
    .eq("id", id)
    .select("id");
  if (error) return { ok: false, message: "Não foi possível guardar." };
  if (!data?.length)
    return { ok: false, message: "Não tens permissão para alterar fichas." };
  refresh();
  return { ok: true };
}
