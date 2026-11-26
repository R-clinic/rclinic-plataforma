import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { createAgendaFixture, type AgendaFixture } from "./helpers/agenda";
import { signInAsNewStaff } from "./helpers/session";
import {
  deleteTestUser,
  hasSupabase,
  latestEmailHtml,
  type TestUser,
} from "./helpers/supabase";

if (process.env.CI && !hasSupabase) {
  throw new Error("Testes das definições precisam do Supabase local.");
}
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

const sb = () =>
  createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    {
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );

let fx: AgendaFixture;
let user: TestUser | undefined;
let invitedEmail: string | undefined;

test.beforeEach(async () => {
  fx = await createAgendaFixture();
});
test.afterEach(async () => {
  if (invitedEmail) {
    const admin = sb();
    await admin.from("staff_members").delete().eq("email", invitedEmail);
    const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
    const u = data.users.find((x) => x.email === invitedEmail);
    if (u) await admin.auth.admin.deleteUser(u.id);
    invitedEmail = undefined;
  }
  await fx.cleanup();
  if (user) await deleteTestUser(user);
  user = undefined;
});

const box = (page: import("@playwright/test").Page, name: string) =>
  page.getByRole("textbox", { name, exact: true });

test("adicionar pessoa, enviar convite e a pessoa define a palavra-passe", async ({
  page,
  browser,
  baseURL,
}) => {
  user = await signInAsNewStaff(page, "admin");
  await page.getByRole("link", { name: "Definições" }).click();
  await expect(
    page.getByRole("heading", { name: "Equipa", level: 2 }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Adicionar pessoa" }).click();

  const suffix = randomUUID().slice(0, 6);
  invitedEmail = `convite-${suffix}@teste.pt`;
  await box(page, "Nome completo").fill(`Joana Maria Silva ${suffix}`);
  await box(page, "Email").fill(invitedEmail);
  await page
    .getByRole("combobox", { name: "Perfil" })
    .selectOption("clinician");
  await page.getByRole("checkbox", { name: "Fisioterapia" }).check();
  await page.getByRole("button", { name: "Adicionar" }).click();

  await expect(
    page.getByRole("heading", { name: `Joana Maria Silva ${suffix}` }),
  ).toBeVisible();
  await expect(page.getByTestId("account-state")).toContainText(
    "Ainda não tem conta",
  );
  await page.getByRole("button", { name: "Enviar convite" }).click();
  await expect(page.getByTestId("invite-result")).toContainText(
    `Enviámos um email para ${invitedEmail}`,
  );

  // Nome curto preenchido sozinho; aparece na lista com "Com conta"
  await page.getByRole("link", { name: "← Equipa" }).click();
  const row = page
    .getByRole("list", { name: "Membros da equipa" })
    .getByRole("link", {
      name: new RegExp(`Joana ${suffix}`),
    });
  await expect(row).toContainText("Com conta");

  // A pessoa convidada abre o email noutro navegador
  const html = await latestEmailHtml(invitedEmail);
  const href = html.match(/href="([^"]*\/auth\/confirm[^"]*)"/)?.[1];
  expect(href, "link no email").toBeTruthy();
  const link = new URL(href!.replace(/&amp;/g, "&"));
  const ctx = await browser.newContext();
  const guest = await ctx.newPage();
  await guest.goto(`${baseURL}${link.pathname}${link.search}`);
  await expect(guest).toHaveURL(/\/definir-palavra-passe$/);
  const pw = "ConviteAceite2026";
  await guest.getByLabel("Nova palavra-passe").fill(pw);
  await guest.getByLabel("Repetir a palavra-passe").fill(pw);
  await guest.getByRole("button", { name: "Guardar palavra-passe" }).click();
  await expect(guest).toHaveURL(/\/agenda$/);
  await ctx.close();
});

test("link do email padrão do Supabase (#access_token) também funciona", async ({
  page,
}) => {
  // Simula o email padrão do Supabase alojado (plano gratuito): o token vem depois do "#".
  const suffix = randomUUID().slice(0, 6);
  invitedEmail = `padrao-${suffix}@teste.pt`;
  const admin = sb();
  await admin.from("staff_members").insert({
    full_name: `Padrão ${suffix}`,
    display_name: `Padrão ${suffix}`,
    email: invitedEmail,
    role_id: "reception",
  });
  const { data, error } = await admin.auth.admin.generateLink({
    type: "invite",
    email: invitedEmail,
    options: { redirectTo: "http://localhost:3100/auth/confirm" },
  });
  expect(error).toBeNull();
  await admin.rpc("link_staff_account", {
    p_staff_id: (
      await admin
        .from("staff_members")
        .select("id")
        .eq("email", invitedEmail)
        .single()
    ).data!.id,
  });
  await page.goto(data.properties!.action_link);
  await expect(page).toHaveURL(/\/definir-palavra-passe$/);
  await expect(page.getByText(`Conta de Padrão ${suffix}`)).toBeVisible();
});

test("horário, ausências, serviços e permissões de um profissional", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "admin");
  await page.goto(`/definicoes/equipa/${fx.staffId}`);
  await expect(page.getByRole("heading", { name: fx.staffName })).toBeVisible();

  // Horário: segunda 09–13 e 14–19, copiar para terça–sexta
  const monday = page.getByRole("listitem", { name: "Segunda" });
  await monday
    .getByRole("button", { name: "Tirar Segunda, período 1" })
    .click();
  await monday
    .getByRole("button", { name: "Acrescentar período a Segunda" })
    .click();
  await monday
    .getByRole("button", { name: "Acrescentar período a Segunda" })
    .click();
  await page.getByLabel("Segunda, início do período 2").fill("14:00");
  await page.getByLabel("Segunda, fim do período 2").fill("19:00");
  await page
    .getByRole("button", { name: "Copiar segunda para terça–sexta" })
    .click();
  for (const d of ["Sábado", "Domingo"])
    await page
      .getByRole("listitem", { name: d })
      .getByRole("button", { name: `Tirar ${d}, período 1` })
      .click();
  await expect(page.getByText("Total: 45 h por semana")).toBeVisible();
  await page.getByRole("button", { name: "Guardar horário" }).click();
  await expect(page.getByTestId("hours-result")).toHaveText(
    "Horário guardado.",
  );

  // Sobreposição recusada com mensagem clara
  await page.getByLabel("Sexta, início do período 2").fill("12:00");
  await page.getByRole("button", { name: "Guardar horário" }).click();
  await expect(page.getByTestId("hours-result")).toHaveText(
    "Sexta: os períodos sobrepõem-se.",
  );

  // Ausência por cima de marcações existentes → aviso
  const off = page.getByRole("region", { name: "Ausências" });
  await off.getByLabel("De").fill(fx.day);
  await off.getByLabel("Até").fill(fx.day);
  await off.getByLabel("Motivo").fill("Formação");
  await off.getByRole("button", { name: "Marcar ausência" }).click();
  await expect(page.getByTestId("timeoff-result")).toHaveText(
    "Já há marcações nesse período. Muda-as ou cancela-as primeiro.",
  );
  // Num dia livre, fica marcada
  await off.getByLabel("De").fill("2030-08-05");
  await off.getByLabel("Até").fill("2030-08-09");
  await off.getByLabel("Motivo").fill("Férias");
  await off.getByRole("button", { name: "Marcar ausência" }).click();
  await expect(page.getByTestId("timeoff-result")).toHaveText(
    "Ausência marcada.",
  );
  await expect(
    off.getByRole("list", { name: "Ausências marcadas" }),
  ).toContainText("Férias · segunda, 05/08/2030 a sexta, 09/08/2030");

  // Salas preferidas
  const svc = page.getByRole("region", { name: "Serviços e salas" });
  await expect(
    svc.getByRole("checkbox", { name: `Serviço ${fx.suffix}` }),
  ).toBeChecked();
  await svc
    .getByRole("combobox", { name: "Sala a acrescentar" })
    .selectOption({ label: "Gabinete 3" });
  await svc.getByRole("button", { name: "Acrescentar" }).click();
  await svc
    .getByRole("combobox", { name: "Sala a acrescentar" })
    .selectOption({ label: "Gabinete 1" });
  await svc.getByRole("button", { name: "Acrescentar" }).click();
  await svc.getByRole("button", { name: "Subir Gabinete 1" }).click();
  await svc.getByRole("button", { name: "Guardar serviços e salas" }).click();
  await expect(page.getByTestId("services-result")).toHaveText(
    "Serviços e salas guardados.",
  );

  // Permissões: dar "ver a agenda de todos"
  const perms = page.getByRole("region", { name: "Permissões" });
  await perms
    .getByRole("combobox", { name: "Ver a agenda de todos os profissionais" })
    .selectOption("grant");
  await perms.getByRole("button", { name: "Guardar permissões" }).click();
  await expect(page.getByTestId("perms-result")).toHaveText(
    "Permissões guardadas.",
  );

  // Depois de recarregar, tudo ficou gravado
  await page.reload();
  await expect(page.getByLabel("Quinta, fim do período 2")).toHaveValue(
    "19:00",
  );
  await expect(
    page
      .getByRole("region", { name: "Serviços e salas" })
      .getByRole("list", { name: "Salas preferidas" }),
  ).toHaveText(/1\.Gabinete 1.*2\.Gabinete 3/);
  await expect(
    page
      .getByRole("region", { name: "Permissões" })
      .getByRole("combobox", {
        name: "Ver a agenda de todos os profissionais",
      }),
  ).toHaveValue("grant");
});

test("receção não vê as definições", async ({ page }) => {
  user = await signInAsNewStaff(page, "reception");
  await expect(page.getByRole("link", { name: "Definições" })).toHaveCount(0);
  await page.goto("/definicoes/equipa");
  await expect(page.getByText("Não tens acesso às definições.")).toBeVisible();
});
