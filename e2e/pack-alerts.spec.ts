import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import {
  createAgendaFixture,
  openAppointment,
  type AgendaFixture,
} from "./helpers/agenda";
import { admin } from "./helpers/portal";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase) {
  throw new Error("Testes do aviso de pack precisam do Supabase local.");
}
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

// Aviso de pack a acabar: na janela da marcação, na ficha do cliente e na área de cliente.
let fx: AgendaFixture | undefined;
let user: TestUser | undefined;
let packTypeId = "";
let clientId = "";
let userId = "";

test.afterEach(async () => {
  const sb = admin();
  if (packTypeId) {
    const { data: packs } = await sb
      .from("client_packs")
      .select("id")
      .eq("pack_type_id", packTypeId);
    const ids = (packs ?? []).map((p) => p.id);
    if (ids.length) {
      await sb.from("appointments").delete().in("client_pack_id", ids);
      await sb.from("client_packs").delete().in("id", ids);
    }
    await sb.from("pack_type_services").delete().eq("pack_type_id", packTypeId);
    await sb.from("pack_types").delete().eq("id", packTypeId);
  }
  if (clientId) await sb.from("clients").delete().eq("id", clientId);
  if (userId) await sb.auth.admin.deleteUser(userId);
  if (fx) await fx.cleanup();
  if (user) await deleteTestUser(user);
  fx = user = undefined;
  packTypeId = clientId = userId = "";
});

async function packType(name: string, serviceId?: string) {
  const sb = admin();
  const { data, error } = await sb
    .from("pack_types")
    .insert({ name, sessions: 3, price_cents: 9000 })
    .select("id")
    .single();
  if (error) throw error;
  packTypeId = data.id;
  if (serviceId)
    await sb
      .from("pack_type_services")
      .insert({ pack_type_id: data.id, service_id: serviceId });
  return data.id as string;
}

test("pack a acabar: aviso na marcação e na ficha", async ({ page }) => {
  fx = await createAgendaFixture();
  const sb = admin();
  const name = `Pack 3 ${fx.suffix}`;
  const typeId = await packType(name, fx.serviceId);
  const { data: pack, error } = await sb
    .from("client_packs")
    .insert({
      client_id: fx.clientId,
      pack_type_id: typeId,
      name,
      sessions_total: 3,
      price_cents: 9000,
      starts_on: "2026-01-01",
    })
    .select("id")
    .single();
  if (error) throw error;
  // Duas sessões já gastas (a das 10:00 e a das 14:00 do dia do teste) → resta 1.
  const { error: e2 } = await sb
    .from("appointments")
    .update({ client_pack_id: pack.id })
    .in("id", fx.appointmentIds);
  if (e2) throw e2;

  user = await signInAsNewStaff(page, "admin");
  await page.goto(`/agenda?vista=dia&data=${fx.day}`);
  await page
    .getByRole("region", { name: fx.staffName })
    .getByRole("button", { name: new RegExp(`10:00.*${fx.clientName}`) })
    .click();
  await openAppointment(page);
  await expect(
    page
      .getByRole("dialog", { name: fx.clientName, exact: true })
      .getByTestId("appt-pack-alert"),
  ).toContainText(`${name}: resta 1 sessão por marcar.`);

  await page.goto(`/clientes/${fx.clientId}`);
  const box = page.getByTestId("client-pack-alert");
  await expect(box).toContainText(`${name}: resta 1 sessão por marcar`);
  await box.getByRole("link", { name: "Vender outro pack" }).click();
  await expect(page).toHaveURL(/separador=conta/);
});

test("pack a expirar: aviso na área de cliente", async ({ page }) => {
  const sb = admin();
  const suffix = randomUUID().slice(0, 6);
  const email = `pack-${suffix}@teste.pt`;
  const password = "ClienteTeste2026";
  await sb.from("portal_settings").update({ is_open: true }).eq("id", true);
  const { data: u, error } = await sb.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error) throw error;
  userId = u.user.id;
  const { data: c, error: e1 } = await sb
    .from("clients")
    .insert({ full_name: `Packista ${suffix}`, email, user_id: userId })
    .select("id")
    .single();
  if (e1) throw e1;
  clientId = c.id;
  const name = `Pack curto ${suffix}`;
  const typeId = await packType(name);
  const until = new Date(Date.now() + 10 * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const { error: e2 } = await sb.from("client_packs").insert({
    client_id: c.id,
    pack_type_id: typeId,
    name,
    sessions_total: 3,
    price_cents: 9000,
    expires_on: until,
  });
  if (e2) throw e2;

  await page.goto("/cliente/entrar");
  await page
    .getByRole("button", { name: "Prefiro entrar com palavra-passe" })
    .click();
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.locator("input[name=password]:visible").fill(password);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: /Olá, Packista/ }),
  ).toBeVisible();
  const [y, m, d] = until.split("-");
  await expect(page.getByTestId("pack-notice")).toHaveText(
    `O prazo acaba a ${d}/${m}/${y}: marque as sessões que faltam.`,
  );
});
