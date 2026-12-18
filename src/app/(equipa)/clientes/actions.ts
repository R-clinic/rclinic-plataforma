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
import { listClients } from "@/lib/clients/queries";
import { ageOn, type ClientStatus } from "@/lib/clients/list";
import { loadContacts } from "@/lib/clients/contacts";
import { mergeErrorMessage } from "@/lib/clients/merge";
import {
  parseClientInsurance,
  parseCredential,
  type ClientInsuranceInput,
  type CredentialInput,
} from "@/lib/insurance/insurance";

const MATCH_LABEL: Record<string, string> = {
  phone: "telemóvel",
  email: "email",
  nif: "NIF",
};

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
  const supabase = await createClient();
  const { data: perms } = await supabase.rpc("my_permissions");
  const seesContacts = (perms ?? []).includes("clients.contacts");
  // Quem não vê os contactos não os recebe no formulário: ao editar, não se
  // mexe neles (ao criar uma ficha nova pode escrevê-los).
  const row = { ...parsed.row };
  if (input.id && !seesContacts) {
    const r = row as Partial<typeof row>;
    delete r.phone_e164;
    delete r.phone_alt_e164;
    delete r.email;
  }

  // Possíveis duplicados (familiares podem partilhar contactos → só avisar).
  // Ao editar, só se avisa sobre o que mudou (o aviso já foi dado ao criar).
  if (!input.ignoreDuplicates) {
    let before: {
      phone: string | null;
      email: string | null;
      nif: string | null;
    } | null = null;
    if (input.id) {
      const [{ data: cur }, contacts] = await Promise.all([
        supabase.from("clients").select("nif").eq("id", input.id).maybeSingle(),
        loadContacts(supabase, [input.id]),
      ]);
      const c = contacts.get(input.id);
      before = {
        nif: cur?.nif ?? null,
        phone: c?.phone ?? null,
        email: c?.email ?? null,
      };
    }
    const pick = (v: string | null | undefined, old: string | null) =>
      v && (!before || old !== v) ? v : undefined;
    const args = {
      p_phone: pick(row.phone_e164, before?.phone ?? null),
      p_email: pick(row.email, before?.email ?? null),
      p_nif: pick(row.nif, before?.nif ?? null),
    };
    if (args.p_phone || args.p_email || args.p_nif) {
      const { data: dups } = await supabase.rpc("client_duplicates", {
        ...args,
        p_exclude: input.id ?? undefined,
      });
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
            match: d.matched.map((m) => MATCH_LABEL[m] ?? m),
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

/**
 * Juntar a ficha `merge` à ficha `keep` (a BD faz tudo numa transação e
 * confirma a permissão `clients.merge`).
 */
export async function mergeClients(
  keep: string,
  merge: string,
  confirmed: boolean,
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!UUID.test(keep) || !UUID.test(merge))
    return { ok: false, message: "Pedido inválido." };
  if (!confirmed)
    return {
      ok: false,
      message: "Confirma que as duas fichas são da mesma pessoa.",
    };
  const supabase = await createClient();
  const { error } = await supabase.rpc("client_merge", {
    p_keep: keep,
    p_merge: merge,
  });
  if (error)
    return {
      ok: false,
      message:
        error.code === "42501"
          ? "Não tens permissão para juntar fichas."
          : mergeErrorMessage(error.hint),
    };
  refresh();
  return { ok: true };
}

/** Seguro ou subsistema do cliente (entidade + n.º de beneficiário + validade). */
export async function addClientInsurance(
  clientId: string,
  values: ClientInsuranceInput,
): Promise<{ ok: boolean; message: string }> {
  if (!UUID.test(clientId)) return { ok: false, message: "Pedido inválido." };
  const supabase = await createClient();
  const { data: insurers } = await supabase
    .from("insurers")
    .select("id")
    .eq("is_active", true);
  const parsed = parseClientInsurance(
    {
      insurerId: String(values?.insurerId ?? ""),
      memberNumber: String(values?.memberNumber ?? ""),
      validUntil: String(values?.validUntil ?? ""),
    },
    (insurers ?? []).map((i) => i.id),
  );
  if (!parsed.ok) return parsed;
  const { data, error } = await supabase
    .from("client_insurances")
    .insert({ ...parsed.row, client_id: clientId })
    .select("id");
  if (error || !data?.length)
    return {
      ok: false,
      message:
        error && error.code !== "42501"
          ? "Não foi possível guardar o seguro."
          : "Não tens permissão para alterar fichas.",
    };
  refresh();
  return { ok: true, message: "Seguro acrescentado." };
}

/** Deixa de ter este seguro (fica no histórico; nada se apaga). */
export async function endClientInsurance(
  id: string,
): Promise<{ ok: boolean; message: string }> {
  if (!UUID.test(id)) return { ok: false, message: "Pedido inválido." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("client_insurances")
    .update({ is_active: false })
    .eq("id", id)
    .select("id");
  if (error || !data?.length)
    return { ok: false, message: "Não tens permissão para alterar fichas." };
  refresh();
  return { ok: true, message: "Seguro terminado." };
}

/** Credencial do seguro (n.º, data, sessões e códigos dos atos). */
export async function addClientCredential(
  clientId: string,
  values: CredentialInput,
): Promise<{ ok: boolean; message: string }> {
  if (!UUID.test(clientId)) return { ok: false, message: "Pedido inválido." };
  const supabase = await createClient();
  const [{ data: ins }, { data: codes }] = await Promise.all([
    supabase
      .from("client_insurances")
      .select("id")
      .eq("client_id", clientId)
      .eq("is_active", true),
    supabase.from("insurance_act_codes").select("code").eq("is_active", true),
  ]);
  const parsed = parseCredential(
    {
      insuranceId: String(values?.insuranceId ?? ""),
      number: String(values?.number ?? ""),
      issuedOn: String(values?.issuedOn ?? ""),
      sessions: String(values?.sessions ?? ""),
      codes: Array.isArray(values?.codes) ? values.codes.map(String) : [],
    },
    (ins ?? []).map((i) => i.id),
    (codes ?? []).map((c) => c.code),
  );
  if (!parsed.ok) return parsed;
  const { data, error } = await supabase
    .from("client_credentials")
    .insert({ ...parsed.row, client_id: clientId })
    .select("id");
  if (error || !data?.length)
    return {
      ok: false,
      message:
        error && error.code !== "42501"
          ? "Não foi possível guardar a credencial."
          : "Não tens permissão para alterar fichas.",
    };
  refresh();
  return { ok: true, message: "Credencial guardada." };
}

/** Credencial terminada (fica no histórico; nada se apaga). */
export async function endClientCredential(
  id: string,
): Promise<{ ok: boolean; message: string }> {
  if (!UUID.test(id)) return { ok: false, message: "Pedido inválido." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("client_credentials")
    .update({ is_active: false })
    .eq("id", id)
    .select("id");
  if (error || !data?.length)
    return { ok: false, message: "Não tens permissão para alterar fichas." };
  refresh();
  return { ok: true, message: "Credencial terminada." };
}

export type QuickClientHit = {
  id: string;
  name: string;
  phone: string | null;
  age: number | null;
  status: ClientStatus;
};

/**
 * Procurar cliente no topo de todas as páginas (nome, telemóvel, NIF ou n.º do
 * Zappy). O RLS decide: sem `clients.view` não volta nada; sem
 * `clients.contacts` não procura nem mostra o telemóvel.
 */
export async function quickSearchClients(
  query: string,
): Promise<QuickClientHit[]> {
  const q = String(query ?? "")
    .trim()
    .slice(0, 60);
  if (q.length < 2) return [];
  const { rows } = await listClients(
    {
      q,
      inactive: false,
      status: null,
      letter: null,
      birthdays: false,
      page: 1,
    },
    { limit: 6 },
  );
  const today = dateKeyOf(new Date());
  return rows.map((c) => ({
    id: c.id,
    name: c.name,
    phone: c.phone,
    age: ageOn(c.birthDate, today),
    status: c.status,
  }));
}
