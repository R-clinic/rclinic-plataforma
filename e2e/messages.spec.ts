import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { admin } from "./helpers/portal";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase) {
  throw new Error("Testes das mensagens precisam do Supabase local.");
}
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

let user: TestUser | undefined;
const cleanups: (() => Promise<void>)[] = [];
test.afterEach(async () => {
  for (const c of cleanups.splice(0)) await c();
  if (user) await deleteTestUser(user);
  user = undefined;
});

test("definições: hora do lembrete, mensagem de teste e registo", async ({
  page,
}) => {
  const sb = admin();
  const { data: before } = await sb
    .from("message_settings")
    .select("reminder_send_time, reminder_skip_disciplines")
    .single();
  cleanups.push(async () => {
    await sb
      .from("message_settings")
      .update({
        reminder_send_time: before!.reminder_send_time,
        reminder_skip_disciplines: before!.reminder_skip_disciplines,
      })
      .eq("id", true);
  });

  user = await signInAsNewStaff(page, "admin");
  await page.goto("/definicoes/mensagens");
  await expect(
    page.getByRole("heading", { name: "Mensagens e lembretes" }),
  ).toBeVisible();
  await expect(page.getByTestId("sms-status")).toContainText("Modo de teste");

  const form = page.getByRole("form", { name: "Definições das mensagens" });
  await expect(form).toHaveAttribute("data-ready", "true");
  const time = form.getByLabel("A partir das");
  // Espera que a página fique interativa (antes disso o valor escrito pode perder-se).
  await expect(async () => {
    await time.fill("11:15");
    await expect(time).toHaveValue("11:15", { timeout: 500 });
  }).toPass();
  // Psicologia sem lembretes (tirar o visto).
  const psi = form
    .getByRole("group", { name: "Especialidades" })
    .getByRole("checkbox", { name: "Psicologia" });
  await psi.check();
  await psi.uncheck();
  await form.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByTestId("messages-result")).toHaveText("Guardado.");
  const { data: after } = await sb
    .from("message_settings")
    .select("reminder_send_time, reminder_skip_disciplines")
    .single();
  expect(after!.reminder_send_time.slice(0, 5)).toBe("11:15");
  expect(after!.reminder_skip_disciplines).toEqual(["psychology"]);

  // Mensagem de teste: fica no registo, sem sair (não há fornecedor).
  const phone = `91${String(parseInt(randomUUID().slice(0, 6), 16) % 10_000_000).padStart(7, "0")}`;
  const testForm = page.getByRole("form", { name: "Mensagem de teste" });
  await testForm.getByLabel("Telemóvel").fill(phone);
  await testForm.getByRole("button", { name: "Enviar teste" }).click();
  await expect(page.getByTestId("messages-test-result")).toContainText(
    "modo de teste",
  );
  const row = page
    .getByRole("list", { name: "Registo de envios" })
    .getByTestId("message-row")
    .filter({ hasText: `+351${phone}` });
  await expect(row).toContainText("Modo de teste (não saiu)");
  await row.locator("summary").click();
  await expect(row).toContainText("Rclinic: mensagem de teste.");
  cleanups.push(async () => {
    await sb.from("message_outbox").delete().eq("to_address", `+351${phone}`);
  });
});

test("ficha do cliente: comunicações registadas pela receção", async ({
  page,
}) => {
  const sb = admin();
  const suffix = randomUUID().slice(0, 6);
  const { data: c } = await sb
    .from("clients")
    .insert({ full_name: `Comunica ${suffix}` })
    .select("id")
    .single();
  cleanups.push(async () => {
    await sb.from("clients").delete().eq("id", c!.id);
  });

  user = await signInAsNewStaff(page, "reception");
  await page.goto(`/clientes/${c!.id}?separador=comunicacoes`);
  const panel = page.getByRole("region", { name: "Comunicações" });
  await expect(panel.getByTestId("consent-reminders")).toHaveText("Sim");
  await expect(panel.getByTestId("consent-marketing_sms")).toHaveText("Não");
  await panel.getByLabel("O cliente disse").selectOption("paper");
  await panel
    .getByRole("button", {
      name: "Dar consentimento: Promoções e novidades por SMS",
    })
    .click();
  await expect(panel.getByTestId("consent-marketing_sms")).toHaveText("Sim");
  await expect(panel).toContainText("Aceitou em papel");
  await panel
    .getByRole("button", {
      name: "Retirar consentimento: Lembretes e avisos das marcações",
    })
    .click();
  await expect(panel.getByTestId("consent-reminders")).toHaveText("Não");
});

test("área de cliente: o próprio escolhe o que quer receber", async ({
  page,
}) => {
  const sb = admin();
  const suffix = randomUUID().slice(0, 6);
  await sb.from("portal_settings").update({ is_open: true }).eq("id", true);
  const email = `prefs-${suffix}@teste.pt`;
  const password = "ClienteTeste2026";
  const { data: u, error } = await sb.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error) throw error;
  const { data: c } = await sb
    .from("clients")
    .insert({ full_name: `Prefs ${suffix}`, email, user_id: u.user.id })
    .select("id")
    .single();
  cleanups.push(async () => {
    await sb.from("clients").delete().eq("id", c!.id);
    await sb.auth.admin.deleteUser(u.user.id);
  });

  await page.goto("/cliente/entrar");
  await page
    .getByRole("button", { name: "Prefiro entrar com palavra-passe" })
    .click();
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.locator("input[name=password]:visible").fill(password);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Olá, Prefs" })).toBeVisible();

  await page
    .getByRole("navigation", { name: "Área de cliente" })
    .getByRole("link", { name: "Preferências" })
    .click();
  const prefs = page.getByRole("list", { name: "As minhas preferências" });
  await expect(
    prefs.getByRole("checkbox", { name: /Lembretes e avisos/ }),
  ).toBeChecked();
  const promo = prefs.getByRole("checkbox", {
    name: /Promoções e novidades por email/,
  });
  await expect(promo).not.toBeChecked();
  await promo.check();
  await expect(page.getByTestId("prefs-result")).toHaveText("Guardado.");
  await expect(promo).toBeChecked();

  const { data: rows } = await sb
    .from("client_consents")
    .select("purpose, granted, source")
    .eq("client_id", c!.id);
  expect(rows).toEqual([
    { purpose: "marketing_email", granted: true, source: "portal" },
  ]);
});
