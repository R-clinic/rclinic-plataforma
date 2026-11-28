import { expect, test, type Page } from "@playwright/test";
import { createAgendaFixture, type AgendaFixture } from "./helpers/agenda";
import { admin } from "./helpers/portal";
import { signInAsNewStaff } from "./helpers/session";
import { hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase) {
  throw new Error("Testes da ficha clínica precisam do Supabase local.");
}
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

// Os registos clínicos nunca se apagam (nem nos testes): no fim, os dados de
// teste ficam desligados e as contas de acesso são apagadas.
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
  await sb
    .from("staff_members")
    .update({ is_active: false })
    .eq("id", fx.staffId);
  await sb.from("clients").update({ is_active: false }).eq("id", clientId);
});

/** Fisioterapeuta com uma marcação com o utente (passa a acompanhá-lo). */
async function physioFollowing(page: Page) {
  const user = await signInAsNewStaff(page, "clinician");
  users.push(user);
  const sb = admin();
  await sb
    .from("staff_disciplines")
    .insert({ staff_id: user.staffId!, discipline_id: "physio" });
  await sb
    .from("staff_services")
    .insert({ staff_id: user.staffId!, service_id: fx.serviceId });
  const { data, error } = await sb
    .from("appointments")
    .insert({
      client_id: clientId,
      service_id: fx.serviceId,
      staff_id: user.staffId!,
      starts_at: new Date(`${fx.day}T16:00:00Z`).toISOString(),
      ends_at: new Date(`${fx.day}T16:45:00Z`).toISOString(),
      allow_outside_hours: true,
    })
    .select("id")
    .single();
  if (error) throw error;
  return { user, appointmentId: data.id };
}

test("quem acompanha escreve: anamnese com modelo, sessão com EVA e mapa do corpo, alerta e acompanhamento", async ({
  page,
}) => {
  const { appointmentId } = await physioFollowing(page);
  await page.goto(`/clientes/${clientId}`);
  await page.getByRole("link", { name: "Ficha clínica" }).click();
  await expect(
    page.getByRole("heading", { name: `Ficha clínica — ${fx.clientName}` }),
  ).toBeVisible();

  // Alerta
  await page.getByRole("button", { name: "Novo alerta" }).click();
  await page.getByRole("textbox", { name: "Alerta" }).fill("Alergia ao látex");
  await page.getByRole("button", { name: "Guardar alerta" }).click();
  await expect(page.getByRole("list", { name: "Alertas" })).toContainText(
    "Alergia ao látex",
  );

  // Acompanhamento
  await page.getByRole("button", { name: "Novo acompanhamento" }).click();
  await page
    .getByRole("textbox", { name: "Motivo do acompanhamento" })
    .fill("Lombalgia mecânica");
  await page.getByRole("button", { name: "Abrir acompanhamento" }).click();
  await expect(
    page.getByRole("list", { name: "Acompanhamentos" }),
  ).toContainText("Lombalgia mecânica");

  // Anamnese com o modelo proposto
  await page.getByRole("button", { name: "Novo registo" }).click();
  const form = page.getByRole("form", { name: "Novo registo" });
  await form
    .getByRole("combobox", { name: "Tipo de registo" })
    .selectOption({ label: "Anamnese" });
  await form
    .getByRole("combobox", { name: "Modelo de perguntas" })
    .selectOption({ label: "Anamnese — Fisioterapia" });
  await form
    .getByRole("textbox", { name: "Queixa principal" })
    .fill("Dor lombar há 3 semanas");
  await form.getByRole("radio", { name: "Insidioso" }).check();
  await form.getByRole("button", { name: "Guardar registo" }).click();
  await expect(page.getByTestId("clinical-result")).toHaveText(
    "Registo guardado.",
  );
  const entries = page.getByRole("list", { name: "Registos" });
  await expect(entries).toContainText("Dor lombar há 3 semanas");
  await expect(entries).toContainText("Insidioso");

  // Registo de sessão vindo da agenda (marcação já escolhida)
  await page.goto(`/clientes/${clientId}/clinica?marcacao=${appointmentId}`);
  const s = page.getByRole("form", { name: "Novo registo" });
  await s
    .getByRole("combobox", { name: "Tipo de registo" })
    .selectOption({ label: "Registo de sessão" });
  await expect(s.getByRole("combobox", { name: "Marcação" })).toHaveValue(
    appointmentId,
  );
  await s
    .getByRole("textbox", { name: "O que se fez na sessão" })
    .fill("Mobilização lombar e exercícios de controlo motor");
  await s.getByRole("radio", { name: "EVA 6" }).check({ force: true });
  await s.locator("summary", { hasText: "Mapa do corpo" }).click();
  await s
    .getByRole("button", { name: "Mapa do corpo — costas" })
    .click({ position: { x: 40, y: 110 } });
  await expect(s.getByText("(sem nome) · costas")).toBeVisible();
  await s.getByRole("button", { name: "Guardar registo" }).click();
  await expect(page.getByTestId("clinical-result")).toHaveText(
    "Registo guardado.",
  );
  await expect(page.getByTestId("entry-vas").first()).toHaveText(
    "Dor (EVA): 6/10",
  );

  // Nas primeiras 24 h o autor pode corrigir.
  await expect(
    page.getByRole("list", { name: "Registos" }).getByRole("button", {
      name: "Corrigir",
    }),
  ).toHaveCount(2);
});

