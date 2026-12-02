import { expect, test, type Page } from "@playwright/test";
import { createAgendaFixture, type AgendaFixture } from "./helpers/agenda";
import { admin } from "./helpers/portal";
import { signInAsNewStaff } from "./helpers/session";
import { hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase) {
  throw new Error("Testes da ficha clínica precisam do Supabase local.");
}
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

// Registos clínicos nunca se apagam: no fim os dados de teste ficam desligados.
let fx: AgendaFixture;
let users: TestUser[] = [];
let authIds: string[] = [];
let clientId = "";

test.beforeEach(async () => {
  fx = await createAgendaFixture();
  const { data } = await admin()
    .from("clients")
    .select("id")
    .eq("full_name", fx.clientName)
    .single();
  clientId = data!.id;
});
test.afterEach(async () => {
  const sb = admin();
  for (const u of users) {
    if (u.staffId)
      await sb
        .from("staff_members")
        .update({ is_active: false })
        .eq("id", u.staffId);
    await sb.auth.admin.deleteUser(u.userId);
  }
  for (const id of authIds) await sb.auth.admin.deleteUser(id);
  users = [];
  authIds = [];
  await sb
    .from("staff_members")
    .update({ is_active: false })
    .eq("id", fx.staffId);
  await sb.from("clients").update({ is_active: false }).eq("id", clientId);
});

async function physioFollowing(page: Page) {
  const user = await signInAsNewStaff(page, "clinician");
  users.push(user);
  const sb = admin();
  await sb
    .from("staff_disciplines")
    .insert({ staff_id: user.staffId!, discipline_id: "physio" });
  // A especialidade liga-o a todos os serviços dela (também de outros testes):
  // fica só com o deste teste.
  await sb.from("staff_services").delete().eq("staff_id", user.staffId!);
  await sb
    .from("staff_services")
    .insert({ staff_id: user.staffId!, service_id: fx.serviceId });
  const { error } = await sb.from("appointments").insert({
    client_id: clientId,
    service_id: fx.serviceId,
    staff_id: user.staffId!,
    starts_at: new Date(`${fx.day}T16:00:00Z`).toISOString(),
    ends_at: new Date(`${fx.day}T16:45:00Z`).toISOString(),
    allow_outside_hours: true,
  });
  if (error) throw error;
  return user;
}

async function sessionWithVas(page: Page, vas: number) {
  await page.getByRole("button", { name: "Novo registo" }).click();
  const f = page.getByRole("form", { name: "Novo registo" });
  await f
    .getByRole("combobox", { name: "Tipo de registo" })
    .selectOption({ label: "Registo de sessão" });
  await f
    .getByRole("textbox", { name: "O que se fez na sessão" })
    .fill(`Sessão EVA ${vas}`);
  await f.getByRole("radio", { name: `EVA ${vas}` }).check({ force: true });
  await f.getByRole("button", { name: "Guardar registo" }).click();
  await expect(page.getByTestId("clinical-result")).toHaveText(
    "Registo guardado.",
  );
}

test("gráfico de evolução da dor e reavaliação com medidas em número", async ({
  page,
}) => {
  await physioFollowing(page);
  await page.goto(`/clientes/${clientId}/clinica`);
  await sessionWithVas(page, 7);
  await sessionWithVas(page, 3);

  const chart = page.getByRole("region", { name: /Evolução — Dor \(EVA\)/ });
  await expect(chart).toBeVisible();
  await chart.getByText("Ver em tabela").click();
  const table = chart.getByRole("table", { name: "Valores de Dor (EVA)" });
  await expect(table.getByRole("row")).toHaveCount(3);
  await expect(table).toContainText("7/10");
  await expect(table).toContainText("3/10");

  // Reavaliação com o modelo de medidas em número.
  await page.getByRole("button", { name: "Novo registo" }).click();
  const f = page.getByRole("form", { name: "Novo registo" });
  await f
    .getByRole("combobox", { name: "Tipo de registo" })
    .selectOption({ label: "Reavaliação" });
  await f
    .getByRole("combobox", { name: "Modelo de perguntas" })
    .selectOption({ label: "Reavaliação — Fisioterapia" });
  await f
    .getByRole("textbox", { name: "Amplitude do movimento principal (graus)" })
    .fill("92,5");
  await f.getByRole("button", { name: "Guardar registo" }).click();
  await expect(page.getByTestId("clinical-result")).toHaveText(
    "Registo guardado.",
  );
  await expect(page.getByRole("list", { name: "Registos" })).toContainText(
    "92,5 graus",
  );
});

test("plano de exercícios: o profissional cria, o utente vê no portal, terminar tira-o", async ({
  page,
  browser,
}) => {
  const sb = admin();
  await sb.from("portal_settings").update({ is_open: true }).eq("id", true);
  await physioFollowing(page);
  await page.goto(`/clientes/${clientId}/clinica`);

  await page.getByRole("button", { name: "Novo plano de exercícios" }).click();
  const f = page.getByRole("form", { name: "Novo plano de exercícios" });
  await f
    .getByRole("combobox", { name: "Acrescentar da biblioteca" })
    .selectOption({ label: "Ponte (glúteos)" });
  await f.getByRole("button", { name: "Acrescentar", exact: true }).click();
  await f.getByRole("textbox", { name: "Séries do exercício 1" }).fill("3");
  await f
    .getByRole("textbox", { name: "Repetições do exercício 1" })
    .fill("10");
  await f.getByRole("button", { name: "Exercício novo" }).click();
  await f
    .getByRole("textbox", { name: "Exercício", exact: true })
    .nth(1)
    .fill(`Marcha ${fx.suffix}`);
  await f.getByRole("checkbox", { name: /Guardar também/ }).uncheck();
  await f.getByRole("button", { name: "Criar plano" }).click();
  await expect(page.getByTestId("exercise-result")).toContainText(
    "Plano criado",
  );
  const plans = page.getByRole("list", { name: "Planos de exercícios" });
  await expect(plans).toContainText("Ponte (glúteos) — 3 × 10");

  // O utente entra no portal e vê os exercícios.
  const email = `exerc-${fx.suffix}@teste.pt`;
  const password = "ClienteTeste2026";
  const { data: u, error } = await sb.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error) throw error;
  authIds.push(u.user.id);
  await sb
    .from("clients")
    .update({ user_id: u.user.id, email })
    .eq("id", clientId);
  const ctx = await browser.newContext();
  const client = await ctx.newPage();
  await client.goto("/cliente/entrar");
  await client
    .getByRole("button", { name: "Prefiro entrar com palavra-passe" })
    .click();
  await client.getByRole("textbox", { name: "Email" }).fill(email);
  await client.locator("input[name=password]:visible").fill(password);
  await client.getByRole("button", { name: "Entrar", exact: true }).click();
  await client
    .getByRole("navigation", { name: "Área de cliente" })
    .getByRole("link", { name: "Exercícios" })
    .click();
  const plan = client.getByRole("region", { name: "Exercícios para casa" });
  await expect(plan).toContainText("Ponte (glúteos)");
  await expect(plan).toContainText("3 × 10");
  await expect(plan).toContainText(`Marcha ${fx.suffix}`);

  // Terminar: deixa de aparecer no portal.
  await plans.getByRole("button", { name: "Terminar plano" }).click();
  await expect(page.getByTestId("exercise-result")).toContainText(
    "Plano terminado",
  );
  await client.reload();
  await expect(client.getByText("Ainda não tem exercícios.")).toBeVisible();
  await ctx.close();
});
