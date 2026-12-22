import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import {
  createAgendaFixture,
  lisbon,
  type AgendaFixture,
} from "./helpers/agenda";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";

/**
 * Melhorias das maquetas (dez. 2026): procurar cliente no topo, menu ☰ no
 * telemóvel, «Nova marcação» na ficha do cliente e «+N» na semana.
 */
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

let fx: AgendaFixture;
let user: TestUser | undefined;

test.beforeEach(async () => {
  fx = await createAgendaFixture();
});
test.afterEach(async () => {
  await fx.cleanup();
  if (user) await deleteTestUser(user);
  user = undefined;
});

async function searchBox(page: Page) {
  const lupa = page.getByTestId("mobile-search");
  if (await lupa.isVisible()) await lupa.click();
  return page.getByTestId("client-search").filter({ visible: true });
}

test("procurar cliente no topo (nome ou telemóvel) abre a ficha", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "reception");
  await page.goto("/agenda");

  let box = await searchBox(page);
  await box.fill(fx.clientName);
  const results = page
    .getByTestId("client-search-results")
    .filter({ visible: true });
  const hit = results.getByRole("option", { name: new RegExp(fx.clientName) });
  await expect(hit).toContainText(/Ativo|Potencial/);
  await hit.click();
  await expect(page).toHaveURL(new RegExp(`/clientes/${fx.clientId}`));
  await expect(
    page.getByRole("heading", { name: fx.clientName }),
  ).toBeVisible();

  // Pelo telemóvel; Enter sem escolher → lista de Clientes com a pesquisa.
  box = await searchBox(page);
  await box.fill(fx.clientPhone);
  await expect(
    results.getByRole("option", { name: new RegExp(fx.clientName) }),
  ).toBeVisible();
  await box.press("Enter");
  await expect(page).toHaveURL(/\/clientes\?q=/);
});

test("menu ☰ no telemóvel: desliza com o nome, as páginas e «Sair»", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "só no telemóvel");
  user = await signInAsNewStaff(page, "reception");
  await page.goto("/agenda");
  // A barra é fina: a agenda começa logo em cima.
  const bar = await page.getByRole("banner").boundingBox();
  expect(bar!.height).toBeLessThanOrEqual(64);

  await page.getByTestId("mobile-menu").click();
  const drawer = page.getByRole("dialog", { name: "Menu" });
  await expect(drawer).toContainText(user.name);
  await expect(drawer.getByRole("button", { name: "Sair" })).toBeVisible();
  await drawer.getByRole("link", { name: "Clientes" }).click();
  await expect(page).toHaveURL(/\/clientes$/);
  await expect(drawer).toBeHidden();
});

test("o logótipo da área da equipa volta ao site da clínica", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "reception");
  await page.goto("/agenda");
  // Localmente site e agenda partilham o endereço: o logótipo abre a página inicial do site.
  const logo = page.getByTestId("staff-logo").filter({ visible: true });
  await expect(logo).toHaveAttribute("href", "/");
  await expect(logo).toHaveAccessibleName("Rclinic — site da clínica");
  await logo.click();
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Fisioterapia e Pilates em Vagos",
    }),
  ).toBeVisible();
});

test("ficha do cliente: «Nova marcação» abre a agenda com o cliente escolhido", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "reception");
  await page.goto(`/clientes/${fx.clientId}`);
  // Só os campos preenchidos; os vazios abrem-se à parte.
  await expect(page.getByTestId("empty-fields")).toContainText(
    "Mostrar campos vazios",
  );
  await expect(page.getByTestId("client-status")).toHaveText(/Ativo|Potencial/);

  // Pode estar em «Mais» (ficha com marcação / fora da lista de espera).
  if (!(await page.getByTestId("client-new-booking").isVisible()))
    await page.getByTestId("client-more").locator("summary").click();
  await page.getByTestId("client-new-booking").click();
  await expect(page.getByTestId("booking-for-client")).toContainText(
    fx.clientName,
  );
  await page.goto(
    `/agenda?vista=dia&data=${fx.day}&intervalo=30&cliente=${fx.clientId}`,
  );
  const grid = page
    .getByRole("region", { name: fx.staffName })
    .getByTestId("grid-column");
  await page.locator("[data-ready=true]").first().waitFor();
  await grid.evaluate((el) =>
    el.scrollIntoView({ block: "nearest", inline: "center" }),
  );
  const px = Number(await grid.getAttribute("data-slot-px"));
  // 08:00 (07:00 é o topo; 30 min = px).
  await grid.click({ position: { x: 20, y: 2 * px + 5 } });
  const dialog = page.getByRole("dialog", { name: "Nova marcação" });
  await expect(dialog.getByTestId("picked-client")).toHaveText(fx.clientName);
});

test("semana com muitas marcações à mesma hora: «+N» abre a lista", async ({
  page,
}) => {
  const sb = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const names = ["A", "B", "C", "D", "E"].map((l) => `${fx.clientName} ${l}`);
  const { data: clients, error } = await sb
    .from("clients")
    .insert(names.map((full_name) => ({ full_name })))
    .select("id, full_name");
  if (error) throw error;
  const { error: e2 } = await sb.from("appointments").insert(
    clients.map((c) => ({
      client_id: c.id,
      service_id: fx.serviceId,
      staff_id: fx.staffId,
      starts_at: lisbon(fx.day, "17:00"),
      ends_at: lisbon(fx.day, "17:45"),
      status: "confirmed" as const,
      allow_overlap: true,
      allow_outside_hours: true,
    })),
  );
  if (e2) throw e2;

  user = await signInAsNewStaff(page, "reception");
  await page.goto(`/agenda?vista=semana&data=${fx.day}`);
  await page.locator("[data-ready=true]").first().waitFor();
  // Outros testes podem ter marcações na mesma semana: procura o «+N» com as nossas.
  const buttons = page.getByTestId("more-appointments");
  await expect(buttons.first()).toBeVisible();
  const menu = page.getByTestId("more-menu");
  let n = 0;
  for (const b of await buttons.all()) {
    await b.click();
    if ((await menu.textContent())?.includes(fx.clientName)) {
      n = Number((await b.textContent())!.replace("+", ""));
      break;
    }
    await page.keyboard.press("Escape");
  }
  expect(n).toBeGreaterThanOrEqual(2);
  await expect(menu.getByRole("menuitem")).toHaveCount(n);
  await menu.getByRole("menuitem").first().click();
  await expect(
    page.getByRole("menuitem", { name: "Abrir marcação" }),
  ).toBeVisible();
});
