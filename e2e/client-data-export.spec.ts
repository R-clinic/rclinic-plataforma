import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { admin } from "./helpers/portal";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase) {
  throw new Error("Testes da exportação precisam do Supabase local.");
}
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

// Exportar os dados de um cliente: o gerente descarrega o ficheiro; a receção não tem o botão.
let user: TestUser | undefined;
let clientId = "";

test.afterEach(async () => {
  if (user) await deleteTestUser(user);
  if (clientId)
    await admin()
      .from("clients")
      .update({ is_active: false })
      .eq("id", clientId);
  user = undefined;
  clientId = "";
});

test("o gerente exporta os dados de um cliente", async ({ page }, info) => {
  const name = `Exporta ${info.project.name} ${Math.random().toString(36).slice(2, 8)}`;
  const { data: c } = await admin()
    .from("clients")
    .insert({
      full_name: name,
      email: "exporta@teste.pt",
      agenda_note: "nota interna",
    })
    .select("id")
    .single();
  clientId = c!.id;
  user = await signInAsNewStaff(page, "manager");

  await page.goto(`/clientes/${clientId}`);
  await page.getByTestId("client-more").locator("summary").click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByTestId("client-data-export").click(),
  ]);
  expect(download.suggestedFilename()).toMatch(
    /^Rclinic-dados-cliente-\d{4}-\d{2}-\d{2}\.json$/,
  );
  const data = JSON.parse(await readFile((await download.path())!, "utf8"));
  expect(data.ficha.full_name).toBe(name);
  expect(data.ficha.email).toBe("exporta@teste.pt");
  expect(data.ficha.agenda_note).toBeUndefined();
  expect(Array.isArray(data.marcacoes)).toBe(true);
});

test("a receção não exporta", async ({ page }) => {
  const { data: c } = await admin()
    .from("clients")
    .insert({
      full_name: `Exporta rec ${Math.random().toString(36).slice(2, 8)}`,
    })
    .select("id")
    .single();
  clientId = c!.id;
  user = await signInAsNewStaff(page, "reception");
  await page.goto(`/clientes/${clientId}`);
  await expect(page.getByTestId("client-data-export")).toHaveCount(0);
  const res = await page.request.get(`/clientes/${clientId}/dados`);
  expect(res.status()).toBe(403);
});
