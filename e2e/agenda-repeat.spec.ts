import { expect, test, type Page } from "@playwright/test";
import {
  createAgendaFixture,
  openAppointment,
  slotAction,
  type AgendaFixture,
} from "./helpers/agenda";
import { admin } from "./helpers/portal";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase)
  throw new Error("Testes da agenda precisam do Supabase local.");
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

const plusDays = (d: string, n: number) => {
  const [y, m, dd] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, dd + n)).toISOString().slice(0, 10);
};
const column = (page: Page) => page.getByRole("region", { name: fx.staffName });

async function newBooking(page: Page, time: string) {
  await page.getByRole("button", { name: "Nova marcação" }).click();
  const dialog = page.getByRole("dialog", { name: "Nova marcação" });
  await dialog
    .getByRole("textbox", { name: "Procurar cliente" })
    .fill(fx.clientName);
  await dialog.getByRole("button", { name: new RegExp(fx.clientName) }).click();
  await dialog
    .getByRole("combobox", { name: "Serviço" })
    .selectOption(fx.serviceId);
  await dialog
    .getByRole("combobox", { name: "Profissional" })
    .selectOption(fx.staffId);
  await dialog.getByLabel("Dia").fill(fx.day);
  await dialog.getByLabel("Hora de início").fill(time);
  return dialog;
}

async function series() {
  const { data } = await admin()
    .from("appointments")
    .select("series_id, status, starts_at")
    .eq("staff_id", fx.staffId)
    .not("series_id", "is", null)
    .order("starts_at");
  return data ?? [];
}

/** Altura (px) de cada linha de 30 min: muda com o tamanho do ecrã. */
async function slotPx(grid: import("@playwright/test").Locator) {
  // Espera que a agenda meça o ecrã (a altura só fica certa depois disso).
  await grid.page().locator("[data-ready=true]").first().waitFor();
  return Number(await grid.first().getAttribute("data-slot-px"));
}

test("repetir todas as semanas e cancelar esta e as seguintes", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "reception");
  await page.goto(`/agenda?vista=dia&data=${fx.day}`);
  const dialog = await newBooking(page, "12:00");
  await dialog.getByRole("checkbox", { name: "Repetir" }).check();
  await dialog
    .getByRole("combobox", { name: "Frequência" })
    .selectOption("weekly");
  await dialog.getByLabel("Até").fill(plusDays(fx.day, 21));
  await expect(dialog.getByTestId("series-summary")).toContainText(
    "4 marcações",
  );
  await dialog.getByRole("button", { name: "Marcar 4 sessões" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();

  const s = await series();
  expect(s).toHaveLength(4);
  expect(new Set(s.map((x) => x.series_id)).size).toBe(1);

  await column(page)
    .getByRole("button", { name: new RegExp(`12:00.*${fx.clientName}`) })
    .click();
  await openAppointment(page);
  const appt = page.getByRole("dialog");
  await appt.getByRole("button", { name: "Cancelar marcação" }).click();
  await appt.getByRole("button", { name: "Esta e as seguintes" }).click();
  await expect(appt).toContainText("Canceladas 4 marcações desta série.");
  expect((await series()).every((x) => x.status === "cancelled_on_time")).toBe(
    true,
  );
});

