import { expect, test } from "@playwright/test";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase)
  throw new Error("Testes do site precisam do Supabase local.");
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

// Navegador «normal»: o dos testes diz «HeadlessChrome» e conta como robô.
const PHONE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

let user: TestUser | undefined;
test.afterEach(async () => {
  if (user) await deleteTestUser(user);
  user = undefined;
});

test("visitas ao site: contam sem cookies e aparecem em Relatórios → Site", async ({
  page,
  browser,
  baseURL,
}) => {
  const ctx = await browser.newContext({ baseURL, userAgent: PHONE_UA });
  const site = await ctx.newPage();
  const sent = site.waitForResponse(
    (r) => r.url().endsWith("/api/visita") && r.status() === 204,
  );
  await site.goto("/especialidades/fisioterapia");
  await sent;
  // Sem cookies no aparelho de quem visita.
  expect(await ctx.cookies()).toEqual([]);
  const book = site.waitForRequest((r) => r.url().endsWith("/api/visita"));
  await site.getByTestId("specialty-book").click();
  await book;
  await ctx.close();

  user = await signInAsNewStaff(page, "admin");
  await page.goto("/relatorios/site");
  const row = page
    .getByTestId("visits-pages")
    .getByRole("row")
    .filter({ hasText: "Fisioterapia" });
  await expect(row).toBeVisible();
  await expect(row.getByRole("cell").nth(1)).not.toHaveText("0");
  await expect(row.getByRole("cell").nth(2)).not.toHaveText("0");
});
