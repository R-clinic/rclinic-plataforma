import { expect, test } from "@playwright/test";
import { createAgendaFixture, type AgendaFixture } from "./helpers/agenda";
import { admin } from "./helpers/portal";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase) {
  throw new Error("Testes do inquérito precisam do Supabase local.");
}
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

// Inquérito de satisfação: responder pelo link (sem entrar) e ver nos Relatórios.
let fx: AgendaFixture | undefined;
let user: TestUser | undefined;
test.afterEach(async () => {
  if (fx) {
    await admin()
      .from("survey_responses")
      .delete()
      .eq("client_id", fx.clientId);
    await fx.cleanup();
  }
  if (user) await deleteTestUser(user);
  fx = user = undefined;
});

/** Inquérito já enviado para a 1.ª marcação do cliente; devolve o código do link. */
async function sentSurvey(f: AgendaFixture) {
  const sb = admin();
  await sb
    .from("appointments")
    .update({ status: "completed" })
    .eq("id", f.appointmentIds[0]);
  const { data: s, error } = await sb
    .from("survey_responses")
    .insert({ client_id: f.clientId, appointment_id: f.appointmentIds[0] })
    .select("id")
    .single();
  if (error) throw error;
  const code = Array.from(crypto.getRandomValues(new Uint8Array(8)))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const { error: e2 } = await sb.from("message_outbox").insert({
    client_id: f.clientId,
    channel: "email",
    kind: "survey",
    survey_id: s.id,
    reply_code: code,
    status: "sent",
    sent_at: new Date().toISOString(),
  });
  if (e2) throw e2;
  return code;
}

test("responder ao inquérito sem entrar e ver nos relatórios", async ({
  page,
}) => {
  fx = await createAgendaFixture();
  const code = await sentSurvey(fx);
  const comment = `Atendimento ótimo ${fx.suffix}`;

  await page.goto(`/inquerito/${code}`);
  await expect(
    page.getByRole("heading", { name: "Como correu?" }),
  ).toBeVisible();
  // Nada sobre a consulta nem sobre o cliente.
  const body = await page.locator("main").innerText();
  expect(body).not.toContain(fx.clientName);
  expect(body).not.toContain(fx.staffName);
  const send = page.getByRole("button", { name: "Enviar resposta" });
  await expect(send).toBeDisabled();
  // Perguntas propostas: só a de 0 a 10 é obrigatória.
  await expect(page.getByTestId("survey-question")).toHaveCount(8);
  await page.getByRole("radio", { name: "9", exact: true }).click();
  await page
    .getByRole("radiogroup", { name: /Foi bem tratado/ })
    .getByRole("radio", { name: "5 de 5" })
    .click();
  await page
    .getByRole("radiogroup", { name: "Voltaria a marcar connosco?" })
    .getByRole("radio", { name: "Sim" })
    .click();
  await page.getByRole("textbox").fill(comment);
  await send.click();
  await expect(page.getByTestId("survey-result")).toContainText(
    "Obrigado pela sua resposta",
  );

  // Abrir outra vez: já respondido.
  await page.reload();
  await expect(page.getByTestId("survey-result")).toContainText(
    "Obrigado pela sua resposta",
  );

  user = await signInAsNewStaff(page, "admin");
  await page.goto("/relatorios");
  await page.getByRole("link", { name: "Inquérito de satisfação" }).click();
  await expect(page).toHaveURL(/\/relatorios\/inquerito/);
  await expect(page.getByTestId("survey-comments")).toContainText(comment);
  await expect(page.getByTestId("survey-questions")).toContainText(
    "Foi bem tratado(a) pelo profissional",
  );
  // Por profissional (só o administrador): com menos de 5 respostas, sem médias.
  await expect(page.getByTestId("survey-staff")).toContainText(fx.staffName);
  await expect(page.getByTestId("survey-staff")).toContainText(
    "poucas respostas",
  );
  await expect(page.getByTestId("survey-comments")).not.toContainText(
    fx.clientName,
  );
  // O administrador vê sempre a que profissional diz respeito cada comentário.
  await expect(page.getByTestId("survey-comments")).toContainText(fx.staffName);
});

test("link inválido", async ({ page }) => {
  await page.goto("/inquerito/0123456789abcdef");
  await expect(page.getByTestId("survey-result")).toHaveText(
    "Este link não é válido.",
  );
});
