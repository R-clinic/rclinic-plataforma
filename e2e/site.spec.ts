import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { mainNav } from "./helpers/nav";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase)
  throw new Error("Testes do site precisam do Supabase local.");
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

const admin = () =>
  createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );

let user: TestUser | undefined;
let suffix = "";
test.afterEach(async () => {
  if (suffix)
    await admin().from("site_promotions").delete().like("title", `%${suffix}`);
  if (user) await deleteTestUser(user);
  user = undefined;
});

// O site fica em cache: as promoções criam-se pela página (que atualiza a cache),
// como faz o Rodrigo.
test("o site mostra só as promoções em vigor e as páginas principais", async ({
  page,
}) => {
  suffix = randomUUID().slice(0, 6);
  user = await signInAsNewStaff(page, "admin");
  await page.goto("/definicoes/promocoes");
  const promos = page.getByRole("region", { name: "Promoções e novidades" });
  const create = async (title: string, start: string, end: string) => {
    await promos.getByRole("button", { name: "Nova promoção" }).click();
    await promos.getByRole("textbox", { name: "Título" }).fill(title);
    await promos.getByLabel("Aparece a partir de").fill(start);
    if (end) await promos.getByLabel("Até (inclusive, opcional)").fill(end);
    await promos.getByRole("button", { name: "Criar promoção" }).click();
    await expect(
      promos.getByRole("listitem").filter({ hasText: title }),
    ).toBeVisible();
  };
  const today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "Europe/Lisbon",
  });
  await create(`Promo ${suffix}`, today, "2099-12-31");
  await create(`Futura ${suffix}`, "2099-01-01", "");

  await page.goto("/");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Fisioterapia e Pilates em Vagos",
    }),
  ).toBeVisible();
  const region = page.getByRole("region", { name: "Novidades e promoções" });
  await expect(region).toContainText(`Promo ${suffix}`);
  await expect(region).toContainText("Até 31 de dezembro");
  await expect(region).not.toContainText(`Futura ${suffix}`);
  await expect(
    page.getByRole("region", { name: "Especialidades" }).getByRole("listitem"),
  ).toHaveCount(5);
  await expect(
    page.getByRole("link", { name: "Marcar online" }).first(),
  ).toHaveAttribute("href", /\/cliente$/);

  await (await mainNav(page)).getByRole("link", { name: "Pilates" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Pilates em grupos pequenos" }),
  ).toBeVisible();
  await (await mainNav(page)).getByRole("link", { name: "Contactos" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Contactos" }),
  ).toBeVisible();
});

test("telemóvel: o site tem o menu ☰ com as páginas, «Marcar online» e «Área da equipa»", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "só no telemóvel");
  await page.goto("/");
  // A barra fica numa linha: logótipo, «Marcar online» e ☰.
  const bar = await page.getByRole("banner").boundingBox();
  expect(bar!.height).toBeLessThanOrEqual(72);
  await expect(page.getByRole("navigation", { name: "Principal" })).toHaveCount(
    0,
  );

  await page.getByTestId("mobile-menu").click();
  const drawer = page.getByRole("dialog", { name: "Menu" });
  await expect(
    drawer.getByRole("link", { name: "Marcar online" }),
  ).toBeVisible();
  await expect(
    drawer.getByRole("link", { name: "Área da equipa" }),
  ).toHaveAttribute("href", /\/entrar$/);
  await drawer.getByRole("link", { name: "Pilates" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Pilates em grupos pequenos" }),
  ).toBeVisible();
  await expect(drawer).toBeHidden();
});
