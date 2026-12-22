import { expect, test } from "@playwright/test";
import { admin } from "./helpers/portal";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase) {
  throw new Error("Testes das margens precisam do Supabase local.");
}
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

let user: TestUser | undefined;
let pro: string | undefined;
let svc: string | undefined;

test.afterEach(async () => {
  const sb = admin();
  // Os custos guardam quem os registou e não se apagam: desativa-se em vez de apagar.
  for (const id of [user?.staffId, pro])
    if (id)
      await sb.from("staff_members").update({ is_active: false }).eq("id", id);
  if (user) await sb.auth.admin.deleteUser(user.userId);
  if (svc) await sb.from("services").update({ is_active: false }).eq("id", svc);
  user = undefined;
  pro = undefined;
  svc = undefined;
});

test("administrador define o custo de um profissional e vê a margem", async ({
  page,
}) => {
  const sb = admin();
  // Mês antigo ao acaso: as consultas são da clínica toda e não se apagam.
  const n = Math.floor(Math.random() * 12 * 18);
  const m = `${2000 + Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, "0")}`;
  const name = `Margem ${Date.now().toString(36)}`;
  const { data: s } = await sb
    .from("staff_members")
    .insert({
      full_name: name,
      display_name: name,
      email: `${name.replace(" ", "").toLowerCase()}@teste.pt`,
      role_id: "clinician",
    })
    .select("id")
    .single();
  pro = s!.id;
  const { data: c } = await sb
    .from("clients")
    .insert({ full_name: "Cliente Margens" })
    .select("id")
    .single();
  // Serviço próprio sem sala (as salas ocupam-se e o mês é partilhado por outros testes).
  const { data: sv } = await sb
    .from("services")
    .insert({
      discipline_id: "physio",
      name: `Fisio ${name}`,
      duration_min: 60,
      price_cents: 4000,
    })
    .select("id")
    .single();
  const service = (svc = sv!.id);
  await sb
    .from("staff_services")
    .insert({ staff_id: pro, service_id: service });
  // Duas consultas realizadas a 40 € e uma falta (não conta).
  const appts = await sb.from("appointments").insert(
    (
      [
        ["10", "completed"],
        ["11", "arrived"],
        ["12", "no_show"],
      ] as const
    ).map(([d, status]) => ({
      client_id: c!.id,
      service_id: service,
      staff_id: pro,
      starts_at: `${m}-${d}T10:00:00Z`,
      ends_at: `${m}-${d}T11:00:00Z`,
      price_cents: 4000,
      status,
      source: "staff" as const,
      allow_outside_hours: true,
      allow_overlap: true,
    })),
  );
  expect(appts.error).toBeNull();

  user = await signInAsNewStaff(page, "admin");
  await page.goto(`/relatorios/margens?periodo=mes&data=${m}-01`);
  const row = page
    .getByTestId("margins-staff")
    .getByRole("row")
    .filter({ hasText: name });
  await expect(row).toContainText("sem custo registado");
  await expect(row).toContainText("80,00 €");
  await expect(page.getByTestId("margins-missing")).toContainText(name);

  // Prestador: 15 € por sessão a partir desse mês → 2 sessões = 30 €, margem 50 €.
  const costs = page.getByTestId("staff-costs");
  await costs.getByRole("button", { name: `Definir custo de ${name}` }).click();
  await costs.getByLabel("Tipo").selectOption("per_session");
  await costs.getByLabel(`Valor do custo de ${name}`).fill("15");
  await costs.getByLabel(`Mês do custo de ${name}`).fill(m);
  await costs.getByRole("button", { name: "Guardar custo" }).click();
  await expect(costs.getByText("Custo guardado.")).toBeVisible();
  await expect(row).toContainText("30,00 €");
  await expect(row).toContainText("50,00 €");
  await expect(row).not.toContainText("sem custo registado");
  await expect(
    page.getByTestId("staff-cost-row").filter({ hasText: name }),
  ).toContainText("15,00 € /sessão");

  const csv = await page.request.get(
    `/relatorios/margens/csv?periodo=mes&data=${m}-01`,
  );
  expect(csv.status()).toBe(200);
  expect(await csv.text()).toContain(
    `"${name}";80,00;30,00;50,00;62,5;2,0;40,00`,
  );

  // Parar o custo nesse mês (deixa de aparecer em aberto).
  await costs.getByRole("button", { name: `Parar custo de ${name}` }).click();
  await costs.getByLabel(`Último mês do custo de ${name}`).fill(m);
  await costs.getByRole("button", { name: "Confirmar" }).click();
  await expect(costs.getByText("Custo parado.")).toBeVisible();
});

