import { expect, test } from "@playwright/test";
import {
  createAgendaFixture,
  retireAgendaFixture,
  type AgendaFixture,
} from "./helpers/agenda";
import { admin } from "./helpers/portal";
import { signInAsNewStaff } from "./helpers/session";
import { hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase) {
  throw new Error("Testes das declarações precisam do Supabase local.");
}
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

// Declarações enviadas por email (PDF em anexo; sem fornecedor = modo de teste) e
// horas da declaração de presença editáveis. Documentos e registos não se apagam.
let fx: AgendaFixture;
let users: TestUser[] = [];
let clientId = "";

test.beforeEach(async () => {
  fx = await createAgendaFixture();
  const { data } = await admin()
    .from("clients")
    .select("id")
    .eq("full_name", fx.clientName)
    .single();
  clientId = data!.id;
});
test.afterEach(async () => {
  const sb = admin();
  for (const u of users) {
    if (u.staffId)
      await sb
        .from("staff_members")
        .update({ is_active: false })
        .eq("id", u.staffId);
    await sb.auth.admin.deleteUser(u.userId);
  }
  users = [];
  await retireAgendaFixture(fx);
  await sb.from("clients").update({ is_active: false }).eq("id", clientId);
});

test("presença: mudar as horas e enviar por email", async ({ page }) => {
  users.push(await signInAsNewStaff(page, "reception"));
  const id = fx.appointmentIds[0];
  const sb = admin();
  await sb.from("appointments").update({ status: "arrived" }).eq("id", id);
  await sb.from("clients").update({ email: null }).eq("id", clientId);

  await page.goto(`/agenda/declaracao/${id}`);
  const p = page.getByTestId("printable");
  await expect(p).toContainText("entre as 10:00 e as 10:45");
  await expect(page.getByTestId("presence-from")).toHaveValue("10:00");

  // Sem email na ficha: não sai.
  await page.getByTestId("send-document-email").click();
  await expect(page.getByTestId("send-document-email-result")).toContainText(
    "não tem email na ficha",
  );

  // Horas mudadas: a declaração e o envio usam-nas.
  await sb
    .from("clients")
    .update({ email: "declaracao@exemplo.pt" })
    .eq("id", clientId);
  await page.getByTestId("presence-from").fill("09:30");
  await page.getByTestId("presence-to").fill("11:15");
  await page.getByRole("button", { name: "Atualizar" }).click();
  await expect(p).toContainText("entre as 09:30 e as 11:15");
  await expect(page.getByText("Horas mudadas")).toContainText(
    "a marcação era das 10:00 às 10:45",
  );
  await page.getByTestId("send-document-email").click();
  await expect(page.getByTestId("send-document-email-result")).toContainText(
    "modo de teste",
  );
  await expect(page.getByTestId("sent-emails")).toContainText(
    "das 09:30 às 11:15 · modo de teste, não saiu",
  );

  // Fim antes do início: volta às horas da marcação e avisa.
  await page.goto(`/agenda/declaracao/${id}?inicio=12:00&fim=11:00`);
  await expect(
    page.getByRole("alert").filter({ hasText: "A hora de fim" }),
  ).toBeVisible();
  await expect(p).toContainText("entre as 10:00 e as 10:45");
});

test("documento emitido na marcação: enviar por email", async ({ page }) => {
  users.push(await signInAsNewStaff(page, "reception"));
  await admin()
    .from("clients")
    .update({ email: "inaptidao@exemplo.pt" })
    .eq("id", clientId);
  await page.goto(`/agenda/documento/${fx.appointmentIds[0]}?tipo=inaptidao`);
  await page.getByRole("radio", { name: "2 semanas" }).click();
  await page.getByRole("button", { name: "Emitir e imprimir" }).click();
  await expect(page).toHaveURL(/\/clinica\/documento\//);
  await page.getByTestId("send-document-email").click();
  await expect(page.getByTestId("send-document-email-result")).toContainText(
    "modo de teste",
  );
  await expect(page.getByTestId("sent-emails")).toContainText("modo de teste");
});
