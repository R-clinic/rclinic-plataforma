import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase)
  throw new Error("Testes das definições do site precisam do Supabase local.");
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

const sb = () =>
  createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );

let user: TestUser | undefined;
let suffix = "";
test.afterEach(async () => {
  const admin = sb();
  // As promoções guardam quem as criou: apagar antes do membro de teste.
  if (suffix)
    await admin.from("site_promotions").delete().like("title", `%${suffix}`);
  await admin
    .from("site_settings")
    .update({ phone_e164: null, opening_hours: null })
    .eq("id", true);
  if (user) await deleteTestUser(user);
  user = undefined;
});

test("o administrador muda os contactos, cria uma promoção e mostra-se na equipa", async ({
  page,
}) => {
  suffix = randomUUID().slice(0, 6);
  user = await signInAsNewStaff(page, "admin");
  await page.goto("/definicoes/site");

  const info = page.getByRole("region", { name: "Dados da clínica no site" });
  await info.getByRole("textbox", { name: "Telefone" }).fill("234 111 222");
  await info
    .getByRole("textbox", { name: "Horário", exact: true })
    .fill("Segunda a sexta: 8h–20h");
  await info.getByRole("button", { name: "Guardar dados" }).click();
  await expect(page.getByTestId("site-info-result")).toContainText("Guardado");

  const team = page.getByRole("region", { name: "Equipa no site" });
  const row = team.getByRole("listitem").filter({ hasText: user.name });
  await row.getByRole("checkbox").check();
  await row
    .getByRole("textbox", { name: `Função de ${user.name} no site` })
    .fill("Fisioterapeuta");
  await row.getByRole("button", { name: "Guardar" }).click();
  await expect(row.getByRole("status")).toHaveText("Guardado.");

  await page.goto("/definicoes/promocoes");
  const promos = page.getByRole("region", { name: "Promoções e novidades" });
  await promos.getByRole("button", { name: "Nova promoção" }).click();
  await promos
    .getByRole("textbox", { name: "Título" })
    .fill(`Avaliação ${suffix}`);
  await promos
    .getByRole("textbox", { name: "Texto (opcional)" })
    .fill("Primeira avaliação a preço reduzido.");
  await promos.getByRole("button", { name: "Criar promoção" }).click();
  await expect(
    promos.getByRole("listitem").filter({ hasText: `Avaliação ${suffix}` }),
  ).toContainText("No site agora");

  await page.goto("/");
  await expect(
    page.getByRole("region", { name: "Novidades e promoções" }),
  ).toContainText(`Avaliação ${suffix}`);
  await expect(
    page.getByRole("link", { name: "Ligar 234 111 222" }),
  ).toBeVisible();
  await expect(page.getByRole("region", { name: "A equipa" })).toContainText(
    user.name,
  );

  // Desligar: sai do site sem ser apagada.
  await page.goto("/definicoes/promocoes");
  const item = page
    .getByRole("region", { name: "Promoções e novidades" })
    .getByRole("listitem")
    .filter({ hasText: `Avaliação ${suffix}` });
  await item.getByRole("button", { name: "Desligar" }).click();
  await expect(item).toContainText("Desligada");
  await page.goto("/");
  await expect(page.getByText(`Avaliação ${suffix}`)).toHaveCount(0);
});

test("a receção não vê as definições do site", async ({ page }) => {
  user = await signInAsNewStaff(page, "reception");
  await page.goto("/definicoes/site");
  await expect(page.getByText(/Não tens (acesso|permissão)/)).toBeVisible();
});
