import { expect, test } from "@playwright/test";
import { admin } from "./helpers/portal";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase) {
  throw new Error("Testes do arranque precisam do Supabase local.");
}
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

// «Pronto para arrancar?»: lista do que falta, passos à mão e erros da plataforma.
let user: TestUser | undefined;

test.afterEach(async () => {
  if (user) await deleteTestUser(user);
  user = undefined;
});

test("mostra o que falta, marca um passo e lista um erro do navegador", async ({
  page,
}, info) => {
  // Cada projeto (computador/telemóvel) usa o seu passo, para não se atropelarem.
  const key = info.project.name === "telemovel" ? "trial_hr" : "trial_pilates";
  await admin().from("launch_tasks").delete().eq("key", key);
  user = await signInAsNewStaff(page, "admin");

  // Um erro do navegador, com dados que nunca podem ficar guardados.
  const marker = `Teste${info.project.name}${Date.now().toString(36).replace(/\d/g, "")}`;
  const res = await page.request.post("/api/erros", {
    headers: { origin: new URL(page.url()).origin },
    data: {
      path: "/clientes/3f2a1b4c-1111-2222-3333-444455556666?q=Ana",
      name: "TypeError",
      message: `${marker} falhou para "Maria Silva" (maria@mail.pt) 912345678`,
    },
  });
  expect(res.status()).toBe(204);
  // Sem a origem do próprio site, recusa.
  const bad = await page.request.post("/api/erros", {
    headers: { origin: "https://exemplo.com" },
    data: { path: "/", message: "x" },
  });
  expect(bad.status()).toBe(403);

  await page.goto("/definicoes");
  await page.getByRole("link", { name: /Pronto para arrancar/ }).click();
  await expect(
    page.getByRole("heading", { name: "Pronto para arrancar?" }),
  ).toBeVisible();
  await expect(page.getByTestId("launch-progress")).toContainText(
    /\d+ de \d+ passos prontos/,
  );
  // Sem chaves locais: emails e Moloni em modo de teste; 2.º fator desligado.
  await expect(page.getByTestId("launch-email")).toHaveAttribute(
    "data-state",
    "test",
  );
  await expect(page.getByTestId("launch-moloni")).toHaveAttribute(
    "data-state",
    "test",
  );
  await expect(page.getByTestId("launch-mfa")).toHaveAttribute(
    "data-state",
    "todo",
  );

  // Marcar à mão e desfazer.
  const row = page.getByTestId(`launch-${key}`);
  await expect(row).toHaveAttribute("data-state", "todo");
  await row.getByRole("button", { name: "Feito" }).click();
  await expect(row).toHaveAttribute("data-state", "ok");
  await page.reload();
  await expect(page.getByTestId(`launch-${key}`)).toHaveAttribute(
    "data-state",
    "ok",
  );
  await page
    .getByTestId(`launch-${key}`)
    .getByRole("button", { name: "Desfazer" })
    .click();
  await expect(page.getByTestId(`launch-${key}`)).toHaveAttribute(
    "data-state",
    "todo",
  );

  // O erro aparece só com o sítio e o tipo, sem nome, email, telefone nem id.
  const errorRow = page.getByTestId("app-error").filter({ hasText: marker });
  await expect(errorRow).toContainText("/clientes/[id]");
  await expect(errorRow).toContainText("TypeError");
  await expect(errorRow).not.toContainText("Maria");
  await expect(errorRow).not.toContainText("maria@mail.pt");
  await expect(errorRow).not.toContainText("912345678");
  await expect(errorRow).not.toContainText("3f2a1b4c");
});

test("quem não é administrador não vê a página", async ({ page }) => {
  user = await signInAsNewStaff(page, "manager");
  await page.goto("/definicoes/arranque");
  await expect(page.getByText(/Não tens (permissão|acesso)/)).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Pronto para arrancar?" }),
  ).toHaveCount(0);
});
