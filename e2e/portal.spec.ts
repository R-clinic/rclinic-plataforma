import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import {
  admin,
  createPortalFixture,
  deleteClientAccount,
  type PortalFixture,
} from "./helpers/portal";
import {
  createTestUser,
  deleteTestUser,
  hasSupabase,
  latestEmailHtml,
} from "./helpers/supabase";
import { signInAsNewStaff } from "./helpers/session";

if (process.env.CI && !hasSupabase) {
  throw new Error("Testes do portal precisam do Supabase local.");
}
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

let fx: PortalFixture;
let emails: string[] = [];

test.beforeEach(async () => {
  fx = await createPortalFixture();
  emails = [];
});
test.afterEach(async () => {
  for (const e of emails) await deleteClientAccount(e);
  await fx.cleanup();
});

const box = (page: Page, name: string) =>
  page.getByRole("textbox", { name, exact: true });

/** Cliente com conta confirmada e ficha criada; entra no portal. */
async function signInClient(page: Page) {
  const email = `cliente-${randomUUID().slice(0, 8)}@teste.pt`;
  const password = "ClienteTeste2026";
  emails.push(email);
  const sb = admin();
  const { error } = await sb.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      full_name: `Cliente ${fx.suffix}`,
      phone: "+351912000111",
      birth_date: "1990-01-01",
    },
  });
  if (error) throw error;
  await page.goto("/cliente/entrar");
  await page
    .getByRole("button", { name: "Prefiro entrar com palavra-passe" })
    .click();
  await box(page, "Email").fill(email);
  await page.locator("input[name=password]:visible").fill(password);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Falta só um passo" }),
  ).toBeVisible();
  await expect(box(page, "Nome completo")).toHaveValue(`Cliente ${fx.suffix}`);
  await page.getByRole("button", { name: "Continuar", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Olá, Cliente" }),
  ).toBeVisible();
  return email;
}

async function pickSlot(page: Page, dayIndex: number) {
  await page
    .getByRole("radiogroup", { name: "Dia" })
    .getByRole("radio")
    .nth(dayIndex)
    .click();
  const hours = page.getByRole("radiogroup", { name: "Hora" });
  await expect(hours.getByRole("radio").first()).toBeVisible();
  const first = hours.getByRole("radio").first();
  const label = (await first.textContent())!.trim();
  await first.click();
  return label;
}

