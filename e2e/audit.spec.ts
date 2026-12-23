import { expect, test } from "@playwright/test";
import { admin } from "./helpers/portal";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase) {
  throw new Error("Testes da auditoria precisam do Supabase local.");
}
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

// Registo de auditoria: o administrador vê quem abriu e mudou uma ficha; a receção não entra.
let user: TestUser | undefined;

test.afterEach(async () => {
  if (user) await deleteTestUser(user);
  user = undefined;
});

test("o administrador vê quem abriu e mudou a ficha de um cliente", async ({
  page,
}, info) => {
  const name = `Auditada ${info.project.name} ${Date.now().toString(36)}`;
  const { data: client } = await admin()
    .from("clients")
    .insert({ full_name: name })
    .select("id")
    .single();
  user = await signInAsNewStaff(page, "admin");

  // Abrir a ficha fica registado; depois, «Mais» → «Quem abriu ou mudou esta ficha».
  await page.goto(`/clientes/${client!.id}`);
  await expect(page.getByRole("heading", { name })).toBeVisible();
  await page.getByTestId("client-more").locator("summary").click();
  await page.getByTestId("client-audit").click();

  await expect(
    page.getByRole("heading", { name: "Registo de auditoria" }),
  ).toBeVisible();
  await expect(page.getByTestId("audit-client-filter")).toContainText(name);
  const rows = page.getByTestId("audit-row");
  // A ficha foi criada (pela plataforma, nos testes) e aberta pelo administrador.
  await expect(
    rows
      .filter({ hasText: user.name })
      .filter({ hasText: "abriu Ficha do cliente" }),
  ).toHaveCount(1);
  await expect(rows.filter({ hasText: "criou Ficha do cliente" })).toHaveCount(
    1,
  );

  // Só as consultas.
  await page
    .getByRole("combobox", { name: "Mostrar" })
    .selectOption("consultas");
  await page.getByRole("button", { name: "Ver" }).click();
  await expect(page).toHaveURL(/tipo=consultas/);
  await expect(rows.filter({ hasText: "criou" })).toHaveCount(0);
  await expect(rows.first()).toHaveAttribute("data-action", "VIEW");

  // Exportar para o Excel.
  const csv = await page.request.get(
    (await page.getByTestId("audit-export").getAttribute("href"))!,
  );
  expect(csv.status()).toBe(200);
  expect(await csv.text()).toContain("Quando;Quem;Ação;O quê;Cliente");
});

test("o gerente não vê o registo de auditoria", async ({ page }) => {
  user = await signInAsNewStaff(page, "manager");
  await page.goto("/definicoes/auditoria");
  await expect(
    page.getByText("O registo de auditoria é só para o administrador."),
  ).toBeVisible();
  const csv = await page.request.get("/definicoes/auditoria/exportar");
  expect(csv.status()).toBe(403);
});
