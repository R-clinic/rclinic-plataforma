import { expect, test } from "@playwright/test";
import {
  createAgendaFixture,
  openAppointment,
  showOnlyStaff,
  type AgendaFixture,
  agendaOptions,
} from "./helpers/agenda";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase) {
  throw new Error(
    "Testes da agenda precisam do Supabase local (variáveis em falta no CI).",
  );
}
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

let fx: AgendaFixture;
let user: TestUser | undefined;

test.beforeEach(async () => {
  fx = await createAgendaFixture();
});
test.afterEach(async () => {
  // Primeiro as marcações (referem quem as criou), depois o utilizador.
  await fx.cleanup();
  if (user) await deleteTestUser(user);
  user = undefined;
});

test("receção: vê o dia, abre a marcação e marca que o cliente chegou", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "reception");
  await page.goto(`/agenda?vista=dia&data=${fx.day}`);

  const column = page.getByRole("region", { name: fx.staffName });
  await expect(column).toBeVisible();
  const card = column.getByRole("button", {
    name: new RegExp(`10:00.*${fx.clientName}`),
  });
  await expect(card).toBeVisible();

  await card.click();
  await openAppointment(page);
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("heading", { name: fx.clientName }),
  ).toBeVisible();
  await expect(dialog.getByTestId("appt-status")).toHaveText("Confirmada");

  await dialog.getByRole("button", { name: "Chegou" }).click();
  await expect(dialog.getByTestId("appt-status")).toHaveText("Chegou");

  await dialog
    .getByLabel("Nota interna (só a equipa vê; nada clínico aqui)")
    .fill("Trazer exames");
  await dialog.getByRole("button", { name: "Guardar nota" }).click();
  await expect(dialog.getByText("Nota guardada.")).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(
    column.getByRole("button", { name: new RegExp(`10:00.*${fx.clientName}`) }),
  ).toContainText("✓");
});

test("menu rápido ao carregar numa marcação: estado, copiar, cancelar e ficha", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "reception");
  await page.goto(`/agenda?vista=dia&data=${fx.day}`);
  const card = page
    .getByRole("region", { name: fx.staffName })
    .getByRole("button", { name: new RegExp(`10:00.*${fx.clientName}`) });
  const menu = page.getByRole("menu", {
    name: `Marcação de ${fx.clientName}`,
  });

  // Chegou num clique, sem abrir a janela.
  await card.click();
  await expect(
    menu.getByRole("menuitem", { name: "Abrir marcação" }),
  ).toBeFocused();
  await menu.getByRole("menuitem", { name: "Chegou" }).click();
  await expect(menu).toBeHidden();
  await expect(card).toContainText("✓");

  // O estado atual fica marcado e não se escolhe outra vez; Escape fecha.
  await card.click();
  await expect(menu.getByRole("menuitem", { name: "Chegou" })).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();

  // Faltou.
  await card.click();
  await menu.getByRole("menuitem", { name: "Faltou" }).click();
  await expect(card).toContainText("✕");

  // Copiar: a marcação fica "na mão" para colar noutra hora.
  await card.click();
  await menu.getByRole("menuitem", { name: "Copiar" }).click();
  await expect(page.getByTestId("clipboard")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("clipboard")).toBeHidden();

  // Cancelar abre a janela já na confirmação (o foco fica no "Não").
  await card.click();
  await menu.getByRole("menuitem", { name: "Cancelar marcação…" }).click();
  const dialog = page.getByRole("dialog", { name: fx.clientName, exact: true });
  await expect(dialog.getByTestId("cancel-confirm")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Não" })).toBeFocused();
  await dialog.getByRole("button", { name: "Não" }).click();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();

  // Ver a ficha do cliente (a receção não tem a ficha clínica).
  await card.click();
  await expect(
    menu.getByRole("menuitem", { name: "Ficha clínica" }),
  ).toHaveCount(0);
  await menu.getByRole("menuitem", { name: "Ver ficha do cliente" }).click();
  await expect(page).toHaveURL(/\/clientes\/[0-9a-f-]{36}$/);
});

test("menu rápido: ficha clínica do utente num clique", async ({ page }) => {
  user = await signInAsNewStaff(page, "admin");
  await page.goto(`/agenda?vista=dia&data=${fx.day}`);
  await page
    .getByRole("region", { name: fx.staffName })
    .getByRole("button", { name: new RegExp(`10:00.*${fx.clientName}`) })
    .click();
  await page
    .getByRole("menu", { name: `Marcação de ${fx.clientName}` })
    .getByRole("menuitem", { name: "Ficha clínica" })
    .click();
  await expect(page).toHaveURL(
    /\/clientes\/[0-9a-f-]{36}\/clinica\?marcacao=[0-9a-f-]{36}$/,
  );
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    fx.clientName,
  );

  // Também em destaque na janela da marcação.
  await page.goto(`/agenda?vista=dia&data=${fx.day}`);
  await page
    .getByRole("region", { name: fx.staffName })
    .getByRole("button", { name: new RegExp(`10:00.*${fx.clientName}`) })
    .click();
  await page
    .getByRole("menu", { name: `Marcação de ${fx.clientName}` })
    .getByRole("menuitem", { name: "Abrir marcação" })
    .click();
  const dialog = page.getByRole("dialog", { name: fx.clientName, exact: true });
  await dialog
    .getByRole("link", { name: "Ficha clínica", exact: true })
    .click();
  await expect(page).toHaveURL(
    /\/clientes\/[0-9a-f-]{36}\/clinica\?marcacao=[0-9a-f-]{36}$/,
  );
});

