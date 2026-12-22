import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import {
  createAgendaFixture,
  openAppointment,
  type AgendaFixture,
} from "./helpers/agenda";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";

// Marcações em stand-by: a receção guarda a hora sem enviar nada ao cliente e confirma à mão.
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

function sb() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}

async function messagesFor(appointmentId: string) {
  const { data } = await sb()
    .from("message_outbox")
    .select("kind")
    .eq("appointment_id", appointmentId);
  return (data ?? []).map((m) => m.kind);
}

function card(page: Page, time: string) {
  return page
    .getByRole("region", { name: fx.staffName })
    .getByRole("button", { name: new RegExp(`${time}.*${fx.clientName}`) });
}

test("marcar em stand-by e confirmar quando o cliente diz que vem", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "reception");
  await page.goto(`/agenda?vista=dia&data=${fx.day}`);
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
  await dialog.getByLabel("Hora de início").fill("11:00");
  // Em stand-by, «Avisar o cliente» desaparece: nada é enviado.
  await expect(
    dialog.getByRole("checkbox", { name: "Avisar o cliente" }),
  ).toBeVisible();
  await dialog
    .getByRole("checkbox", {
      name: "Em stand-by (à espera que o cliente confirme)",
    })
    .check();
  await expect(
    dialog.getByRole("checkbox", { name: "Avisar o cliente" }),
  ).toBeHidden();
  await dialog.getByRole("button", { name: "Marcar", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeHidden();

  // Na agenda: às riscas, com a etiqueta «Stand-by».
  const c = card(page, "11:00");
  await expect(c).toHaveAttribute("data-standby", "true");
  await expect(c.getByTestId("standby-badge")).toHaveText("Stand-by");

  const { data: appt } = await sb()
    .from("appointments")
    .select("id, status, standby_at")
    .eq("staff_id", fx.staffId)
    .not("standby_at", "is", null)
    .single();
  expect(appt?.status).toBe("pending");
  expect(await messagesFor(appt!.id)).toEqual([]);

  // Janela da marcação: diz que nada foi enviado e confirma.
  await c.click();
  await openAppointment(page);
  const box = page.getByTestId("appt-standby");
  await expect(box).toContainText("nada foi enviado ao cliente");
  await expect(page.getByTestId("appt-status")).toHaveText("Stand-by");
  await box.getByRole("button", { name: "Confirmar (o cliente vem)" }).click();
  await expect(page.getByTestId("appt-status")).toHaveText("Confirmada");
  await expect(page.getByTestId("appt-standby")).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(card(page, "11:00")).not.toHaveAttribute("data-standby", "true");
});

test("confirmar o stand-by pelo menu rápido", async ({ page }) => {
  const { data: made } = await sb()
    .from("appointments")
    .update({ status: "pending", standby_at: new Date().toISOString() })
    .eq("staff_id", fx.staffId)
    .select("id, starts_at");
  expect(made?.length).toBeGreaterThan(0);
  user = await signInAsNewStaff(page, "reception");
  await page.goto(`/agenda?vista=dia&data=${fx.day}`);
  const c = card(page, "10:00");
  await expect(c).toHaveAttribute("data-standby", "true");
  await c.click();
  await page
    .getByRole("menuitem", { name: "Confirmar (sai do stand-by)" })
    .click();
  await expect(card(page, "10:00")).not.toHaveAttribute("data-standby", "true");
});
