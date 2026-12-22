import { expect, test } from "@playwright/test";
import { createAgendaFixture, type AgendaFixture } from "./helpers/agenda";
import { admin } from "./helpers/portal";
import { hasSupabase } from "./helpers/supabase";

if (process.env.CI && !hasSupabase) {
  throw new Error("Testes do link do lembrete precisam do Supabase local.");
}
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

let fx: AgendaFixture | undefined;
test.afterEach(async () => {
  if (fx) await fx.cleanup();
  fx = undefined;
});

/** Marcação daqui a `hours` horas (hora certa) com um lembrete por SMS; devolve o código. */
async function reminderFor(f: AgendaFixture, hours: number) {
  const sb = admin();
  const start = new Date(Math.ceil(Date.now() / 3_600_000 + hours) * 3_600_000);
  const { data: appt, error } = await sb
    .from("appointments")
    .insert({
      client_id: f.clientId,
      service_id: f.serviceId,
      staff_id: f.staffId,
      starts_at: start.toISOString(),
      ends_at: new Date(start.getTime() + 45 * 60_000).toISOString(),
      status: "confirmed",
      allow_outside_hours: true,
      allow_overlap: true,
    })
    .select("id")
    .single();
  if (error) throw error;
  f.appointmentIds.push(appt.id);
  const { data: msg, error: e2 } = await sb
    .from("message_outbox")
    .insert({
      client_id: f.clientId,
      channel: "sms",
      kind: "reminder",
      appointment_id: appt.id,
      status: "test",
    })
    .select("reply_code")
    .single();
  if (e2) throw e2;
  expect(msg.reply_code).toMatch(/^[0-9a-f]{16}$/);
  return { id: appt.id, code: msg.reply_code! };
}

async function statusOf(id: string) {
  const { data } = await admin()
    .from("appointments")
    .select("status, client_confirmed_at")
    .eq("id", id)
    .single();
  return data!;
}

test("link do lembrete: confirmar sem entrar e só com o dia e a hora", async ({
  page,
}) => {
  fx = await createAgendaFixture();
  const r = await reminderFor(fx, 72);
  await page.goto(`/r/${r.code}`);
  await expect(
    page.getByRole("heading", { name: "A sua consulta" }),
  ).toBeVisible();
  await expect(page.getByTestId("reply-when")).toBeVisible();
  // Nada de serviço, profissional nem nome.
  const body = await page.locator("main").innerText();
  expect(body).not.toContain(fx.clientName);
  expect(body).not.toContain(fx.staffName);
  expect(body).not.toContain(`Serviço ${fx.suffix}`);

  await page.getByRole("button", { name: "Confirmo que vou" }).click();
  await expect(page.getByTestId("reply-result")).toHaveText(
    "Obrigado! Fica confirmado. Até lá.",
  );
  const s = await statusOf(r.id);
  expect(s.status).toBe("confirmed");
  expect(s.client_confirmed_at).not.toBeNull();

  // Abrir outra vez: já confirmado.
  await page.goto(`/r/${r.code}`);
  await expect(page.getByTestId("reply-result")).toHaveText(
    "Já confirmou esta consulta. Obrigado!",
  );
});

test("link do lembrete: «Não posso ir» desmarca (a menos de 12 h fica tarde)", async ({
  page,
}) => {
  fx = await createAgendaFixture();
  const late = await reminderFor(fx, 3);
  await page.goto(`/r/${late.code}`);
  await page.getByRole("button", { name: "Não posso ir" }).click();
  const ask = page.getByTestId("reply-cancel-confirm");
  await expect(ask).toContainText("menos de 12 horas");
  await ask.getByRole("button", { name: "Sim, desmarcar" }).click();
  await expect(page.getByTestId("reply-result")).toContainText(
    "A consulta foi desmarcada.",
  );
  expect((await statusOf(late.id)).status).toBe("cancelled_late");

  const early = await reminderFor(fx, 96);
  await page.goto(`/r/${early.code}`);
  await page.getByRole("button", { name: "Não posso ir" }).click();
  await expect(page.getByTestId("reply-cancel-confirm")).toContainText(
    "A hora fica livre para outra pessoa.",
  );
  await page.getByRole("button", { name: "Sim, desmarcar" }).click();
  await expect(page.getByTestId("reply-result")).toContainText("desmarcada");
  expect((await statusOf(early.id)).status).toBe("cancelled_on_time");
});

test("link inválido", async ({ page }) => {
  await page.goto("/r/0123456789abcdef");
  await expect(page.getByTestId("reply-result")).toContainText(
    "Este link não é válido",
  );
});

