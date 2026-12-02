import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

/**
 * Dados de teste do portal no Supabase LOCAL: portal aberto, um profissional
 * (08:00–20:00 todos os dias) e um serviço que se marca online.
 */
export function admin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}

export type PortalFixture = {
  suffix: string;
  staffId: string;
  staffName: string;
  serviceId: string;
  serviceName: string;
  cleanup: () => Promise<void>;
};

export async function createPortalFixture(): Promise<PortalFixture> {
  const sb = admin();
  const suffix = randomUUID().slice(0, 6);
  await sb.from("portal_settings").update({ is_open: true }).eq("id", true);

  const staffName = `Fisio ${suffix}`;
  const { data: staff, error: e1 } = await sb
    .from("staff_members")
    .insert({
      full_name: staffName,
      display_name: staffName,
      email: `fisio-${suffix}@teste.pt`,
      role_id: "clinician",
    })
    .select("id")
    .single();
  if (e1) throw e1;
  await sb
    .from("staff_disciplines")
    .insert({ staff_id: staff.id, discipline_id: "physio" });
  await sb.from("working_hours").insert(
    [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({
      staff_id: staff.id,
      weekday,
      start_time: "08:00",
      end_time: "20:00",
    })),
  );
  const serviceName = `Online ${suffix}`;
  const { data: service, error: e2 } = await sb
    .from("services")
    .insert({
      discipline_id: "physio",
      name: serviceName,
      duration_min: 45,
      price_cents: 3500,
      online_booking: "everyone",
    })
    .select("id")
    .single();
  if (e2) throw e2;
  // A especialidade liga-o a todos os serviços dela (também de outros testes):
  // fica só com o deste teste.
  await sb.from("staff_services").delete().eq("staff_id", staff.id);
  await sb
    .from("staff_services")
    .insert({ staff_id: staff.id, service_id: service.id });

  return {
    suffix,
    staffId: staff.id,
    staffName,
    serviceId: service.id,
    serviceName,
    cleanup: async () => {
      await sb.from("appointments").delete().eq("staff_id", staff.id);
      await sb.from("staff_members").delete().eq("id", staff.id);
      await sb.from("services").delete().eq("id", service.id);
    },
  };
}

/** Apaga a conta de cliente e a sua ficha (com as marcações). */
export async function deleteClientAccount(email: string) {
  const sb = admin();
  const { data } = await sb
    .from("clients")
    .select("id, user_id")
    .eq("email", email);
  for (const c of data ?? []) {
    await sb.from("appointments").delete().eq("client_id", c.id);
    await sb.from("clients").delete().eq("id", c.id);
  }
  const { data: users } = await sb.auth.admin.listUsers({ perPage: 1000 });
  const u = users.users.find((x) => x.email === email);
  if (u) await sb.auth.admin.deleteUser(u.id);
}