test("criar conta: confirmar o email e concluir a ficha", async ({
  page,
  baseURL,
}) => {
  const email = `novo-${randomUUID().slice(0, 8)}@teste.pt`;
  emails.push(email);
  await page.goto("/");
  await page
    .getByRole("link", { name: "Área de cliente", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Prefiro entrar com palavra-passe" })
    .click();
  await page.getByRole("link", { name: "Criar conta" }).click();

  await box(page, "Nome completo").fill(`Maria Nova ${fx.suffix}`);
  await box(page, "Email").fill(email);
  await page.getByRole("textbox", { name: "Telemóvel" }).fill("913 000 222");
  await page.locator("input[name=birthDate]:visible").fill("2015-03-03");
  await page.locator("input[name=password]:visible").fill("NovaConta2026x");
  await page.locator("input[name=confirm]:visible").fill("NovaConta2026x");
  await page.getByRole("button", { name: "Criar conta" }).click();
  await expect(
    page.getByText("É preciso ter pelo menos 16 anos para criar conta."),
  ).toBeVisible();
  await expect(
    page.getByText("Tens de ler e aceitar a informação sobre os teus dados."),
  ).toBeVisible();

  // O que foi escrito mantém-se; só as palavras-passe se escrevem outra vez.
  await expect(box(page, "Nome completo")).toHaveValue(
    `Maria Nova ${fx.suffix}`,
  );
  await page.locator("input[name=birthDate]:visible").fill("1992-03-03");
  await page.locator("input[name=password]:visible").fill("NovaConta2026x");
  await page.locator("input[name=confirm]:visible").fill("NovaConta2026x");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Criar conta" }).click();
  await expect(page.getByRole("status")).toContainText(
    `Enviámos um email para ${email}`,
  );

  const html = await latestEmailHtml(email);
  // O link do email (modelo em PT) abre a app em /auth/confirm, que confirma e entra.
  const href = html.match(/href="([^"]*\/auth\/confirm[^"]*)"/)?.[1];
  expect(href, "link de confirmação no email").toBeTruthy();
  const link = new URL(href!.replace(/&amp;/g, "&"));
  await page.goto(`${baseURL}${link.pathname}${link.search}`);
  await expect(page).toHaveURL(new RegExp(`^${baseURL}/cliente$`));
  await expect(
    page.getByRole("heading", { name: "Falta só um passo" }),
  ).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Telemóvel" })).toHaveValue(
    "+351913000222",
  );
  await page.getByRole("button", { name: "Continuar", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Olá, Maria" })).toBeVisible();
  await expect(page.getByText("Não tens marcações futuras.")).toBeVisible();
});

test("marcar, mudar de hora e cancelar", async ({ page }) => {
  await signInClient(page);
  await page.getByRole("link", { name: "Marcar", exact: true }).first().click();
  await page.getByRole("radio", { name: new RegExp(fx.serviceName) }).click();
  await page.getByRole("radio", { name: fx.staffName }).click();
  const time = await pickSlot(page, 3);
  await expect(page.getByText(/Confirmar marcação/)).toBeVisible();
  await page.getByRole("button", { name: "Confirmar marcação" }).click();
  await expect(page.getByRole("status")).toContainText("Marcação feita!");

  await page.getByRole("link", { name: "Ver as minhas marcações" }).click();
  const upcoming = page.getByRole("region", { name: "Próximas marcações" });
  await expect(upcoming.getByRole("listitem")).toHaveCount(1);
  await expect(upcoming).toContainText(`${fx.serviceName} · ${fx.staffName}`);
  await expect(upcoming).toContainText(time);

  // Mudar de hora (outro dia)
  await upcoming.getByRole("link", { name: "Mudar de hora" }).click();
  await expect(
    page.getByRole("heading", { name: "Mudar de hora" }),
  ).toBeVisible();
  await pickSlot(page, 5);
  await page.getByRole("button", { name: "Confirmar a nova hora" }).click();
  await expect(page.getByRole("status")).toContainText("Marcação mudada.");

  // Cancelar
  await page.getByRole("link", { name: "Ver as minhas marcações" }).click();
  await page
    .getByRole("region", { name: "Próximas marcações" })
    .getByRole("button", { name: "Cancelar" })
    .click();
  await page.getByRole("button", { name: "Sim, cancelar" }).click();
  await expect(page.getByText("Não tens marcações futuras.")).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Anteriores e canceladas" }),
  ).toContainText("Cancelada");

  // Na agenda da equipa a marcação aparece como cancelada e "marcada online"
  const { data } = await admin()
    .from("appointments")
    .select("source, status")
    .eq("staff_id", fx.staffId);
  expect(data).toEqual([{ source: "portal", status: "cancelled_on_time" }]);
});

test("menos de 12 h antes: só pela receção", async ({ page }) => {
  const email = await signInClient(page);
  const sb = admin();
  const { data: client } = await sb
    .from("clients")
    .select("id")
    .eq("email", email)
    .single();
  const start = new Date(Date.now() + 5 * 3600_000);
  await sb.from("appointments").insert({
    client_id: client!.id,
    service_id: fx.serviceId,
    staff_id: fx.staffId,
    starts_at: start.toISOString(),
    ends_at: new Date(start.getTime() + 45 * 60_000).toISOString(),
    status: "confirmed",
    allow_outside_hours: true,
  });
  await page.reload();
  const upcoming = page.getByRole("region", { name: "Próximas marcações" });
  await expect(upcoming).toContainText(
    "Faltam menos de 12 horas: para mudar ou cancelar, liga para a clínica.",
  );
  await expect(upcoming.getByRole("button", { name: "Cancelar" })).toHaveCount(
    0,
  );
});

test("conta da equipa não entra na área de cliente", async ({ page }) => {
  const staff = await createTestUser("reception");
  try {
    await page.goto("/cliente/entrar");
    await page
      .getByRole("button", { name: "Prefiro entrar com palavra-passe" })
      .click();
    await box(page, "Email").fill(staff.email);
    await page.locator("input[name=password]:visible").fill(staff.password);
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await expect(page.getByTestId("form-error")).toHaveText(
      "Esta conta é da equipa: entra pela área da equipa.",
    );
  } finally {
    await deleteTestUser(staff);
  }
});

test("pedido que precisa de confirmação aparece à receção", async ({
  page,
  browser,
}) => {
  await admin()
    .from("services")
    .update({ requires_confirmation: true })
    .eq("id", fx.serviceId);
  await signInClient(page);
  await page.goto("/cliente/marcar");
  await page.getByRole("radio", { name: new RegExp(fx.serviceName) }).click();
  await page.getByRole("radio", { name: fx.staffName }).click();
  await pickSlot(page, 2);
  await expect(
    page.getByText("A clínica confirma esta marcação antes de ficar fechada."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Confirmar marcação" }).click();
  await expect(page.getByRole("status")).toContainText(
    "Pedido enviado: a clínica vai confirmar.",
  );
  await page.getByRole("link", { name: "Ver as minhas marcações" }).click();
  await expect(
    page.getByRole("region", { name: "Próximas marcações" }),
  ).toContainText("Por confirmar pela clínica");

  // A receção vê o aviso na agenda e as regras do portal nas Definições.
  const ctx = await browser.newContext();
  const staffPage = await ctx.newPage();
  const staff = await signInAsNewStaff(staffPage, "admin");
  try {
    await expect(staffPage.getByTestId("pending-online")).toContainText(
      "marcaç",
    );
    await staffPage.goto("/definicoes/portal");
    await expect(
      staffPage.getByRole("checkbox", { name: /Marcações online abertas/ }),
    ).toBeChecked();
    await expect(
      staffPage.getByRole("textbox", { name: "Cancelar ou mudar até" }),
    ).toHaveValue("12");
    await staffPage.getByRole("button", { name: "Guardar" }).click();
    await expect(staffPage.getByTestId("portal-result")).toHaveText(
      "Guardado. As marcações online estão abertas.",
    );
  } finally {
    await ctx.close();
    await deleteTestUser(staff);
  }
});