test("receção: resumo ao passar o rato e linha da hora em todos os dias", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "Passar o rato é só no computador.");
  user = await signInAsNewStaff(page, "reception");
  await showOnlyStaff(page, fx.staffId);
  await page.goto(`/agenda?vista=semana&data=${fx.day}`);
  const card = page.getByRole("button", {
    name: new RegExp(`10:00.*${fx.clientName}`),
  });
  await card.hover();
  const tip = page.getByTestId("appointment-hover");
  await expect(tip).toBeVisible();
  await expect(tip).toContainText(fx.clientName);
  await expect(tip).toContainText(fx.clientPhone.slice(-6));
  await expect(tip).toContainText(`Serviço ${fx.suffix}`);
  await expect(tip).toContainText("Confirmada");
  await expect(tip).toContainText(fx.staffName);
  await expect(tip.getByTestId("hover-reminder")).toContainText("Lembrete:");
  await page.mouse.move(0, 0);
  await expect(tip).toBeHidden();

  // A linha da hora (quando a hora atual está na grelha) aparece em todos os dias,
  // mais forte só no dia de hoje.
  const lines = page.getByTestId("now-line");
  const n = await lines.count();
  if (n > 0) {
    expect(n).toBeGreaterThan(1);
    expect(
      await page.locator('[data-testid="now-line"][data-today="true"]').count(),
    ).toBeLessThanOrEqual(1);
  }
});

test("receção: cancelar liberta a hora (a marcação sai da agenda)", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "reception");
  await page.goto(`/agenda?vista=dia&data=${fx.day}`);
  const column = page.getByRole("region", { name: fx.staffName });
  await column
    .getByRole("button", { name: new RegExp(`14:00.*${fx.clientName}`) })
    .click();
  await openAppointment(page);
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByTestId("appt-status")).toHaveText("Por confirmar");
  await dialog.getByRole("button", { name: "Cancelar marcação" }).click();
  await dialog.getByRole("button", { name: "Sim, cancelar" }).click();
  await expect(dialog.getByText("Esta marcação está cancelada.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(
    column.getByRole("button", { name: new RegExp(`14:00.*${fx.clientName}`) }),
  ).toHaveCount(0);
});

test("vistas de semana e mês, intervalos e menu de colaboradores", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "reception");
  await showOnlyStaff(page, fx.staffId);
  await page.goto(`/agenda?vista=semana&data=${fx.day}`);
  await expect(
    page.getByRole("button", { name: new RegExp(`10:00.*${fx.clientName}`) }),
  ).toBeVisible();

  // Intervalo de 15 minutos mostra 10:15 na régua
  await agendaOptions(page);
  await page
    .getByRole("group", { name: "Intervalo" })
    .getByRole("button", { name: "15 min" })
    .click();
  await expect(page).toHaveURL(/intervalo=15/);
  await expect(page.getByText("10:15", { exact: true }).first()).toBeVisible();

  // Mês: etiqueta com o nome do profissional e o número de marcações
  await page
    .getByRole("group", { name: "Período" })
    .getByRole("button", { name: "Mês" })
    .click();
  await expect(page).toHaveURL(/vista=mes/);
  await expect(page.getByText(`${fx.staffName} 2`)).toBeVisible();

  // Voltar ao dia carregando no dia
  await page.getByText(`${fx.staffName} 2`).click();
  await expect(page).toHaveURL(new RegExp(`vista=dia.*data=${fx.day}`));

  // Menu de colaboradores: esconder e voltar a mostrar
  await expect(page.getByRole("region", { name: fx.staffName })).toBeVisible();
  await page.getByRole("button", { name: /Colaboradores/ }).click();
  await page
    .getByRole("checkbox", { name: new RegExp(fx.staffName) })
    .uncheck();
  await expect(page.getByRole("region", { name: fx.staffName })).toHaveCount(0);
  await page.getByRole("button", { name: "Mostrar todos" }).click();
  await expect(page.getByRole("region", { name: fx.staffName })).toBeVisible();
});

test("profissional: só vê a sua própria agenda", async ({ page }) => {
  user = await signInAsNewStaff(page, "clinician");
  await page.goto(`/agenda?vista=dia&data=${fx.day}`);
  await expect(page.getByTestId("agenda-title")).toBeVisible();
  await expect(page.getByRole("region", { name: fx.staffName })).toHaveCount(0);
  await expect(page.getByText(fx.clientName)).toHaveCount(0);
});

test("horas fora do horário ficam a cinzento", async ({ page }) => {
  await fx.setHours("09:00", "18:00");
  user = await signInAsNewStaff(page, "reception");
  await showOnlyStaff(page, fx.staffId);
  await page.goto(`/agenda?vista=dia&data=${fx.day}`);
  const col = page.getByTestId("grid-column").first();
  // 7:00–9:00 e 18:00–21:00 (as horas à vista podem alargar-se com outras marcações).
  await expect(col.getByTestId("off-hours")).toHaveCount(2);
  // Continua a poder carregar-se numa hora fora do horário.
  await expect(
    page.getByRole("button", { name: new RegExp(`10:00.*${fx.clientName}`) }),
  ).toBeVisible();
});

test("telemóvel: a agenda abre no dia; computador: na semana", async ({
  page,
  isMobile,
}) => {
  user = await signInAsNewStaff(page, "reception");
  await page.goto("/agenda");
  if (isMobile) {
    await expect(page).toHaveURL(/vista=dia/);
    // O menu ☰ fechado não deixa sombra na margem direita.
    await expect(page.getByRole("dialog", { name: "Menu" })).toBeHidden();
  } else {
    await page.waitForTimeout(500);
    await expect(page).not.toHaveURL(/vista=dia/);
  }
});
