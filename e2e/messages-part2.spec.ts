import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import {
  createAgendaFixture,
  openAppointment,
  type AgendaFixture,
} from "./helpers/agenda";
import { admin } from "./helpers/portal";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";
import { mainNav } from "./helpers/nav";

if (process.env.CI && !hasSupabase) {
  throw new Error("Testes das mensagens precisam do Supabase local.");
}
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

let user: TestUser | undefined;
let fx: AgendaFixture | undefined;
const cleanups: (() => Promise<void>)[] = [];
test.afterEach(async () => {
  for (const c of cleanups.splice(0)) await c();
  if (fx) await fx.cleanup();
  fx = undefined;
  if (user) await deleteTestUser(user);
  user = undefined;
});

/** Um dia daqui a 8–14 dias (sempre no futuro), em YYYY-MM-DD. */
function futureDay() {
  const d = new Date(Date.now() + 9 * 86_400_000);
  return d.toISOString().slice(0, 10);
}

test('agenda: "Avisar o cliente" manda um email; sem o visto, não', async ({
  page,
}) => {
  fx = await createAgendaFixture();
  const sb = admin();
  const { data: client } = await sb
    .from("clients")
    .update({ email: `aviso-${fx.suffix}@teste.pt` })
    .eq("full_name", fx.clientName)
    .select("id")
    .single();
  const day = futureDay();
  const notices = async (kind: string) =>
    (
      await sb
        .from("message_outbox")
        .select("id, details")
        .eq("client_id", client!.id)
        .eq("kind", kind)
        .eq("channel", "email")
    ).data ?? [];

  user = await signInAsNewStaff(page, "reception");
  await page.goto(`/agenda?vista=dia&data=${day}`);

  const book = async (time: string, notify: boolean) => {
    await page.getByRole("button", { name: "Nova marcação" }).click();
    const dialog = page.getByRole("dialog", { name: "Nova marcação" });
    await dialog
      .getByRole("textbox", { name: "Procurar cliente" })
      .fill(fx!.clientName);
    await dialog
      .getByRole("button", { name: new RegExp(fx!.clientName) })
      .click();
    await dialog
      .getByRole("combobox", { name: "Serviço" })
      .selectOption(fx!.serviceId);
    await dialog
      .getByRole("combobox", { name: "Profissional" })
      .selectOption(fx!.staffId);
    await dialog.getByLabel("Dia").fill(day);
    await dialog.getByLabel("Hora de início").fill(time);
    const box = dialog.getByRole("checkbox", { name: /Avisar o cliente/ });
    await expect(box).toBeChecked();
    if (!notify) await box.uncheck();
    await dialog.getByRole("button", { name: "Marcar" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
  };

  await book("11:00", true);
  await expect
    .poll(async () => (await notices("booking_created")).length)
    .toBe(1);
  await book("15:00", false);
  // Sem visto: continua só um aviso.
  await page.waitForTimeout(500);
  expect((await notices("booking_created")).length).toBe(1);

  // Cancelar com aviso.
  await page
    .getByRole("region", { name: fx.staffName })
    .getByRole("button", { name: new RegExp(`11:00.*${fx.clientName}`) })
    .click();
  await openAppointment(page);
  const appt = page.getByRole("dialog");
  await appt.getByRole("button", { name: "Cancelar marcação" }).click();
  await expect(
    appt.getByRole("checkbox", { name: "Avisar o cliente por email" }),
  ).toBeChecked();
  await appt.getByRole("button", { name: "Sim, cancelar" }).click();
  await expect
    .poll(async () => (await notices("booking_cancelled")).length)
    .toBe(1);
});

test("campanhas: escrever, contar, enviar e deixar de receber", async ({
  page,
}) => {
  const sb = admin();
  const suffix = randomUUID().slice(0, 6);
  const { data: client } = await sb
    .from("clients")
    .insert({
      full_name: `Promo ${suffix}`,
      email: `promo-${suffix}@teste.pt`,
    })
    .select("id")
    .single();
  await sb.from("client_consents").insert({
    client_id: client!.id,
    purpose: "marketing_email",
    granted: true,
    source: "paper",
  });
  const name = `Campanha ${suffix}`;
  cleanups.push(async () => {
    await sb.from("campaigns").delete().eq("name", name);
    await sb.from("clients").delete().eq("id", client!.id);
  });

  user = await signInAsNewStaff(page, "admin");
  await page.goto("/definicoes/campanhas");
  const form = page.getByRole("form", { name: "Nova campanha" });
  await expect(form).toHaveAttribute("data-ready", "true");
  const nameBox = form.getByRole("textbox", {
    name: "Nome (só para a equipa)",
  });
  await expect(async () => {
    await nameBox.fill(name);
    await expect(nameBox).toHaveValue(name, { timeout: 500 });
  }).toPass();
  await form.getByRole("textbox", { name: "Assunto" }).fill("Novidades");
  await form
    .getByRole("textbox", { name: "Texto" })
    .fill("Olá {nome}, temos novidades.");
  await form.getByRole("button", { name: "Contar destinatários" }).click();
  await expect(page.getByTestId("campaign-count")).toContainText(
    /autoriz(ou|aram) e recebe/,
  );
  await form.getByRole("button", { name: "Guardar rascunho" }).click();
  await expect(page.getByTestId("campaign-result")).toHaveText(
    "Rascunho guardado.",
  );

  const draft = page.getByTestId("campaign-draft").filter({ hasText: name });
  await draft.getByRole("button", { name: "Enviar…" }).click();
  await expect(draft).toContainText("Não se pode desfazer.");
  await draft.getByRole("button", { name: "Sim, enviar" }).click();
  await expect(page.getByTestId("campaign-list-result")).toContainText(
    "Enviada a",
  );
  await expect(
    page.getByTestId("campaign-sent").filter({ hasText: name }),
  ).toBeVisible();

  // O cliente recebeu (modo de teste) e o link "deixar de receber" funciona.
  const { data: msg } = await sb
    .from("message_outbox")
    .select("unsub_code")
    .eq("client_id", client!.id)
    .eq("kind", "campaign")
    .single();
  expect(msg!.unsub_code).toMatch(/^[0-9a-f]{16}$/);
  await page.goto(`/sair/${msg!.unsub_code}`);
  await expect(page.getByText("promoções e novidades por email")).toBeVisible();
  await page.getByRole("button", { name: "Sim, deixar de receber" }).click();
  await expect(page.getByTestId("unsub-result")).toContainText("Pronto");
  const { data: state } = await sb
    .from("client_consents")
    .select("granted, source")
    .eq("client_id", client!.id)
    .eq("purpose", "marketing_email")
    .order("created_at", { ascending: false })
    .limit(1)
    .single();
  expect(state).toEqual({ granted: false, source: "link" });
});

test("a minha conta: notificações neste aparelho", async ({ page }) => {
  user = await signInAsNewStaff(page, "clinician");
  await page.goto("/agenda");
  await mainNav(page);
  await page.getByRole("link", { name: "A minha conta" }).click();
  await expect(
    page.getByRole("heading", { name: "A minha conta" }),
  ).toBeVisible();
  const box = page.getByRole("region", {
    name: "Notificações neste aparelho",
  });
  await expect(box).toContainText("sem nomes nem serviços", {
    ignoreCase: true,
  });
  // Sem chaves configuradas (testes): não deixa ligar.
  await expect(box.getByTestId("push-state")).toBeVisible();
});
