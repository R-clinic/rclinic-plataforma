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
  throw new Error("Testes dos seguros precisam do Supabase local.");
}
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

// Seguros sem convenção: entidade nas Definições, seguro na ficha, aviso na agenda,
// código do serviço e declaração para reembolso (sessões feitas, sem nada clínico).
let fx: AgendaFixture;
let user: TestUser | undefined;
let insurerName = "";

test.beforeEach(async () => {
  fx = await createAgendaFixture();
  insurerName = `Seguro ${fx.suffix}`;
});
test.afterEach(async () => {
  const sb = admin();
  await sb.from("client_insurances").delete().eq("client_id", fx.clientId);
  await sb.from("insurance_act_codes").delete().eq("code", `X${fx.suffix}`);
  await sb.from("insurers").delete().eq("name", insurerName);
  await fx.cleanup();
  if (user) await deleteTestUser(user);
  user = undefined;
});

test("seguro na ficha, aviso na marcação e declaração para reembolso", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "admin");

  // 1) Definições → Seguros e subsistemas.
  await page.goto("/definicoes/seguros");
  await page
    .getByRole("textbox", { name: "Nova entidade: nome" })
    .fill(insurerName);
  await page.getByRole("button", { name: "Acrescentar entidade" }).click();
  await expect(page.getByTestId("insurer-result")).toHaveText(
    `${insurerName} guardado.`,
  );
  // Códigos dos atos (para as faturas com os códigos da credencial).
  const codes = page.getByRole("region", { name: "Códigos dos atos" });
  await expect(
    codes.getByRole("listitem", { name: "Código 2273" }),
  ).toBeVisible();
  await codes
    .getByRole("textbox", { name: "Código", exact: true })
    .fill(`X${fx.suffix}`);
  await codes
    .getByRole("textbox", { name: "Descrição", exact: true })
    .fill("Ato de teste");
  await codes.getByRole("button", { name: "Acrescentar código" }).click();
  await expect(page.getByTestId("act-code-result")).toHaveText(
    `Código X${fx.suffix} guardado.`,
  );

  // 2) Código do serviço (como em Definições → Serviços) e sessão feita.
  await admin()
    .from("services")
    .update({ insurance_code: "2340" })
    .eq("id", fx.serviceId);
  await admin()
    .from("appointments")
    .update({ status: "completed" })
    .eq("id", fx.appointmentIds[0]);

  // 3) Ficha do cliente: acrescentar o seguro.
  await page.goto(`/clientes/${fx.clientId}`);
  const box = page.getByRole("region", { name: "Seguros e subsistemas" });
  await expect(box.getByText("Sem seguro nem subsistema.")).toBeVisible();
  await box.getByRole("button", { name: "Acrescentar seguro" }).click();
  await box
    .getByRole("combobox", { name: "Seguro ou subsistema" })
    .selectOption({ label: insurerName });
  await box
    .getByRole("textbox", { name: "N.º de beneficiário" })
    .fill("998877");
  await box.getByRole("button", { name: "Guardar seguro" }).click();
  await expect(box.getByRole("listitem", { name: insurerName })).toContainText(
    "N.º 998877",
  );

  // 4) Agenda: a janela da marcação avisa que tem seguro.
  await page.goto(`/agenda?vista=dia&data=${fx.day}`);
  await page
    .getByRole("region", { name: fx.staffName })
    .getByRole("button", { name: new RegExp(`10:00.*${fx.clientName}`) })
    .click();
  await openAppointment(page);
  await expect(
    page
      .getByRole("dialog", { name: fx.clientName, exact: true })
      .getByTestId("appt-insurance"),
  ).toContainText(`Tem seguro: ${insurerName}`);

  // 5) Declaração para reembolso: a sessão com o código, a entidade e o n.º.
  await page.goto(
    `/clientes/${fx.clientId}/reembolso?de=${fx.day}&ate=${fx.day}`,
  );
  const doc = page.getByTestId("printable");
  await expect(doc).toContainText(
    `junto de ${insurerName} (n.º de beneficiário 998877)`,
  );
  await expect(doc.getByRole("row")).toHaveCount(3); // cabeçalho, sessão, total
  await expect(doc.getByRole("row").nth(1)).toContainText("2340");
  await expect(doc).toContainText("não substitui as faturas-recibo");
  // Sessão sem pagamento registado: avisa e fica fora do total.
  await expect(page.getByTestId("reimb-unpaid")).toContainText(
    "1 sessão sem pagamento registado",
  );

  // 6) Terminar o seguro (fica no histórico).
  await page.goto(`/clientes/${fx.clientId}`);
  await box.getByRole("button", { name: "Já não tem" }).click();
  await expect(box.getByText(`Antes: ${insurerName}`)).toBeVisible();
});
