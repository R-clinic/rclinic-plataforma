import { expect, test, type Page } from "@playwright/test";
import {
  createAgendaFixture,
  openAppointment,
  slotAction,
  type AgendaFixture,
} from "./helpers/agenda";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase) {
  throw new Error(
    "Testes de marcação precisam do Supabase local (variáveis em falta no CI).",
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

function column(page: Page) {
  return page.getByRole("region", { name: fx.staffName });
}

async function fillBooking(
  page: Page,
  opts: { time: string; pickExisting?: boolean },
) {
  const dialog = page.getByRole("dialog", { name: "Nova marcação" });
  if (opts.pickExisting !== false) {
    await dialog
      .getByRole("textbox", { name: "Procurar cliente" })
      .fill(fx.clientName);
    await dialog
      .getByRole("button", { name: new RegExp(fx.clientName) })
      .click();
  }
  await dialog
    .getByRole("combobox", { name: "Serviço" })
    .selectOption(fx.serviceId);
  await dialog
    .getByRole("combobox", { name: "Profissional" })
    .selectOption(fx.staffId);
  await dialog.getByLabel("Dia").fill(fx.day);
  await dialog.getByLabel("Hora de início").fill(opts.time);
  return dialog;
}

/** Altura (px) de cada linha de 30 min: muda com o tamanho do ecrã. */
async function slotPx(grid: import("@playwright/test").Locator) {
  // Espera que a agenda meça o ecrã (a altura só fica certa depois disso).
  await grid.page().locator("[data-ready=true]").first().waitFor();
  return Number(await grid.first().getAttribute("data-slot-px"));
}

test('marcar pelo botão "Nova marcação"', async ({ page }) => {
  user = await signInAsNewStaff(page, "reception");
  await page.goto(`/agenda?vista=dia&data=${fx.day}`);
  await page.getByRole("button", { name: "Nova marcação" }).click();
  const dialog = await fillBooking(page, { time: "11:00" });
  await expect(dialog.getByText("Termina às 11:45")).toBeVisible();
  await expect(
    dialog.getByText("Este serviço não precisa de sala."),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Marcar" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(
    column(page).getByRole("button", {
      name: new RegExp(`11:00.*${fx.clientName}`),
    }),
  ).toBeVisible();
});

test("carregar num espaço vazio da agenda preenche o dia, a hora e o profissional", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "reception");
  await page.goto(`/agenda?vista=dia&data=${fx.day}&intervalo=30`);
  const grid = column(page).getByTestId("grid-column");
  // 08:00 = 1 hora abaixo do início da grelha (07:00); 30 min = 28 px.
  await grid.click({ position: { x: 20, y: 2 * (await slotPx(grid)) + 5 } });
  await slotAction(page, "Nova marcação");
  const dialog = page.getByRole("dialog", { name: "Nova marcação" });
  await expect(dialog.getByLabel("Hora de início")).toHaveValue("08:00");
  await expect(dialog.getByLabel("Dia")).toHaveValue(fx.day);
  await expect(
    dialog.getByRole("combobox", { name: "Profissional" }),
  ).toHaveValue(fx.staffId);
});

test('conflito: o profissional já está ocupado → "marcar na mesma" (sobreposição)', async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "reception");
  await page.goto(`/agenda?vista=dia&data=${fx.day}`);
  await page.getByRole("button", { name: "Nova marcação" }).click();
  const dialog = await fillBooking(page, { time: "10:15" });
  await dialog.getByRole("button", { name: "Marcar", exact: true }).click();
  const err = dialog.getByTestId("booking-error");
  await expect(err).toContainText(
    "O profissional já tem uma marcação a essa hora.",
  );
  await err.getByRole("button", { name: "Marcar na mesma" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(
    column(page).getByRole("button", {
      name: new RegExp(`10:15.*${fx.clientName}`),
    }),
  ).toBeVisible();
  await expect(
    column(page).getByRole("button", {
      name: new RegExp(`10:00.*${fx.clientName}`),
    }),
  ).toBeVisible();
});

