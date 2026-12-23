import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { admin } from "./helpers/portal";
import { signInAsNewStaff } from "./helpers/session";
import { hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase)
  throw new Error("Testes dos pagamentos online precisam do Supabase local.");
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

// Pagamentos online em MODO DE TESTE (sem empresa de pagamentos): nada é cobrado e o
// pagamento confirma-se com «Simular pagamento recebido». Pagamentos não se apagam:
// as fichas e as contas de teste ficam desativadas.
let clientId = "";
let userId = "";
let staff: TestUser | undefined;

test.beforeAll(async () => {
  await admin()
    .from("online_payment_settings")
    .update({
      allow_packs: true,
      allow_requests: true,
      method_mbway: true,
      method_reference: true,
    })
    .eq("id", true);
});

test.afterEach(async () => {
  const sb = admin();
  if (clientId)
    await sb
      .from("clients")
      .update({ is_active: false, user_id: null })
      .eq("id", clientId);
  if (userId) await sb.auth.admin.deleteUser(userId);
  if (staff) {
    if (staff.staffId)
      await sb
        .from("staff_members")
        .update({ is_active: false })
        .eq("id", staff.staffId);
    await sb.auth.admin.deleteUser(staff.userId);
  }
  clientId = userId = "";
  staff = undefined;
});

/** Ficha com um pack de 350 € por pagar (e, se pedido, conta na área de cliente). */
async function clientWithPack(withAccount: boolean) {
  const sb = admin();
  const suffix = randomUUID().slice(0, 6);
  const email = `pagar-${suffix}@teste.pt`;
  const password = "ClienteTeste2026";
  if (withAccount) {
    const { data: u, error } = await sb.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    if (error) throw error;
    userId = u.user.id;
  }
  const { data: c, error: e1 } = await sb
    .from("clients")
    .insert({
      full_name: `Pagante ${suffix}`,
      email,
      user_id: withAccount ? userId : null,
    })
    .select("id, full_name")
    .single();
  if (e1) throw e1;
  clientId = c.id;
  const { data: t, error: e2 } = await sb
    .from("pack_types")
    .insert({ name: `Pack online ${suffix}`, sessions: 10, price_cents: 35000 })
    .select("id")
    .single();
  if (e2) throw e2;
  const { error: e3 } = await sb.from("client_packs").insert({
    client_id: c.id,
    pack_type_id: t.id,
    name: `Pack online ${suffix}`,
    sessions_total: 10,
    price_cents: 35000,
  });
  if (e3) throw e3;
  return { email, password, name: c.full_name as string, suffix };
}

async function simulateAndCheckPaid(page: Page) {
  const status = page.getByTestId("payment-status");
  await expect(status).toHaveAttribute("data-status", "pending");
  await page
    .getByRole("button", { name: "Simular pagamento recebido" })
    .click();
  await expect(status).toHaveAttribute("data-status", "paid");
  await expect(status).toContainText("O pagamento foi recebido");
}

test("cliente paga um pack na área de cliente com referência Multibanco", async ({
  page,
}) => {
  const c = await clientWithPack(true);
  await page.goto("/cliente/entrar");
  await page
    .getByRole("button", { name: "Prefiro entrar com palavra-passe" })
    .click();
  await page.getByRole("textbox", { name: "Email" }).fill(c.email);
  await page.locator("input[name=password]:visible").fill(c.password);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: /Olá, Pagante/ }),
  ).toBeVisible();

  await page
    .getByRole("navigation", { name: "Área de cliente" })
    .getByRole("link", { name: "Pagamentos" })
    .click();
  const list = page.getByRole("region", { name: "Por pagar" });
  await expect(list).toContainText(`Pack online ${c.suffix}`);
  await expect(page.getByTestId("pay-total")).toHaveText("350,00 €");
  await list.getByRole("button", { name: "Pagar 350,00 €" }).click();

  const how = page.getByRole("region", { name: "Como pagar" });
  await how.getByText("Referência Multibanco", { exact: true }).click();
  await how
    .getByRole("button", { name: "Gerar referência Multibanco" })
    .click();
  await expect(page).toHaveURL(/\/cliente\/pagamentos\/[0-9a-f-]{36}$/);
  await expect(page.getByTestId("mb-entity")).toHaveText("00000");
  await expect(page.getByTestId("mb-reference")).toHaveText(
    /^\d{3} \d{3} \d{3}$/,
  );
  await expect(page.getByTestId("payment-status")).toContainText(
    "Modo de teste",
  );
  await simulateAndCheckPaid(page);

  await page.getByRole("link", { name: "‹ Pagamentos" }).click();
  await expect(page.getByTestId("nothing-to-pay")).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Pagamentos online" }),
  ).toContainText("Pago");
  // Fica também nos pagamentos feitos (sem Moloni ligado, a fatura ainda não saiu).
  const done = page.getByTestId("history-row").filter({
    hasText: `Pack online ${c.suffix}`,
  });
  await expect(done).toContainText("350,00 €");
  await expect(done).toContainText("Referência Multibanco");
  await expect(done).toContainText("Fatura-recibo ainda por emitir");
});

