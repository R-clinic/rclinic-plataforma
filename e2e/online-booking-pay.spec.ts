import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import {
  admin,
  createPortalFixture,
  deleteClientAccount,
  type PortalFixture,
} from "./helpers/portal";
import { hasSupabase } from "./helpers/supabase";

if (process.env.CI && !hasSupabase)
  throw new Error("Testes dos pagamentos online precisam do Supabase local.");
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

// «Pagar ao marcar online» muda a marcação online da clínica toda: corre no
// projeto "global" (depois dos outros) e os testes deste ficheiro um de cada vez.
// Modo de teste: nada é cobrado («Simular pagamento recebido»).
test.describe.configure({ mode: "serial" });

let fx: PortalFixture;
let email = "";

test.beforeAll(async () => {
  await admin()
    .from("online_payment_settings")
    .update({
      allow_booking: true,
      method_mbway: true,
      booking_hold_minutes: 15,
    })
    .eq("id", true);
});
test.afterAll(async () => {
  await admin()
    .from("online_payment_settings")
    .update({ allow_booking: false })
    .eq("id", true);
});
test.beforeEach(async () => {
  fx = await createPortalFixture();
});
test.afterEach(async () => {
  if (email) await deleteClientAccount(email);
  email = "";
  await fx.cleanup();
});

async function signInClient(page: Page) {
  email = `marca-paga-${randomUUID().slice(0, 8)}@teste.pt`;
  const password = "ClienteTeste2026";
  const { error } = await admin().auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      full_name: `Cliente ${fx.suffix}`,
      phone: "+351912000333",
      birth_date: "1990-01-01",
    },
  });
  if (error) throw error;
  await page.goto("/cliente/entrar");
  await page
    .getByRole("button", { name: "Prefiro entrar com palavra-passe" })
    .click();
  await page.getByRole("textbox", { name: "Email", exact: true }).fill(email);
  await page.locator("input[name=password]:visible").fill(password);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.getByRole("button", { name: "Continuar", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Olá, Cliente" }),
  ).toBeVisible();
}

/** Marca o serviço do teste e fica na página do pagamento (só com a consulta). */
async function bookAndGoPay(page: Page) {
  await page.goto("/cliente/marcar");
  await page.getByRole("radio", { name: new RegExp(fx.serviceName) }).click();
  await page.getByRole("radio", { name: fx.staffName }).click();
  await page
    .getByRole("radiogroup", { name: "Dia" })
    .getByRole("radio")
    .nth(4)
    .click();
  const hours = page.getByRole("radiogroup", { name: "Hora" });
  await hours.getByRole("radio").first().click();
  await expect(page.getByTestId("booking-pay-notice")).toContainText("35,00 €");
  await expect(page.getByTestId("booking-pay-notice")).toContainText(
    "15 minutos",
  );
  await page.getByRole("button", { name: "Marcar e pagar" }).click();
  await expect(page).toHaveURL(/\/cliente\/pagamentos\?pagar=a/);
  await expect(page.getByTestId("pay-total")).toHaveText("35,00 €");
  await expect(page.getByTestId("hold-until")).toContainText(
    /Pague até às \d{2}:\d{2}/,
  );
}

test("marcar online e pagar logo por MB WAY", async ({ page }) => {
  await signInClient(page);
  await bookAndGoPay(page);
  await page
    .getByRole("region", { name: "Por pagar" })
    .getByRole("button", { name: "Pagar 35,00 €" })
    .click();
  const how = page.getByRole("region", { name: "Como pagar" });
  // Para guardar a hora, só MB WAY (a referência Multibanco demora dias).
  await expect(how.getByText("Referência Multibanco")).toHaveCount(0);
  await expect(how).toContainText("Depois disso a hora fica livre");
  await how
    .getByRole("textbox", { name: "N.º de telemóvel MB WAY" })
    .fill("912 345 678");
  await how
    .getByRole("button", { name: "Enviar pedido para o MB WAY" })
    .click();
  const status = page.getByTestId("payment-status");
  await expect(status).toHaveAttribute("data-status", "pending");
  await page
    .getByRole("button", { name: "Simular pagamento recebido" })
    .click();
  await expect(status).toHaveAttribute("data-status", "paid");

  await page.goto("/cliente");
  const upcoming = page.getByRole("region", { name: "Próximas marcações" });
  await expect(upcoming.getByRole("listitem")).toHaveCount(1);
  await expect(page.getByTestId("hold-badge")).toHaveCount(0);
  await expect(page.getByTestId("pay-before")).toHaveCount(0);
});

test.describe("no telemóvel", () => {
  test.use({
    viewport: { width: 412, height: 839 },
    isMobile: true,
    hasTouch: true,
  });
  test("a marcação por pagar mostra até quando se pode pagar", async ({
    page,
  }) => {
    await signInClient(page);
    await bookAndGoPay(page);
    await page.goto("/cliente");
    await expect(page.getByTestId("hold-badge")).toContainText(
      /pague até às \d{2}:\d{2} ou a hora fica livre/,
    );
    await expect(page.getByTestId("pay-before")).toHaveText(
      "Pagar já · 35,00 €",
    );
  });
});