test("reagendar uma marcação para outra hora", async ({ page }) => {
  user = await signInAsNewStaff(page, "reception");
  await page.goto(`/agenda?vista=dia&data=${fx.day}`);
  await column(page)
    .getByRole("button", { name: new RegExp(`14:00.*${fx.clientName}`) })
    .click();
  await openAppointment(page);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Reagendar" })
    .click();
  const dialog = page.getByRole("dialog", { name: "Reagendar marcação" });
  await dialog.getByLabel("Hora de início").fill("15:30");
  await dialog.getByRole("button", { name: "Guardar novo horário" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(
    column(page).getByRole("button", {
      name: new RegExp(`15:30.*${fx.clientName}`),
    }),
  ).toBeVisible();
  await expect(
    column(page).getByRole("button", {
      name: new RegExp(`14:00.*${fx.clientName}`),
    }),
  ).toHaveCount(0);
});

test("criar um cliente novo durante a marcação, com aviso de duplicado", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "reception");
  await page.goto(`/agenda?vista=dia&data=${fx.day}`);
  await page.getByRole("button", { name: "Nova marcação" }).click();
  const dialog = page.getByRole("dialog", { name: "Nova marcação" });

  // Telemóvel igual ao de um cliente que já existe → aviso e "Usar este"
  await dialog
    .getByRole("textbox", { name: "Procurar cliente" })
    .fill(`Outro ${fx.suffix}`);
  await dialog.getByRole("button", { name: "+ Novo cliente" }).click();
  await expect(dialog.getByLabel("Nome completo")).toHaveValue(
    `Outro ${fx.suffix}`,
  );
  await dialog.getByLabel("Telemóvel").fill(fx.clientPhone);
  await dialog.getByRole("button", { name: "Criar cliente" }).click();
  await expect(dialog.getByRole("alert")).toContainText(
    "Já existe uma ficha com este telemóvel ou email.",
  );
  await expect(dialog.getByRole("alert")).toContainText(fx.clientName);

  // É outra pessoa → criar na mesma
  await dialog
    .getByRole("button", { name: "É outra pessoa — criar na mesma" })
    .click();
  await expect(dialog.getByTestId("picked-client")).toHaveText(
    `Outro ${fx.suffix}`,
  );

  await fillBooking(page, { time: "12:00", pickExisting: false });
  await dialog.getByRole("button", { name: "Marcar", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(
    column(page).getByRole("button", {
      name: new RegExp(`12:00.*Outro ${fx.suffix}`),
    }),
  ).toBeVisible();
});

const END_22 = /-(22|23|24):00$/;

test("a grelha vai até ao fim do horário mais tardio (22:00)", async ({
  page,
}) => {
  await fx.setHours("09:00", "22:00");
  user = await signInAsNewStaff(page, "reception");
  await page.goto(`/agenda?vista=semana&data=${fx.day}`);
  const grid = page.locator("[data-ready=true]").first();
  // Pelo menos até às 22:00 (outros testes em paralelo podem alargar mais).
  await expect(grid).toHaveAttribute("data-hours", END_22);
  // E também na vista do dia.
  await page.goto(`/agenda?vista=dia&data=${fx.day}`);
  await expect(page.locator("[data-ready=true]").first()).toHaveAttribute(
    "data-hours",
    END_22,
  );
});

test("fora do horário: só com permissão e depois de confirmar", async ({
  page,
}) => {
  await fx.setHours("09:00", "18:00");
  user = await signInAsNewStaff(page, "reception");
  await page.goto(`/agenda?vista=dia&data=${fx.day}`);
  await page.getByRole("button", { name: "Nova marcação" }).click();
  const dialog = await fillBooking(page, { time: "18:30" });
  // Avisa logo no formulário, antes de marcar.
  await expect(dialog.getByTestId("outside-hours-warning")).toContainText(
    "Fora do horário de",
  );
  await dialog.getByRole("button", { name: "Marcar", exact: true }).click();
  const err = dialog.getByTestId("booking-error");
  await expect(err).toContainText(
    "Fora do horário de trabalho do profissional.",
  );
  await err.getByRole("button", { name: "Marcar fora do horário" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(
    column(page).getByRole("button", {
      name: new RegExp(`18:30.*${fx.clientName}`),
    }),
  ).toBeVisible();
});

test("profissional marca fora do horário na própria agenda, depois de confirmar", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "clinician");
  const staffId = user.staffId!;
  const sb = (await import("./helpers/portal")).admin();
  for (const r of [
    await sb
      .from("staff_disciplines")
      .insert({ staff_id: staffId, discipline_id: "physio" }),
    await sb
      .from("staff_services")
      .upsert(
        { staff_id: staffId, service_id: fx.serviceId },
        { ignoreDuplicates: true },
      ),
  ])
    if (r.error) throw r.error;
  await sb.from("working_hours").insert(
    [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({
      staff_id: staffId,
      weekday,
      start_time: "09:00",
      end_time: "18:00",
    })),
  );
  try {
    await page.goto(`/agenda?vista=dia&data=${fx.day}`);
    await page.getByRole("button", { name: "Nova marcação" }).click();
    const dialog = page.getByRole("dialog", { name: "Nova marcação" });
    await dialog
      .getByRole("textbox", { name: "Procurar cliente" })
      .fill(fx.clientName);
    await dialog
      .getByRole("button", { name: new RegExp(fx.clientName) })
      .click();
    await dialog
      .getByRole("combobox", { name: "Serviço" })
      .selectOption(fx.serviceId);
    await dialog.getByLabel("Dia").fill(fx.day);
    await dialog.getByLabel("Hora de início").fill("19:00");
    await expect(dialog.getByTestId("outside-hours-warning")).toBeVisible();
    await dialog.getByRole("button", { name: "Marcar", exact: true }).click();
    await dialog
      .getByRole("button", { name: "Sim, marcar fora do horário" })
      .click();
    await expect(page.getByRole("dialog")).toBeHidden();
  } finally {
    await sb.from("appointments").delete().eq("staff_id", staffId);
  }
});

test("vários serviços seguidos e «Guardar e criar nova»", async ({ page }) => {
  user = await signInAsNewStaff(page, "reception");
  await page.goto(`/agenda?vista=dia&data=${fx.day}`);
  await page.getByRole("button", { name: "Nova marcação" }).click();
  const dialog = await fillBooking(page, { time: "11:00" });

  // 2.º serviço: começa quando o primeiro acaba, com o mesmo profissional.
  await dialog.getByTestId("add-chain-service").click();
  const extra = dialog.getByTestId("chain-extra");
  await extra
    .getByRole("combobox", { name: "2.º serviço", exact: true })
    .selectOption(fx.serviceId);
  await expect(
    extra.getByRole("combobox", { name: "Profissional do 2.º serviço" }),
  ).toHaveValue(fx.staffId);
  await expect(extra).toContainText("2.º serviço · 11:45–12:30");
  await expect(
    dialog.getByRole("checkbox", { name: "Repetir" }),
  ).toBeDisabled();
  await expect(
    dialog.getByRole("button", { name: "Marcar 2 serviços" }),
  ).toBeVisible();

  // Guardar e criar nova: fica aberto, sem cliente, a começar às 12:30.
  await dialog.getByRole("button", { name: "Guardar e criar nova" }).click();
  await expect(dialog.getByTestId("booking-saved")).toContainText(
    "começa às 12:30",
  );
  await expect(dialog.getByLabel("Hora de início")).toHaveValue("12:30");
  await expect(dialog.getByTestId("chain-extra")).toHaveCount(0);
  await dialog
    .getByRole("textbox", { name: "Procurar cliente" })
    .fill(fx.clientName);
  await dialog.getByRole("button", { name: new RegExp(fx.clientName) }).click();
  await dialog.getByRole("button", { name: "Marcar", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeHidden();

  for (const t of ["11:00", "11:45", "12:30"])
    await expect(
      column(page).getByRole("button", {
        name: new RegExp(`${t}.*${fx.clientName}`),
      }),
    ).toBeVisible();
});

test("«Próxima vaga» mostra horas livres e preenche o dia e a hora", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "reception");
  await page.goto(`/agenda?vista=dia&data=${fx.day}`);
  await page.getByRole("button", { name: "Nova marcação" }).click();
  const dialog = await fillBooking(page, { time: "11:00" });
  await dialog.getByTestId("next-slots").click();
  const list = dialog.getByTestId("next-slots-list");
  const first = list.getByRole("button").first();
  await expect(first).toBeVisible();
  const time = (await first.innerText()).match(/\d{2}:\d{2}/)![0];
  await first.click();
  await expect(dialog.getByLabel("Hora de início")).toHaveValue(time);
});
