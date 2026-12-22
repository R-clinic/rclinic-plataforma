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
  throw new Error("Testes da agenda precisam do Supabase local.");
}
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

// Semana com uma coluna por profissional em cada dia (no telemóvel, um dia de cada vez).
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

test("semana por profissional: coluna da pessoa em cada dia, abre a marcação e volta a «Juntos»", async ({
  page,
}, info) => {
  user = await signInAsNewStaff(page, "reception");
  await showOnlyStaff(page, fx.staffId);
  await page.goto(`/agenda?vista=semana&data=${fx.day}`);
  await agendaOptions(page);
  const split = page.getByRole("group", { name: "Profissionais na semana" });
  await expect(split.getByRole("button", { name: "Juntos" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByTestId("week-day-groups")).toHaveCount(0);

  await split.getByRole("button", { name: "Por profissional" }).click();
  await expect(page).toHaveURL(/divisao=profissional/);
  await expect(page.getByTestId("week-day-groups")).toBeVisible();

  const mobile = info.project.name === "telemovel";
  // Computador: uma coluna por dia (segunda a sábado); telemóvel: só o dia escolhido.
  const columns = page.getByRole("region", {
    name: new RegExp(`^${fx.staffName} · `),
  });
  await expect(columns).toHaveCount(mobile ? 1 : 6);
  if (mobile) {
    const days = page.getByRole("group", { name: "Dia da semana" });
    await expect(days.getByRole("button")).toHaveCount(6);
    // Escolhe o dia da marcação (o 1.º botão com aria-pressed muda).
    const weekday = new Date(`${fx.day}T12:00:00Z`).getUTCDay(); // 1 = segunda
    await days
      .getByRole("button")
      .nth(weekday - 1)
      .click();
    await expect(days.getByRole("button").nth(weekday - 1)).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  }
  const card = page.getByRole("button", {
    name: new RegExp(`10:00.*${fx.clientName}`),
  });
  await expect(card).toBeVisible();
  await card.click();
  await openAppointment(page);
  await expect(
    page.getByRole("dialog").getByRole("heading", { name: fx.clientName }),
  ).toBeVisible();
  await page.keyboard.press("Escape");

  await agendaOptions(page);
  await split.getByRole("button", { name: "Juntos" }).click();
  await expect(page.getByTestId("week-day-groups")).toHaveCount(0);
});
