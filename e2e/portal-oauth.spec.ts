import { expect, test } from "@playwright/test";
import { admin } from "./helpers/portal";
import { hasSupabase } from "./helpers/supabase";

/** «Continuar com Google» na área de cliente (o fornecedor em si não é testado). */
if (process.env.CI && !hasSupabase) {
  throw new Error("Testes do portal precisam do Supabase local.");
}
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

test("com o portal aberto, «Continuar com Google» segue para o Supabase", async ({
  page,
}) => {
  await admin()
    .from("portal_settings")
    .update({ is_open: true })
    .eq("id", true);
  await page.goto("/cliente/entrar");
  const google = page.getByRole("button", { name: "Continuar com Google" });
  await expect(google).toBeVisible();
  await google.click();
  // Vai para o Supabase (que, localmente, responde que o Google não está ligado).
  await page.waitForURL(/\/auth\/v1\/authorize/);
  const url = new URL(page.url());
  expect(url.searchParams.get("provider")).toBe("google");
  expect(url.searchParams.get("redirect_to")).toContain(
    "/auth/confirm?next=/cliente&via=oauth",
  );

  await page.goto("/cliente/criar-conta");
  await expect(
    page.getByRole("button", { name: "Continuar com Google" }),
  ).toBeVisible();
});

test("conta da equipa recusada mostra o aviso", async ({ page }) => {
  await page.goto("/cliente/entrar?erro=equipa");
  await expect(page.getByText("Esta conta é da equipa")).toBeVisible();
});