test("receção pede o pagamento por email e o cliente paga pelo link com MB WAY", async ({
  page,
  browser,
}) => {
  const c = await clientWithPack(false);
  staff = await signInAsNewStaff(page, "reception");
  await page.goto(`/clientes/${clientId}?separador=conta`);
  const panel = page.getByRole("region", { name: "Pagamento online" });
  await panel
    .getByRole("button", { name: "Pedir pagamento por email" })
    .click();
  await panel
    .getByRole("button", { name: "Enviar pedido de 350,00 €" })
    .click();
  await expect(panel.getByRole("status")).toContainText("Pedido criado");
  await expect(panel.getByTestId("payment-request")).toContainText("À espera");

  // O link do email (o código só se lê com a chave do servidor).
  const { data: req } = await admin()
    .from("payment_requests")
    .select("code")
    .eq("client_id", clientId)
    .single();

  // O cliente abre o link sem entrar: só vê o valor, nunca o nome nem o pack.
  const ctx = await browser.newContext();
  const pub = await ctx.newPage();
  await pub.goto(`/pagar/${req!.code}`);
  await expect(pub.getByRole("main")).toContainText("350,00 €");
  await expect(pub.getByRole("main")).not.toContainText(c.name);
  await expect(pub.getByRole("main")).not.toContainText("Pack");
  const how = pub.getByRole("region", { name: "Como pagar" });
  await how
    .getByRole("textbox", { name: "N.º de telemóvel MB WAY" })
    .fill("234");
  await how
    .getByRole("button", { name: "Enviar pedido para o MB WAY" })
    .click();
  await expect(how.getByRole("alert")).toContainText("9 algarismos");
  await how
    .getByRole("textbox", { name: "N.º de telemóvel MB WAY" })
    .fill("912 345 678");
  await how
    .getByRole("button", { name: "Enviar pedido para o MB WAY" })
    .click();
  await expect(pub.getByTestId("payment-status")).toContainText(
    "acabado em 678",
  );
  await simulateAndCheckPaid(pub);
  await ctx.close();

  // Na Caixa: aparece como pagamento online, pago.
  await page.goto("/caixa");
  await page.getByRole("tab", { name: /Pagamentos online/ }).click();
  const row = page.getByTestId("online-payment").filter({ hasText: c.name });
  await expect(row).toContainText("MB WAY · pedido por email");
  await expect(row).toContainText("Pago");
  await page.getByRole("tab", { name: /Todos os pagamentos/ }).click();
  // A coluna da forma de pagamento só se vê no computador.
  await expect(page.getByText("Online · MB WAY").first()).toBeAttached();

  await page.goto(`/clientes/${clientId}?separador=conta`);
  await expect(
    page
      .getByRole("region", { name: "Pagamento online" })
      .getByTestId("payment-request"),
  ).toContainText("Pago online");
});

test("Definições: os 7 interruptores, todos disponíveis", async ({ page }) => {
  staff = await signInAsNewStaff(page, "admin");
  await page.goto("/definicoes/pagamentos-online");
  await expect(page.getByTestId("payments-provider")).toContainText(
    "Modo de teste",
  );
  const form = page.getByRole("form", { name: "Pagamentos online" });
  await expect(form.getByRole("switch")).toHaveCount(7);
  await expect(form.getByRole("switch", { disabled: true })).toHaveCount(0);
  await expect(page.getByTestId("online-hold-minutes")).toHaveValue("15");
  await expect(page.getByTestId("online-packs")).toBeChecked();
  await form.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByTestId("online-saved")).toHaveText(
    "Pagamentos online guardados.",
  );
});