test("quem não acompanha só abre com motivo, e só lê", async ({ page }) => {
  const user = await signInAsNewStaff(page, "clinician");
  users.push(user);
  await admin()
    .from("staff_disciplines")
    .insert({ staff_id: user.staffId!, discipline_id: "physio" });
  await page.goto(`/clientes/${clientId}/clinica`);
  await expect(
    page.getByRole("heading", { name: "Não acompanhas este utente" }),
  ).toBeVisible();
  await page.getByRole("textbox", { name: "Motivo" }).fill("x");
  await page
    .getByRole("button", { name: "Abrir a ficha (fica registado)" })
    .click();
  await expect(page.getByText("Indica o motivo")).toBeVisible();
  await page
    .getByRole("textbox", { name: "Motivo" })
    .fill("Substituição da colega na sessão de hoje");
  await page
    .getByRole("button", { name: "Abrir a ficha (fica registado)" })
    .click();
  await expect(page.getByText("Só podes ler")).toBeVisible();
  await expect(page.getByRole("button", { name: "Novo registo" })).toHaveCount(
    0,
  );
});

test("a receção não tem acesso à ficha clínica", async ({ page }) => {
  const user = await signInAsNewStaff(page, "reception");
  users.push(user);
  await page.goto(`/clientes/${clientId}`);
  await expect(
    page.getByRole("heading", { name: fx.clientName }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Ficha clínica" })).toHaveCount(
    0,
  );
  await page.goto(`/clientes/${clientId}/clinica`);
  await expect(
    page.getByText("O teu acesso não inclui as fichas clínicas."),
  ).toBeVisible();
});

test("modelos: criar um modelo de anamnese com perguntas", async ({ page }) => {
  const user = await signInAsNewStaff(page, "admin");
  users.push(user);
  const name = `Anamnese teste ${fx.suffix}`;
  try {
    await page.goto("/definicoes");
    await page.getByRole("link", { name: /Modelos da ficha clínica/ }).click();
    await expect(page.getByRole("list", { name: "Modelos" })).toContainText(
      "Anamnese — Fisioterapia",
    );
    await page.getByRole("button", { name: "Novo modelo" }).click();
    const form = page.getByRole("form", { name: "Novo modelo" });
    await form.getByRole("textbox", { name: "Nome do modelo" }).fill(name);
    await form
      .getByRole("textbox", { name: "Nova pergunta" })
      .fill("Dor à noite?");
    await form.getByRole("button", { name: "Acrescentar pergunta" }).click();
    await form.getByRole("textbox", { name: "Nova pergunta" }).fill("Lado");
    await form.getByRole("button", { name: "Acrescentar pergunta" }).click();
    await form
      .getByRole("combobox", { name: "Resposta" })
      .nth(1)
      .selectOption({ label: "Escolha uma opção" });
    await form
      .getByRole("textbox", { name: "Opções (separadas por ponto e vírgula)" })
      .fill("Esquerdo; Direito; Ambos");
    await form.getByRole("button", { name: "Criar modelo" }).click();
    await expect(page.getByTestId("template-result")).toHaveText(
      "Modelo criado.",
    );
    await expect(page.getByRole("list", { name: "Modelos" })).toContainText(
      `${name}`,
    );
    await expect(page.getByRole("list", { name: "Modelos" })).toContainText(
      "2 perguntas",
    );
  } finally {
    await admin().from("clinical_templates").delete().eq("name", name);
  }
});

test("avaliação inicial estruturada; depois sessão; reavaliação começa com o diagnóstico atual", async ({
  page,
}) => {
  await physioFollowing(page);
  await page.goto(`/clientes/${clientId}/clinica`);
  await page.getByRole("button", { name: "Novo acompanhamento" }).click();
  await page
    .getByRole("textbox", { name: "Motivo do acompanhamento" })
    .fill("Dor no ombro");
  await page.getByRole("button", { name: "Abrir acompanhamento" }).click();
  await expect(page.getByTestId("clinical-result")).toHaveText(
    "Acompanhamento aberto.",
  );
  await expect(
    page.getByRole("list", { name: "Acompanhamentos" }),
  ).toContainText("Dor no ombro");

  // 1.º registo: abre sozinho em "Avaliação inicial", com anamnese, exame e diagnóstico.
  await page.getByRole("button", { name: "Novo registo" }).click();
  const f = page.getByRole("form", { name: "Novo registo" });
  await expect(
    f.getByRole("combobox", { name: "Tipo de registo" }),
  ).toHaveValue("assessment");
  await f
    .getByRole("combobox", { name: "Modelo da anamnese" })
    .selectOption({ label: "Anamnese — Fisioterapia" });
  await f
    .getByRole("textbox", { name: "Queixa principal" })
    .fill("Dor no ombro direito");
  await f
    .getByRole("combobox", { name: "Modelo de perguntas" })
    .selectOption({ label: "Avaliação — Fisioterapia" });
  await f
    .getByRole("textbox", { name: "Testes específicos" })
    .fill("Neer positivo");
  await f
    .getByRole("textbox", { name: "Diagnóstico primário" })
    .fill("Tendinopatia da coifa dos rotadores");
  await f
    .getByRole("textbox", { name: "Objetivos a curto prazo" })
    .fill("Reduzir a dor");
  await f.getByRole("textbox", { name: "N.º de sessões previsto" }).fill("10");
  await f.getByRole("radio", { name: "Favorável", exact: true }).check();
  await f.getByRole("button", { name: "Guardar registo" }).click();
  await expect(page.getByTestId("clinical-result")).toHaveText(
    "Registo guardado.",
  );
  const entries = page.getByRole("list", { name: "Registos" });
  await expect(entries).toContainText("Dor no ombro direito");
  await expect(entries).toContainText("Neer positivo");
  await expect(entries).toContainText("Tendinopatia da coifa dos rotadores");
  await expect(page.getByTestId("current-plan")).toContainText(
    "Diagnóstico: Tendinopatia da coifa dos rotadores · prognóstico favorável",
  );

  // 2.º registo: abre em "Registo de sessão".
  await page.getByRole("button", { name: "Novo registo" }).click();
  await expect(
    page
      .getByRole("form", { name: "Novo registo" })
      .getByRole("combobox", { name: "Tipo de registo" }),
  ).toHaveValue("session");
  await page.getByRole("button", { name: "Cancelar" }).click();

  // Reavaliação: começa com o diagnóstico atual; muda-se e fica o histórico.
  await page.getByRole("button", { name: "Novo registo" }).click();
  const r = page.getByRole("form", { name: "Novo registo" });
  await r
    .getByRole("combobox", { name: "Tipo de registo" })
    .selectOption({ label: "Reavaliação" });
  await expect(
    r.getByRole("textbox", { name: "Diagnóstico primário" }),
  ).toHaveValue("Tendinopatia da coifa dos rotadores");
  await r
    .getByRole("textbox", { name: "Diagnóstico primário" })
    .fill("Tendinopatia calcificante da coifa");
  await r.getByRole("button", { name: "Guardar registo" }).click();
  await expect(page.getByTestId("clinical-result")).toHaveText(
    "Registo guardado.",
  );
  await expect(page.getByTestId("current-plan")).toContainText(
    "Diagnóstico: Tendinopatia calcificante da coifa",
  );
  await page.getByText("Histórico do diagnóstico (2)").click();
  await expect(page.getByTestId("current-plan")).toContainText(
    "Tendinopatia da coifa dos rotadores",
  );
});
