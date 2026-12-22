import { expect, test } from "@playwright/test";
import {
  createAgendaFixture,
  openAppointment,
  type AgendaFixture,
} from "./helpers/agenda";
import { admin } from "./helpers/portal";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase) {
  throw new Error("Testes do controlo de faltas precisam do Supabase local.");
}
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

// Controlo de faltas: aviso na janela da marcação e na ficha (o bloqueio online,
// que muda a clínica toda, está em settings-no-shows.spec.ts).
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

/** Marcação passada (há `days` dias) com o estado dado. */
async function past(days: number, status: "no_show" | "cancelled_late") {
  const start = new Date(
    Math.floor(Date.now() / 3_600_000) * 3_600_000 - days * 86_400_000,
  );
  const { data, error } = await admin()
    .from("appointments")
    .insert({
      client_id: fx.clientId,
      service_id: fx.serviceId,
      staff_id: fx.staffId,
      starts_at: start.toISOString(),
      ends_at: new Date(start.getTime() + 45 * 60_000).toISOString(),
      status,
      allow_outside_hours: true,
      allow_overlap: true,
    })
    .select("id")
    .single();
  if (error) throw error;
  fx.appointmentIds.push(data.id);
}

test("faltas: aviso na marcação e na ficha", async ({ page }) => {
  await past(10, "no_show");
  await past(30, "no_show");
  await past(20, "cancelled_late");
  user = await signInAsNewStaff(page, "admin");

  // 1) Janela da marcação.
  await page.goto(`/agenda?vista=dia&data=${fx.day}`);
  await page
    .getByRole("region", { name: fx.staffName })
    .getByRole("button", { name: new RegExp(`10:00.*${fx.clientName}`) })
    .click();
  await openAppointment(page);
  await expect(
    page
      .getByRole("dialog", { name: fx.clientName, exact: true })
      .getByTestId("appt-attendance"),
  ).toHaveText("⚠ Faltou 2 vezes e desmarcou tarde 1 vez nos últimos 6 meses.");

  // 2) Ficha do cliente.
  await page.goto(`/clientes/${fx.clientId}`);
  await expect(page.getByTestId("client-attendance")).toHaveText(
    "2 faltas · 1 desmarcação tarde (6 meses)",
  );
});

test("lista Contactar: no «Hoje» e na janela da marcação", async ({ page }) => {
  await past(1, "no_show");
  user = await signInAsNewStaff(page, "reception");

  // 1) Ecrã «Hoje»: aparece, «Não atendeu» deixa-o lá, «Liguei» tira-o.
  await page.goto("/hoje");
  const list = page.getByTestId("today-contact");
  const row = list
    .getByTestId("contact-row")
    .filter({ hasText: fx.clientName });
  await expect(row).toContainText("Faltou ontem às");
  await row.getByTestId("contact-no_answer").click();
  await expect(row).toContainText("Não atendeu 1 vez");
  await row.getByTestId("contact-called").click();
  await expect(row).toHaveCount(0);

  // 2) Janela da marcação: mostra quem contactou.
  const { data } = await admin()
    .from("appointments")
    .select("starts_at")
    .eq("id", fx.appointmentIds.at(-1)!)
    .single();
  const key = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Lisbon",
  }).format(new Date(data!.starts_at));
  await page.goto(
    `/agenda?vista=dia&data=${key}&marcacao=${fx.appointmentIds.at(-1)}`,
  );
  await expect(
    page
      .getByRole("dialog", { name: fx.clientName, exact: true })
      .getByTestId("appt-contact-done"),
  ).toContainText("Contactado por telefone");
});
