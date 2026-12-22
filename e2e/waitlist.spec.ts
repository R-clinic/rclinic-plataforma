import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import {
  createAgendaFixture,
  lisbon,
  openAppointment,
  slotAction,
  type AgendaFixture,
} from "./helpers/agenda";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase) {
  throw new Error("Testes da lista de espera precisam do Supabase local.");
}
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

/** Dia seguinte ao do teste (o cliente já tem marcações no dia do teste). */
function nextDay(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

test("receção: põe na lista de espera, a agenda sugere-o e marcar tira-o da lista", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "reception");

  // Da ficha do cliente para a lista de espera, já com o cliente escolhido.
  await page.goto(`/clientes/${fx.clientId}`);
  // Pode estar em «Mais» (ficha com marcação / fora da lista de espera).
  if (!(await page.getByTestId("client-waitlist").isVisible()))
    await page.getByTestId("client-more").locator("summary").click();
  await page.getByTestId("client-waitlist").click();
  await expect(page).toHaveURL(/\/agenda\/espera\?cliente=/);
  await expect(page.getByTestId("picked-client")).toHaveText(fx.clientName);
  await page
    .getByRole("combobox", { name: "Serviço" })
    .selectOption({ label: `Serviço ${fx.suffix}` });
  await page.getByRole("checkbox", { name: fx.staffName }).check();
  await page.getByRole("radio", { name: "Muito urgente" }).check();
  await page.getByRole("textbox", { name: /Nota/ }).fill("Só de tarde");
  await page.getByRole("button", { name: "Pôr na lista de espera" }).click();

  const entry = page
    .getByTestId("waitlist-entry")
    .filter({ hasText: fx.clientName });
  await expect(entry).toBeVisible();
  await expect(entry).toContainText("Muito urgente");
  await expect(entry).toContainText(fx.staffName);
  await expect(entry).toContainText("Faltam 2 dias");
  await expect(entry).toContainText("Só de tarde");

  // Não se duplica para a mesma especialidade.
  await page.getByRole("button", { name: "Adicionar à lista" }).click();
  await expect(page.getByTestId("picked-client")).toHaveText(fx.clientName);
  await page
    .getByRole("combobox", { name: "Especialidade", exact: true })
    .selectOption({ label: "Fisioterapia" });
  await page.getByRole("button", { name: "Pôr na lista de espera" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "já está na lista" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Cancelar" }).first().click();

  // Na agenda: o botão mostra quantos estão à espera.
  await page.goto(`/agenda?vista=dia&data=${nextDay(fx.day)}`);
  await expect(page.getByTestId("waitlist-badge")).toBeVisible();

  // Hora livre do profissional: a janela sugere o cliente da lista.
  const column = page.getByRole("region", { name: fx.staffName });
  await column.click({ position: { x: 40, y: 300 } });
  await slotAction(page, "Nova marcação");
  const dialog = page.getByRole("dialog");
  const suggestions = dialog.getByTestId("waitlist-suggestions");
  await expect(suggestions).toContainText(fx.clientName);
  await suggestions
    .getByRole("listitem")
    .filter({ hasText: fx.clientName })
    .getByRole("button", { name: "Escolher" })
    .click();
  await expect(dialog.getByTestId("picked-client")).toHaveText(fx.clientName);
  await expect(dialog.getByTestId("from-waitlist")).toBeVisible();
  await dialog.getByRole("button", { name: "Marcar", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeHidden();

  // Saiu da lista (fica em "Saíram da lista recentemente").
  await page.goto("/agenda/espera");
  await expect(
    page.getByTestId("waitlist-entry").filter({ hasText: fx.clientName }),
  ).toHaveCount(0);
  await page.getByText(/Saíram da lista recentemente/).click();
  await expect(
    page.getByText(new RegExp(`${fx.clientName}.*Marcada`)),
  ).toBeVisible();
});

test("receção: marcar a partir da lista e retirar com motivo", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "reception");
  await page.goto(`/agenda/espera?cliente=${fx.clientId}`);
  await page
    .getByRole("combobox", { name: "Especialidade", exact: true })
    .selectOption({ label: "Fisioterapia" });
  await page.getByRole("radio", { name: "Pouco urgente" }).check();
  await page.getByRole("button", { name: "Pôr na lista de espera" }).click();
  const entry = page
    .getByTestId("waitlist-entry")
    .filter({ hasText: fx.clientName });
  await expect(entry).toContainText("Sem prazo");

  // "Marcar" abre a agenda a escolher uma hora para esta pessoa.
  await entry.getByRole("link", { name: "Marcar" }).click();
  await expect(page.getByTestId("waitlist-picking")).toContainText(
    fx.clientName,
  );
  await page
    .getByTestId("waitlist-picking")
    .getByRole("button", { name: "Cancelar" })
    .click();
  await expect(page.getByTestId("waitlist-picking")).toHaveCount(0);

  // Retirar exige motivo.
  await page.goto("/agenda/espera");
  await entry.getByRole("button", { name: "Retirar" }).click();
  await entry.getByRole("button", { name: "Retirar da lista" }).click();
  await expect(entry.getByRole("alert")).toContainText("motivo");
  await entry
    .getByRole("textbox", { name: "Porque sai da lista?" })
    .fill("Já não precisa");
  await entry.getByRole("button", { name: "Retirar da lista" }).click();
  await expect(entry).toHaveCount(0);
});

test("receção: ao cancelar, a agenda diz quem da lista pode vir", async ({
  page,
}) => {
  // Outra cliente à espera de fisioterapia (criada por fora, com a chave do servidor local).
  const sb = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const { data: other } = await sb
    .from("clients")
    .insert({ full_name: `Espera ${fx.suffix}` })
    .select("id")
    .single();
  await sb.from("booking_waitlist").insert({
    client_id: other!.id,
    discipline_id: "physio",
    urgency: "urgent",
  });

  // Marcação amanhã às 15:00 (as de hoje podem já ter passado: a agenda só sugere
  // quem chamar para horas que ainda não passaram).
  const tomorrow = nextDay(fx.day);
  const { error } = await sb.from("appointments").insert({
    client_id: fx.clientId,
    service_id: fx.serviceId,
    staff_id: fx.staffId,
    starts_at: lisbon(tomorrow, "15:00"),
    ends_at: lisbon(tomorrow, "15:45"),
    status: "confirmed",
  });
  if (error) throw error;

  user = await signInAsNewStaff(page, "reception");
  await page.goto(`/agenda?vista=dia&data=${tomorrow}`);
  const column = page.getByRole("region", { name: fx.staffName });
  await column
    .getByRole("button", { name: new RegExp(`15:00.*${fx.clientName}`) })
    .click();
  await openAppointment(page);
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Cancelar marcação" }).click();
  await dialog.getByRole("button", { name: "Sim, cancelar" }).click();
  const freed = dialog.getByTestId("freed-slot");
  await expect(freed).toContainText("1 pessoa na lista de espera");
  await freed.getByRole("button", { name: "Ver quem chamar" }).click();
  await expect(
    page.getByRole("dialog").getByTestId("waitlist-suggestions"),
  ).toContainText(`Espera ${fx.suffix}`);
});

test("espaço vazio da agenda: menu com nova marcação e lista de espera (já com o profissional)", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "reception");
  await page.goto(`/agenda?vista=dia&data=${fx.day}&intervalo=30`);
  const column = page.getByRole("region", { name: fx.staffName });
  await column.getByTestId("grid-column").click({ position: { x: 40, y: 5 } });
  const menu = page.getByTestId("slot-menu");
  await expect(menu).toContainText("07:00");
  // Sem nada copiado não há «Colar».
  await expect(menu.getByRole("menuitem")).toHaveText([
    "Nova marcação",
    "Pôr na lista de espera",
    "Bloquear tempo",
  ]);
  // Esc fecha o menu.
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();

  await column.getByTestId("grid-column").click({ position: { x: 40, y: 5 } });
  await slotAction(page, "Pôr na lista de espera");
  await expect(page).toHaveURL(/\/agenda\/espera\?novo=1/);
  await expect(
    page.getByRole("checkbox", { name: fx.staffName }),
  ).toBeChecked();
  await expect(page.getByRole("textbox", { name: /^Nota/ })).toHaveValue(
    /^Pode vir .* às 07:00$/,
  );
});
