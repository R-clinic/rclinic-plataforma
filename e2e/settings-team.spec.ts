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
import { mainNav } from "./helpers/nav";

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
  await (await mainNav(page)).getByRole("link", { name: "Definições" }).click();
  // Início das definições: lista compacta por assuntos, com pesquisa.
  await expect(
    page.getByRole("heading", { name: "Preços e faturação", level: 2 }),
  ).toBeVisible();
  await page
    .getByRole("searchbox", { name: "Procurar definição" })
    .fill("acessos");
  await expect(
    page.getByRole("link", { name: /Serviços e especialidades/ }),
  ).toHaveCount(0);
  await page.getByRole("link", { name: /Equipa e acessos/ }).click();
  await expect(
    page.getByRole("heading", { name: "Equipa", level: 2 }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Adicionar pessoa" }).click();

  const suffix = randomUUID().slice(0, 6);
  invitedEmail = `convite-${suffix}@teste.pt`;
  await box(page, "Nome completo").fill(`Joana Maria Silva ${suffix}`);
  await box(page, "Email").fill(invitedEmail);
  await page
    .getByRole("combobox", { name: "Nível de acesso" })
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
    .getByRole("table", { name: "Membros da equipa" })
    .getByRole("row", {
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
  await expect(guest).toHaveURL(/\/agenda(\?vista=dia)?$/);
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

  // Acessos: dar "ver a agenda de todos" e tirar "ver o telefone e o email"
  const perms = page.getByRole("region", { name: "Acessos" });
  await perms.getByRole("checkbox", { name: /Ver a agenda de todos/ }).check();
  await perms
    .getByRole("checkbox", { name: /Ver o telefone e o email/ })
    .uncheck();
  await expect(perms.getByText("dado só a esta pessoa")).toBeVisible();
  await expect(perms.getByText("tirado só a esta pessoa")).toBeVisible();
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
  const after = page.getByRole("region", { name: "Acessos" });
  await expect(
    after.getByRole("checkbox", { name: /Ver a agenda de todos/ }),
  ).toBeChecked();
  await expect(
    after.getByRole("checkbox", { name: /Ver o telefone e o email/ }),
  ).not.toBeChecked();
});

test("receção não vê as definições", async ({ page }) => {
  user = await signInAsNewStaff(page, "reception");
  await expect(
    (await mainNav(page)).getByRole("link", { name: "Definições" }),
  ).toHaveCount(0);
  await page.goto("/definicoes/equipa");
  await expect(page.getByText("Não tens acesso às definições.")).toBeVisible();
});

test("lista da equipa: nível de acesso, agenda própria e marcações online gravam logo", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "admin");
  await page.goto("/definicoes/equipa");
  const row = page
    .getByRole("table", { name: "Membros da equipa" })
    .getByRole("row", { name: new RegExp(fx.staffName) });
  await row
    .getByRole("combobox", { name: `Nível de acesso de ${fx.staffName}` })
    .selectOption({ label: "Profissional — não vê contactos" });
  await expect(row.getByTestId("team-row-result")).toHaveText("Guardado.");
  await row
    .getByRole("checkbox", { name: `Marcações online de ${fx.staffName}` })
    .uncheck();
  await expect(row.getByTestId("team-row-result")).toHaveText("Guardado.");
  await row
    .getByRole("textbox", { name: `Ordem na agenda de ${fx.staffName}` })
    .fill("7");
  await row
    .getByRole("textbox", { name: `Ordem na agenda de ${fx.staffName}` })
    .press("Enter");
  await expect(row.getByTestId("team-row-result")).toHaveText("Guardado.");

  const { data } = await sb()
    .from("staff_members")
    .select("role_id, has_agenda, online_booking, agenda_sort")
    .eq("id", fx.staffId)
    .single();
  expect(data).toEqual({
    role_id: "clinician_no_contacts",
    has_agenda: true,
    online_booking: false,
    agenda_sort: 7,
  });

  // Sem agenda própria: deixa de ter coluna na agenda.
  await row
    .getByRole("checkbox", { name: `Agenda própria de ${fx.staffName}` })
    .uncheck();
  await expect(row.getByTestId("team-row-result")).toHaveText("Guardado.");
  await page.goto(`/agenda?vista=dia&data=${fx.day}`);
  await expect(page.getByRole("region", { name: fx.staffName })).toHaveCount(0);
});

test("profissional que não vê contactos: a ficha esconde o telefone", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "clinician_no_contacts");
  const { data: c } = await sb()
    .from("clients")
    .select("id")
    .eq("full_name", fx.clientName)
    .single();
  await page.goto(`/clientes/${c!.id}`);
  await expect(
    page.getByRole("heading", { name: fx.clientName }),
  ).toBeVisible();
  await expect(page.getByText("Sem acesso")).toBeVisible();
  await expect(page.getByText(fx.clientPhone.slice(-3))).toHaveCount(0);
});

test("gerente: vê as definições por áreas, mas não a equipa", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "manager");
  await (await mainNav(page)).getByRole("link", { name: "Definições" }).click();
  await expect(
    page.getByRole("link", { name: /Serviços e especialidades/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Equipa e acessos/ }),
  ).toHaveCount(0);
  // O que ainda não existe aparece com a fase em que chega.
  await expect(page.getByText("Packs")).toBeVisible();
  await page.getByRole("link", { name: /Salas e gabinetes/ }).click();
  const nav = page.getByRole("navigation", { name: "Definições" });
  await expect(nav.getByRole("link", { name: "Encerramentos" })).toBeVisible();
  await nav.getByRole("link", { name: "← Todas as definições" }).click();
  await expect(
    page.getByRole("heading", { name: "Clientes online", level: 2 }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Pilates", level: 2 }),
  ).toBeVisible();
});