test("cliente paga antes da consulta e paga a aula avulsa no Pilates", async ({
  page,
}) => {
  const sb = admin();
  await sb
    .from("online_payment_settings")
    .update({ allow_upcoming: true, allow_classes: true })
    .eq("id", true);
  await sb.from("portal_settings").update({ is_open: true }).eq("id", true);
  const c = await clientWithPack(true);
  const suffix = c.suffix;
  // Consulta daqui a ~3 semanas (40 €), num serviço só deste teste.
  const { data: svc, error: e1 } = await sb
    .from("services")
    .insert({
      discipline_id: "physio",
      name: `Fisio online ${suffix}`,
      duration_min: 45,
      price_cents: 4000,
      online_booking: "staff_only",
    })
    .select("id")
    .single();
  if (e1) throw e1;
  const marta = "00000000-0000-4000-a000-000000000002";
  await sb
    .from("staff_services")
    .insert({ staff_id: marta, service_id: svc.id });
  const day = new Date(
    Date.now() + (20 + Math.floor(Math.random() * 20)) * 864e5,
  );
  day.setUTCHours(9 + Math.floor(Math.random() * 8), 5, 0, 0);
  const { data: appt, error: e2 } = await sb
    .from("appointments")
    .insert({
      client_id: clientId,
      service_id: svc.id,
      staff_id: marta,
      starts_at: day.toISOString(),
      ends_at: new Date(day.getTime() + 45 * 6e4).toISOString(),
      price_cents: 4000,
      status: "confirmed",
      allow_overlap: true,
      allow_outside_hours: true,
    })
    .select("id")
    .single();
  if (e2) throw e2;
  // Aula avulsa de Pilates (preçário: «Aula avulsa», 15 €).
  const { data: studio } = await sb
    .from("resources")
    .select("id")
    .eq("name", "Estúdio B")
    .single();
  const cls = new Date(day.getTime() + 864e5);
  cls.setUTCHours(21, 10, 0, 0);
  const { data: session, error: e3 } = await sb
    .from("class_sessions")
    .insert({
      service_id: "00000000-0000-4000-b000-000000000007",
      staff_id: "00000000-0000-4000-a000-000000000006",
      resource_id: studio!.id,
      starts_at: cls.toISOString(),
      ends_at: new Date(cls.getTime() + 50 * 6e4).toISOString(),
      capacity: 6,
    })
    .select("id")
    .single();
  if (e3) throw e3;
  const { error: e4 } = await sb.from("class_enrollments").insert({
    session_id: session.id,
    client_id: clientId,
    kind: "single",
  });
  if (e4) throw e4;

  try {
    await page.goto("/cliente/entrar");
    await page
      .getByRole("button", { name: "Prefiro entrar com palavra-passe" })
      .click();
    await page.getByRole("textbox", { name: "Email" }).fill(c.email);
    await page.locator("input[name=password]:visible").fill(c.password);
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: /Olá, Pagante/ }),
    ).toBeVisible();

    // Na lista de marcações: «Pagar já» abre Pagamentos só com essa consulta.
    await page.getByTestId("pay-before").click();
    await expect(page).toHaveURL(/\/cliente\/pagamentos\?pagar=/);
    await expect(page.getByTestId("pay-total")).toHaveText("40,00 €");
    const list = page.getByRole("region", { name: "Por pagar" });
    await expect(list).toContainText(/Consulta de \d{2}\/\d{2}\/\d{4} às/);
    await list.getByRole("button", { name: "Pagar 40,00 €" }).click();
    const how = page.getByRole("region", { name: "Como pagar" });
    await how
      .getByRole("textbox", { name: "N.º de telemóvel MB WAY" })
      .fill("912 345 678");
    await how
      .getByRole("button", { name: "Enviar pedido para o MB WAY" })
      .click();
    await simulateAndCheckPaid(page);
    await page.goto("/cliente");
    await expect(page.getByTestId("pay-before")).toHaveCount(0);

    // No Pilates: «Aulas por pagar» → «Pagar agora».
    await page.goto("/cliente/pilates");
    const box = page.getByTestId("pay-now");
    await expect(box).toContainText("Aula avulsa");
    await expect(box).toContainText("15,00 €");
    await box.getByRole("link", { name: "Pagar agora" }).click();
    await expect(page.getByTestId("pay-total")).toHaveText("15,00 €");
    await page
      .getByRole("region", { name: "Por pagar" })
      .getByRole("button", { name: "Pagar 15,00 €" })
      .click();
    await page
      .getByRole("region", { name: "Como pagar" })
      .getByText("Referência Multibanco", { exact: true })
      .click();
    await page
      .getByRole("region", { name: "Como pagar" })
      .getByRole("button", { name: "Gerar referência Multibanco" })
      .click();
    await simulateAndCheckPaid(page);
    await page.goto("/cliente/pilates");
    await expect(page.getByTestId("pay-now")).toHaveCount(0);
  } finally {
    await sb
      .from("appointments")
      .update({ status: "cancelled_on_time" })
      .eq("id", appt.id);
    await sb
      .from("class_sessions")
      .update({ status: "cancelled", cancelled_at: new Date().toISOString() })
      .eq("id", session.id);
    await sb.from("services").update({ is_active: false }).eq("id", svc.id);
  }
});