test("repetir: os dias ocupados ficam numa lista", async ({ page }) => {
  // Daqui a uma semana, às 12:00, o profissional já está ocupado.
  const busyDay = plusDays(fx.day, 7);
  const { data: client } = await admin()
    .from("clients")
    .select("id")
    .eq("full_name", fx.clientName)
    .single();
  await admin()
    .from("appointments")
    .insert({
      client_id: client!.id,
      service_id: fx.serviceId,
      staff_id: fx.staffId,
      starts_at: new Date(`${busyDay}T12:00:00Z`).toISOString(),
      ends_at: new Date(`${busyDay}T13:30:00Z`).toISOString(),
      status: "confirmed",
    });
  user = await signInAsNewStaff(page, "reception");
  await page.goto(`/agenda?vista=dia&data=${fx.day}`);
  const dialog = await newBooking(page, "12:00");
  await dialog.getByRole("checkbox", { name: "Repetir" }).check();
  await dialog.getByLabel("Até").fill(plusDays(fx.day, 14));
  await dialog.getByRole("button", { name: "Marcar 3 sessões" }).click();
  const result = dialog.getByTestId("series-result");
  await expect(result).toContainText("Ficaram marcadas 2 sessões.");
  await expect(
    result
      .getByRole("list", { name: "Dias que não deu" })
      .getByRole("listitem"),
  ).toHaveCount(1);
  await result.getByRole("button", { name: "Fechar" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("copiar e colar (várias vezes) e cortar e colar", async ({ page }) => {
  user = await signInAsNewStaff(page, "reception");
  await page.goto(`/agenda?vista=dia&data=${fx.day}&intervalo=30`);
  const grid = column(page).getByTestId("grid-column");

  // Copiar a das 10:00 e colar às 08:00 (30 min = 28 px; 07:00 é o topo).
  await column(page)
    .getByRole("button", { name: new RegExp(`10:00.*${fx.clientName}`) })
    .click();
  await openAppointment(page);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Copiar" })
    .click();
  await expect(page.getByTestId("clipboard")).toContainText("Copiada");
  await grid.click({ position: { x: 20, y: 2 * (await slotPx(grid)) + 5 } });
  await slotAction(page, "Colar aqui");
  const paste = page.getByRole("dialog", { name: "Colar marcação" });
  await expect(paste.getByTestId("picked-client")).toHaveText(fx.clientName);
  await expect(paste.getByLabel("Hora de início")).toHaveValue("08:00");
  await paste.getByRole("button", { name: "Marcar" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(
    column(page).getByRole("button", {
      name: new RegExp(`08:00.*${fx.clientName}`),
    }),
  ).toBeVisible();
  // Continua copiada: pode colar outra vez.
  await expect(page.getByTestId("clipboard")).toBeVisible();
  await page
    .getByTestId("clipboard")
    .getByRole("button", { name: "Terminar" })
    .click();
  await expect(page.getByTestId("clipboard")).toBeHidden();

  // Cortar a das 14:00 e colar às 07:00.
  await column(page)
    .getByRole("button", { name: new RegExp(`14:00.*${fx.clientName}`) })
    .click();
  await openAppointment(page);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Cortar" })
    .click();
  await grid.click({ position: { x: 20, y: 5 } });
  await slotAction(page, "Colar aqui");
  const move = page.getByRole("dialog", { name: "Mudar marcação" });
  await expect(move.getByLabel("Hora de início")).toHaveValue("07:00");
  await move.getByRole("button", { name: "Guardar novo horário" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(
    column(page).getByRole("button", {
      name: new RegExp(`07:00.*${fx.clientName}`),
    }),
  ).toBeVisible();
  await expect(
    column(page).getByRole("button", {
      name: new RegExp(`14:00.*${fx.clientName}`),
    }),
  ).toHaveCount(0);
  await expect(page.getByTestId("clipboard")).toBeHidden();
});

test("arrastar uma marcação abre a mudança de hora", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "Arrastar é só no computador.");
  user = await signInAsNewStaff(page, "reception");
  await page.goto(`/agenda?vista=dia&data=${fx.day}&intervalo=30`);
  const card = column(page).getByRole("button", {
    name: new RegExp(`10:00.*${fx.clientName}`),
  });
  const grid = column(page).getByTestId("grid-column");
  // Larga o topo do cartão nas 08:00.
  await card.dragTo(grid, {
    sourcePosition: { x: 10, y: 2 },
    targetPosition: { x: 30, y: 2 * (await slotPx(grid)) + 2 },
  });
  const move = page.getByRole("dialog", { name: "Mudar marcação" });
  await expect(move.getByLabel("Hora de início")).toHaveValue("08:00");
});
