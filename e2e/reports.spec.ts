import { expect, test } from "@playwright/test";
import { createAgendaFixture, type AgendaFixture } from "./helpers/agenda";
import { admin } from "./helpers/portal";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";
import { mainNav } from "./helpers/nav";

if (process.env.CI && !hasSupabase) {
  throw new Error("Testes dos relatórios precisam do Supabase local.");
}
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

test("administrador vê o dia por profissional e descarrega o Excel", async ({
  page,
}) => {
  // Uma consulta realizada (40 €) e uma falta.
  const sb = admin();
  const { data: appts } = await sb
    .from("appointments")
    .select("id, starts_at")
    .eq("staff_id", fx.staffId)
    .order("starts_at");
  await sb
    .from("appointments")
    .update({ status: "completed", price_cents: 4000 })
    .eq("id", appts![0].id);
  await sb
    .from("appointments")
    .update({ status: "no_show", price_cents: 4000 })
    .eq("id", appts![1].id);

  user = await signInAsNewStaff(page, "admin");
  await (await mainNav(page)).getByRole("link", { name: "Relatórios" }).click();
  await expect(page.getByRole("heading", { name: "Relatórios" })).toBeVisible();
  await page.goto(`/relatorios?periodo=dia&data=${fx.day}`);

  const row = page
    .getByRole("table", { name: "Por profissional" })
    .getByRole("row", { name: new RegExp(fx.staffName) });
  // Realizadas 1 · 0,8 h · faltas 1 · … · 40,00 €
  await expect(row.getByRole("cell").nth(1)).toHaveText("1");
  await expect(row.getByRole("cell").nth(3)).toHaveText("1");
  await expect(row).toContainText("40,00");
  // Compara com o dia anterior (sem atividade: sem percentagem nas consultas).
  await expect(page.getByTestId("report-compare")).toContainText(
    "Em comparação com",
  );

  const res = await page.request.get(
    `/relatorios/csv?periodo=dia&data=${fx.day}`,
  );
  expect(res.status()).toBe(200);
  expect(await res.text()).toContain(fx.staffName);

  // Mudar para a semana mantém o dia de referência.
  await page.getByRole("link", { name: "Semana" }).click();
  await expect(page.getByTestId("report-label")).toContainText("Semana de");
});

test("a receção não vê os relatórios", async ({ page }) => {
  user = await signInAsNewStaff(page, "reception");
  await expect(
    (await mainNav(page)).getByRole("link", { name: "Relatórios" }),
  ).toHaveCount(0);
  await page.goto("/relatorios");
  await expect(
    page.getByText("Os relatórios são só para o administrador."),
  ).toBeVisible();
  const res = await page.request.get("/relatorios/csv");
  expect(res.status()).toBe(403);
});
