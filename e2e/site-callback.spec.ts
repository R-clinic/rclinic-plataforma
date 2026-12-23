import { randomInt, randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { admin } from "./helpers/portal";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase)
  throw new Error("Testes do site precisam do Supabase local.");
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

let user: TestUser | undefined;
let phone = "";
test.afterEach(async () => {
  // Dados de teste: no uso normal apagam-se sozinhos; aqui pela chave secreta.
  if (phone)
    await admin().from("callback_requests").delete().eq("phone_e164", phone);
  if (user) await deleteTestUser(user);
  user = undefined;
  phone = "";
});

test("«Ligamos-lhe»: o visitante pede e a receção vê no «Hoje»", async ({
  page,
  browser,
  baseURL,
}) => {
  const digits = `91${randomInt(1000000, 9999999)}`;
  phone = `+351${digits}`;
  const name = `Visitante ${randomUUID().slice(0, 6)}`;

  const ctx = await browser.newContext({ baseURL });
  const site = await ctx.newPage();
  await site.goto("/especialidades/fisioterapia");
  const form = site.getByTestId("callback-form");
  await form.scrollIntoViewIfNeeded();
  await form.getByRole("textbox", { name: "Nome" }).fill(name);
  await form.getByRole("textbox", { name: "Telemóvel" }).fill(digits);
  await form.getByText("À tarde").click();
  // Sem autorização não envia.
  await form.getByRole("button", { name: "Peço que me liguem" }).click();
  await expect(form.getByRole("alert")).toContainText("autoriza o contacto");
  await form.getByRole("checkbox").check();
  await form.getByRole("button", { name: "Peço que me liguem" }).click();
  await expect(site.getByTestId("callback-done")).toContainText(
    "Vamos ligar-lhe",
  );

  // O mesmo telemóvel outra vez: já está pedido.
  await site.goto("/contactos");
  const again = site.getByTestId("callback-form");
  await again.getByRole("textbox", { name: "Nome" }).fill(name);
  await again.getByRole("textbox", { name: "Telemóvel" }).fill(digits);
  await again.getByRole("checkbox").check();
  await again.getByRole("button", { name: "Peço que me liguem" }).click();
  await expect(again.getByRole("alert")).toContainText("Já recebemos");
  await ctx.close();

  user = await signInAsNewStaff(page, "reception");
  await page.goto("/hoje");
  const row = page.getByTestId("callback-row").filter({ hasText: name });
  await expect(row).toContainText("À tarde · Fisioterapia");
  await row.getByTestId("callback-no_answer").click();
  await expect(row).toContainText("1 tentativa sem resposta");
  await row.getByTestId("callback-booked").click();
  await expect(
    page.getByTestId("callback-row").filter({ hasText: name }),
  ).toHaveCount(0);
});