/** Aula de Pilates daqui a ~`hours` horas com o cliente inscrito e um lembrete por email. */
async function classReminderFor(f: AgendaFixture, hours: number) {
  const sb = admin();
  const { data: studio } = await sb
    .from("resources")
    .select("id")
    .eq("name", "Estúdio B")
    .single();
  // Minutos ao acaso para não chocar com outros testes (o instrutor e o estúdio ficam ocupados).
  const start = new Date(
    Date.now() + hours * 3_600_000 + Math.floor(Math.random() * 600) * 60_000,
  );
  start.setUTCSeconds(0, 0);
  const { data: session, error } = await sb
    .from("class_sessions")
    .insert({
      service_id: "00000000-0000-4000-b000-000000000007",
      staff_id: "00000000-0000-4000-a000-000000000006",
      resource_id: studio!.id,
      starts_at: start.toISOString(),
      ends_at: new Date(start.getTime() + 50 * 60_000).toISOString(),
      capacity: 6,
    })
    .select("id")
    .single();
  if (error) throw error;
  const { data: enr, error: e2 } = await sb
    .from("class_enrollments")
    .insert({ session_id: session.id, client_id: f.clientId, kind: "single" })
    .select("id")
    .single();
  if (e2) throw e2;
  const { data: msg, error: e3 } = await sb
    .from("message_outbox")
    .insert({
      client_id: f.clientId,
      channel: "email",
      kind: "class_reminder",
      enrollment_id: enr.id,
      status: "test",
    })
    .select("reply_code")
    .single();
  if (e3) throw e3;
  expect(msg.reply_code).toMatch(/^[0-9a-f]{16}$/);
  return { sessionId: session.id, id: enr.id, code: msg.reply_code! };
}

async function enrollmentOf(id: string) {
  const { data } = await admin()
    .from("class_enrollments")
    .select("status, client_confirmed_at")
    .eq("id", id)
    .single();
  return data!;
}

test("aula de Pilates: confirmar e «Não posso ir» com as regras das reposições", async ({
  page,
}) => {
  fx = await createAgendaFixture();
  const sb = admin();
  const ids: string[] = [];
  try {
    // Confirmar (daqui a 4 dias).
    const ok = await classReminderFor(fx, 96);
    ids.push(ok.sessionId);
    await page.goto(`/r/${ok.code}`);
    await expect(
      page.getByRole("heading", { name: "A sua aula" }),
    ).toBeVisible();
    const body = await page.locator("main").innerText();
    expect(body).not.toContain(fx.clientName);
    expect(body).not.toMatch(/pilates/i);
    await page.getByRole("button", { name: "Confirmo que vou" }).click();
    await expect(page.getByTestId("reply-result")).toHaveText(
      "Obrigado! Fica confirmado. Até lá.",
    );
    const c = await enrollmentOf(ok.id);
    expect(c.status).toBe("booked");
    expect(c.client_confirmed_at).not.toBeNull();

    // A tempo: fica com reposição.
    const early = await classReminderFor(fx, 72);
    ids.push(early.sessionId);
    await page.goto(`/r/${early.code}`);
    await page.getByRole("button", { name: "Não posso ir" }).click();
    const ask = page.getByTestId("reply-cancel-confirm");
    await expect(ask).toContainText("Desmarcar esta aula?");
    await expect(ask).toContainText("Fica com uma reposição");
    await ask.getByRole("button", { name: "Sim, desmarcar" }).click();
    await expect(page.getByTestId("reply-result")).toContainText(
      "A aula foi desmarcada.",
    );
    expect((await enrollmentOf(early.id)).status).toBe("cancelled_on_time");

    // Tarde (menos de 24 h): perde a aula.
    const late = await classReminderFor(fx, 3);
    ids.push(late.sessionId);
    await page.goto(`/r/${late.code}`);
    await page.getByRole("button", { name: "Não posso ir" }).click();
    await expect(page.getByTestId("reply-cancel-confirm")).toContainText(
      "não dá reposição",
    );
    await page.getByRole("button", { name: "Sim, desmarcar" }).click();
    await expect(page.getByTestId("reply-result")).toContainText(
      "A aula foi desmarcada.",
    );
    expect((await enrollmentOf(late.id)).status).toBe("cancelled_late");
  } finally {
    await sb
      .from("class_sessions")
      .update({ status: "cancelled", cancelled_at: new Date().toISOString() })
      .in("id", ids);
  }
});
