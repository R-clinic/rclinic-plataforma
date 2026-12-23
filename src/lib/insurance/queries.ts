import "server-only";
import { createClient } from "@/lib/supabase/server";
import type {
  ClientCredential,
  ClientInsurance,
  InsurerKind,
} from "./insurance";

export type Insurer = {
  id: string;
  name: string;
  kind: InsurerKind;
  isActive: boolean;
  sort: number;
  siteVisible: boolean;
};

/** Entidades (todas, para as Definições; ativas primeiro na ficha). */
export async function listInsurers(): Promise<Insurer[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("insurers")
    .select("id, name, kind, is_active, sort, site_visible")
    .order("sort")
    .order("name");
  return (data ?? []).map((i) => ({
    id: i.id,
    name: i.name,
    kind: i.kind as InsurerKind,
    isActive: i.is_active,
    sort: i.sort,
    siteVisible: i.site_visible,
  }));
}

/** Seguros de um cliente (os ativos primeiro). Sem `clients.view` vem vazio (RLS). */
export async function loadClientInsurances(
  clientId: string,
): Promise<ClientInsurance[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("client_insurances")
    .select(
      "id, insurer_id, member_number, valid_until, is_active, insurer:insurers(name)",
    )
    .eq("client_id", clientId)
    .order("is_active", { ascending: false })
    .order("created_at");
  return (data ?? []).map((r) => ({
    id: r.id,
    insurerId: r.insurer_id,
    insurerName: r.insurer?.name ?? "—",
    memberNumber: r.member_number,
    validUntil: r.valid_until,
    isActive: r.is_active,
  }));
}

export type ActCode = { code: string; label: string; isActive: boolean };

/** Códigos dos atos (Definições → Seguros e subsistemas). */
export async function listActCodes(): Promise<ActCode[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("insurance_act_codes")
    .select("code, label, is_active")
    .order("code");
  return (data ?? []).map((c) => ({
    code: c.code,
    label: c.label,
    isActive: c.is_active,
  }));
}

/** Credenciais de um cliente (as ativas primeiro), com o nome de cada código. */
export async function loadClientCredentials(
  clientId: string,
): Promise<ClientCredential[]> {
  const supabase = await createClient();
  const [{ data }, codes] = await Promise.all([
    supabase
      .from("client_credentials")
      .select(
        "id, client_insurance_id, number, issued_on, sessions, codes, is_active, insurance:client_insurances(insurer:insurers(name))",
      )
      .eq("client_id", clientId)
      .order("is_active", { ascending: false })
      .order("created_at", { ascending: false }),
    listActCodes(),
  ]);
  const label = new Map(codes.map((c) => [c.code, c.label]));
  return (data ?? []).map((c) => ({
    id: c.id,
    insuranceId: c.client_insurance_id,
    insurerName: c.insurance?.insurer?.name ?? "—",
    number: c.number,
    issuedOn: c.issued_on,
    sessions: c.sessions,
    codes: c.codes.map((code) => ({ code, label: label.get(code) ?? "" })),
    isActive: c.is_active,
  }));
}