test("administrador define uma comissão e vê o total do mês", async ({
  page,
}) => {
  const sb = admin();
  const n = Math.floor(Math.random() * 12 * 18);
  const m = `${2000 + Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, "0")}`;
  const name = `Comissao ${Date.now().toString(36)}`;
  const { data: s } = await sb
    .from("staff_members")
    .insert({
      full_name: name,
      display_name: name,
      email: `${name.replace(" ", "").toLowerCase()}@teste.pt`,
      role_id: "clinician",
    })
    .select("id")
    .single();
  pro = s!.id;
  const { data: c } = await sb
    .from("clients")
    .insert({ full_name: "Cliente Comissões" })
    .select("id")
    .single();
  const { data: sv } = await sb
    .from("services")
    .insert({
      discipline_id: "physio",
      name: `Fisio ${name}`,
      duration_min: 60,
      price_cents: 4000,
    })
    .select("id")
    .single();
  const service = (svc = sv!.id);
  await sb
    .from("staff_services")
    .insert({ staff_id: pro, service_id: service });
  // Duas consultas feitas a 40 € (nenhuma paga) e uma falta (não conta).
  const appts = await sb.from("appointments").insert(
    (
      [
        ["10", "completed"],
        ["11", "arrived"],
        ["12", "no_show"],
      ] as const
    ).map(([d, status]) => ({
      client_id: c!.id,
      service_id: service,
      staff_id: pro,
      starts_at: `${m}-${d}T10:00:00Z`,
      ends_at: `${m}-${d}T11:00:00Z`,
      price_cents: 4000,
      status,
      source: "staff" as const,
      allow_outside_hours: true,
      allow_overlap: true,
    })),
  );
  expect(appts.error).toBeNull();

  user = await signInAsNewStaff(page, "admin");
  await page.goto(`/relatorios/margens?periodo=mes&data=${m}-01`);
  const table = page.getByTestId("commissions");
  await expect(table.getByText(name)).toHaveCount(0);

  // 40 % de 80 € (mesmo por pagar) = 32 €.
  const costs = page.getByTestId("staff-costs");
  await costs.getByRole("button", { name: `Definir custo de ${name}` }).click();
  await costs.getByLabel("Tipo").selectOption("percent");
  await expect(costs.getByTestId("commission-hint")).toBeVisible();
  await costs.getByLabel(`Valor do custo de ${name}`).fill("40");
  await costs.getByLabel(`Mês do custo de ${name}`).fill(m);
  await costs.getByRole("button", { name: "Guardar custo" }).click();
  await expect(costs.getByText("Custo guardado.")).toBeVisible();

  const row = table.getByRole("row").filter({ hasText: name });
  await expect(row).toContainText("80,00 €");
  await expect(row).toContainText("40 %");
  await expect(row).toContainText("32,00 €");
  await expect(
    page
      .getByTestId("margins-staff")
      .getByRole("row")
      .filter({ hasText: name }),
  ).toContainText("48,00 €");
  await expect(
    page.getByTestId("staff-cost-row").filter({ hasText: name }),
  ).toContainText("40 % das consultas");

  const csv = await page.request.get(
    `/relatorios/margens/csv?periodo=mes&data=${m}-01`,
  );
  expect(await csv.text()).toContain(`"${name}";${m};2;80,00;40,00;32,00`);

  // Mais de 100 % não se aceita.
  await costs.getByRole("button", { name: `Mudar custo de ${name}` }).click();
  await costs.getByLabel(`Valor do custo de ${name}`).fill("120");
  await costs.getByRole("button", { name: "Guardar custo" }).click();
  await expect(
    costs.getByText("A comissão vai de 0,01 % a 100 %."),
  ).toBeVisible();
});

test("a receção não vê as margens", async ({ page }) => {
  const rec = await signInAsNewStaff(page, "reception");
  await page.goto("/relatorios/margens");
  await expect(
    page.getByText("As margens são só para o administrador."),
  ).toBeVisible();
  await deleteTestUser(rec);
});
