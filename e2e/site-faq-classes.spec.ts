import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { admin } from "./helpers/portal";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase)
  throw new Error("Testes do site precisam do Supabase local.");
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

/** Dia (AAAA-MM-DD) daqui a n dias, em Lisboa. */
function lisbonDay(n: number) {
  const d = new Date(Date.now() + n * 86400000);
  return d.toLocaleDateString("sv-SE", { timeZone: "Europe/Lisbon" });
}
const isoWeekday = (day: string) =>
  ((new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;

let user: TestUser | undefined;
let suffix = "";
test.afterEach(async () => {
  const sb = admin();
  if (suffix) {
    // Dados de teste: no uso normal desligam-se, aqui apagam-se pela chave secreta.
    await sb.from("site_faqs").delete().like("question", `%${suffix}%`);
    await sb.from("insurers").delete().like("name", `%${suffix}`);
    await sb
      .from("class_templates")
      .update({ is_active: false })
      .like("name", `%${suffix}`);
  }
  if (user) await deleteTestUser(user);
  user = undefined;
  suffix = "";
});

test("perguntas frequentes e seguros: acrescentar e ver no site", async ({
  page,
}) => {
  suffix = randomUUID().slice(0, 8);
  const question = `Tem estacionamento ${suffix}?`;
  const pilatesQ = `Preciso de meias ${suffix}?`;
  const insurer = `Seguro Teste ${suffix}`;
  user = await signInAsNewStaff(page, "admin");

  // Seguro marcado para o site.
  await page.goto("/definicoes/seguros");
  await page
    .getByRole("textbox", { name: "Nova entidade: nome" })
    .fill(insurer);
  await page
    .getByRole("checkbox", { name: "Nova entidade: mostrar no site" })
    .check();
  await page.getByRole("button", { name: "Acrescentar entidade" }).click();
  await expect(page.getByTestId("insurer-result")).toHaveText(
    `${insurer} guardado.`,
  );

  // Perguntas: uma na página inicial, outra na do Pilates.
  await page.goto("/definicoes/site");
  const section = page.getByRole("region", { name: "Perguntas frequentes" });
  for (const [q, place] of [
    [question, "Página inicial"],
    [pilatesQ, "Página de Pilates"],
  ]) {
    await section
      .getByRole("button", { name: "+ Acrescentar pergunta" })
      .click();
    const form = section.getByTestId("faq-form");
    await form.getByLabel("Pergunta").fill(q);
    await form.getByLabel("Resposta").fill("Sim, mesmo em frente à clínica.");
    await form.getByLabel("Onde aparece").selectOption({ label: place });
    await form.getByRole("button", { name: "Acrescentar" }).click();
    await expect(
      section.getByTestId("faq-row").filter({ hasText: q }),
    ).toBeVisible();
  }

  await page.goto("/");
  const faq = page.getByTestId("faq-list").getByText(question);
  await faq.scrollIntoViewIfNeeded();
  await faq.click();
  await expect(
    page
      .getByTestId("faq-list")
      .getByText("Sim, mesmo em frente à clínica.")
      .first(),
  ).toBeVisible();
  await expect(page.getByText(pilatesQ)).toHaveCount(0);
  await expect(page.getByTestId("site-insurers")).toContainText(insurer);
  // Vai para o Google como FAQPage.
  const ld = await page
    .locator('script[type="application/ld+json"]')
    .allTextContents();
  expect(ld.some((t) => t.includes('"FAQPage"') && t.includes(question))).toBe(
    true,
  );

  await page.goto("/pilates");
  await expect(page.getByTestId("faq-list")).toContainText(pilatesQ);

  // Desligar: sai do site.
  await page.goto("/definicoes/site");
  const row = section.getByTestId("faq-row").filter({ hasText: question });
  await row.getByRole("button", { name: "Mudar" }).click();
  const form = section.getByTestId("faq-form");
  await form.getByRole("checkbox", { name: "Mostrar no site" }).uncheck();
  await form.getByRole("button", { name: "Guardar" }).click();
  await expect(row.getByText("Desligada")).toBeVisible();
  await page.goto("/");
  await expect(page.getByText(question)).toHaveCount(0);
});

test("horário das turmas de Pilates com os lugares livres", async ({
  page,
}, info) => {
  suffix = randomUUID().slice(0, 6);
  const name = `Turma site ${suffix}`;
  user = await signInAsNewStaff(page, "admin");
  // Dia e hora diferentes em cada projeto (correm ao mesmo tempo no mesmo estúdio).
  const day = lisbonDay(info.project.name === "desktop" ? 5 : 6);
  await page.goto("/aulas/turmas");
  await page.getByRole("button", { name: "Nova turma" }).click();
  await page.getByRole("textbox", { name: "Nome da turma" }).fill(name);
  await page
    .getByRole("combobox", { name: "Estúdio" })
    .selectOption({ label: "Estúdio B (8 lugares)" });
  await page
    .getByRole("combobox", { name: "Dia da semana" })
    .selectOption(String(isoWeekday(day)));
  await page
    .getByLabel("Hora", { exact: true })
    .fill(info.project.name === "desktop" ? "20:00" : "20:30");
  await page.getByRole("textbox", { name: /^Lugares/ }).fill("3");
  await page.getByRole("button", { name: "Criar turma" }).click();
  await expect(page.getByText("Turma criada")).toBeVisible();

  await page.goto("/pilates");
  const cls = page.getByTestId("pilates-class").filter({ hasText: name });
  await cls.scrollIntoViewIfNeeded();
  await expect(cls).toContainText("3 lugares livres");
  await expect(cls).toContainText(
    info.project.name === "desktop" ? "20:00–" : "20:30–",
  );
});
