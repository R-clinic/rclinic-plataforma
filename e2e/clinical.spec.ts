import { expect, test, type Page } from "@playwright/test";
import {
  createAgendaFixture,
  retireAgendaFixture,
  type AgendaFixture,
} from "./helpers/agenda";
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
  await retireAgendaFixture(fx);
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
  // A especialidade liga-o a todos os serviços dela (também de outros testes):
  // fica só com o deste teste.
  await sb.from("staff_services").delete().eq("staff_id", user.staffId!);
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
  await page
    .getByRole("button", { name: "Problema novo", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "Motivo do acompanhamento" })
    .fill("Lombalgia mecânica");
  await page.getByRole("button", { name: "Abrir acompanhamento" }).click();
  await expect(page.getByRole("tablist", { name: "Problemas" })).toContainText(
    "Lombalgia mecânica",
  );

  // Anamnese com o modelo proposto
  await page.getByRole("button", { name: "Novo registo" }).click();
  const form = page.getByRole("form", { name: "Novo registo" });
  await form
    .getByRole("combobox", { name: "Tipo de registo" })
    .selectOption({ label: "Anamnese" });
  // Sem «texto livre»: o modelo já vem escolhido e as perguntas à vista.
  const model = form.getByRole("combobox", { name: "Modelo de perguntas" });
  await expect(model.locator("option:checked")).toHaveText(
    "Avaliação inicial — Fisioterapia",
  );
  await expect(model.locator("option", { hasText: "texto livre" })).toHaveCount(
    0,
  );
  await form
    .getByRole("textbox", { name: "Queixas atuais / motivo da consulta" })
    .fill("Dor lombar há 3 semanas");
  // Alterações viscerais em destaque, com os órgãos a escolher (vários).
  const visceral = form.getByTestId("highlight-questions");
  await visceral.getByRole("checkbox", { name: "Rins" }).check();
  await visceral.getByRole("checkbox", { name: "Bexiga" }).check();
  await form.getByRole("button", { name: "Guardar registo" }).click();
  await expect(page.getByTestId("clinical-result")).toHaveText(
    "Registo guardado.",
  );
  const entries = page.getByRole("list", { name: "Registos" });
  await expect(entries).toContainText("Dor lombar há 3 semanas");
  await expect(entries).toContainText("Rins");
  await expect(entries).toContainText("Bexiga");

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
      includeHidden: true,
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
  await expect(
    page.getByRole("alert").filter({ hasText: "Indica o motivo" }),
  ).toBeVisible();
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
      "Avaliação inicial — Fisioterapia",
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
  await page
    .getByRole("button", { name: "Problema novo", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "Motivo do acompanhamento" })
    .fill("Dor no ombro");
  await page.getByRole("button", { name: "Abrir acompanhamento" }).click();
  await expect(page.getByTestId("clinical-result")).toHaveText(
    "Acompanhamento aberto.",
  );
  await expect(page.getByRole("tablist", { name: "Problemas" })).toContainText(
    "Dor no ombro",
  );

  // 1.º registo: abre sozinho em "Avaliação inicial", com anamnese, exame e diagnóstico.
  await page.getByRole("button", { name: "Novo registo" }).click();
  const f = page.getByRole("form", { name: "Novo registo" });
  await expect(
    f.getByRole("combobox", { name: "Tipo de registo" }),
  ).toHaveValue("assessment");
  // Estrutura da Fisioterapia: queixas, início da dor, alterações, antecedentes,
  // alterações viscerais; depois diagnóstico, objetivos, plano, prognóstico e EVA.
  await expect(
    f
      .getByRole("combobox", { name: "Modelo da anamnese" })
      .locator("option:checked"),
  ).toHaveText("Avaliação inicial — Fisioterapia");
  await f
    .getByRole("textbox", { name: "Queixas atuais / motivo da consulta" })
    .fill("Dor no ombro direito");
  await f.getByRole("textbox", { name: "Início da dor" }).fill("Há 2 meses");
  await f
    .getByRole("textbox", { name: "Alterações presentes" })
    .fill("Neer positivo");
  await f
    .getByTestId("highlight-questions")
    .getByRole("checkbox", { name: "Fígado" })
    .check();
  // O resto (medicação, exame…) fica no separador «Mais detalhes», ao lado.
  await f.getByRole("tab", { name: "Mais detalhes" }).click();
  await expect(
    f.getByRole("textbox", { name: "Queixas atuais / motivo da consulta" }),
  ).toBeHidden();
  await f.getByRole("textbox", { name: "Medicação atual" }).fill("Ibuprofeno");
  await expect(f.getByRole("tab", { name: "Mais detalhes (1)" })).toBeVisible();
  await f.getByRole("tab", { name: "Avaliação" }).click();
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
  await expect(entries).toContainText("Ibuprofeno");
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

test("utente que volta: fim com motivo, problema novo com antecedentes trazidos, reabrir o mesmo problema e linha do tempo", async ({
  page,
}) => {
  await physioFollowing(page);
  await page.goto(`/clientes/${clientId}/clinica`);
  const result = page.getByTestId("clinical-result");
  const episodes = page.getByRole("tablist", { name: "Problemas" });
  const panel = page.getByRole("region", { name: /^Acompanhamento:/ });

  async function openEpisode(title: string) {
    await page
      .getByRole("textbox", { name: "Motivo do acompanhamento" })
      .fill(title);
    await page.getByRole("button", { name: "Abrir acompanhamento" }).click();
  }

  // 1.º problema: avaliação inicial com antecedentes e medicação.
  await page
    .getByRole("button", { name: "Problema novo", exact: true })
    .click();
  await openEpisode("Dor lombar");
  await expect(result).toHaveText("Acompanhamento aberto.");
  await expect(episodes).toContainText("Dor lombar");
  await page.getByRole("button", { name: "Novo registo" }).click();
  const f = page.getByRole("form", { name: "Novo registo" });
  await f
    .getByRole("textbox", { name: "Queixas atuais / motivo da consulta" })
    .fill("Lombalgia");
  await f
    .getByRole("textbox", { name: "Antecedentes", exact: true })
    .fill("Hipertensão; Ramipril");
  await f.getByRole("button", { name: "Guardar registo" }).click();
  await expect(result).toHaveText("Registo guardado.");

  // Deixou de vir por faltas.
  await page.getByRole("button", { name: "Terminar acompanhamento" }).click();
  await page.getByRole("radio", { name: "Deixou de vir por faltas" }).check();
  await page.getByRole("button", { name: "Confirmar" }).click();
  await expect(panel).toContainText("Acompanhamento terminado.");
  await expect(episodes).toContainText("Terminado a");
  await expect(panel).toContainText("Deixou de vir por faltas");
  await episodes.getByRole("tab", { name: /Todos/ }).click();
  const timeline = page.getByTestId("timeline");
  await expect(timeline).toContainText("Dor lombar");
  await expect(timeline).toContainText("Deixou de vir por faltas");

  // Volta com outro problema: a plataforma pergunta.
  await page.getByRole("button", { name: "Novo registo" }).click();
  const choose = page.getByRole("region", {
    name: "Mesmo problema ou problema novo",
  });
  await expect(choose).toContainText("É o mesmo problema ou um problema novo?");
  await choose
    .getByRole("button", { name: "Problema novo: abrir acompanhamento" })
    .click();
  await openEpisode("Dor no joelho");
  const n = page.getByRole("form", { name: "Novo registo" });
  await expect(
    n.getByRole("combobox", { name: "Tipo de registo" }),
  ).toHaveValue("assessment");
  await expect(
    n
      .getByRole("combobox", { name: "Acompanhamento" })
      .locator("option:checked"),
  ).toHaveText("Dor no joelho");
  // Os antecedentes vêm da avaliação anterior (para confirmar); a queixa não.
  await expect(n).toContainText("vêm da anamnese de");
  await expect(
    n.getByRole("textbox", { name: "Antecedentes", exact: true }),
  ).toHaveValue("Hipertensão; Ramipril");
  const queixa = n.getByRole("textbox", {
    name: "Queixas atuais / motivo da consulta",
  });
  await expect(queixa).toHaveValue("");
  await queixa.fill("Gonalgia");
  await n.getByRole("button", { name: "Guardar registo" }).click();
  await expect(result).toHaveText("Registo guardado.");

  // Alta do joelho; depois a lombar volta: reabrir o mesmo problema → reavaliação.
  await expect(panel).toHaveAccessibleName("Acompanhamento: Dor no joelho");
  await panel.getByRole("button", { name: "Terminar acompanhamento" }).click();
  await page.getByRole("radio", { name: "Alta", exact: true }).check();
  await page.getByRole("button", { name: "Confirmar" }).click();
  await expect(panel).toContainText("Alta registada.");
  await expect(episodes).toContainText("Alta a");
  await page.getByRole("button", { name: "Novo registo" }).click();
  await choose
    .getByRole("button", { name: "Mesmo problema: reabrir «Dor lombar»" })
    .click();
  const r = page.getByRole("form", { name: "Novo registo" });
  await expect(
    r.getByRole("combobox", { name: "Tipo de registo" }),
  ).toHaveValue("reassessment");
  await expect(
    r
      .getByRole("combobox", { name: "Acompanhamento" })
      .locator("option:checked"),
  ).toHaveText("Dor lombar");
  await r.getByRole("button", { name: "Cancelar" }).click();

  // Linha do tempo: os dois problemas e a cronologia.
  await episodes.getByRole("tab", { name: /Todos/ }).click();
  await expect(timeline).toContainText("Dor no joelho");
  await expect(timeline).toContainText("Alta a");
  await timeline.getByText("Ver em lista").click();
  const list = timeline.getByRole("list", { name: "Cronologia" });
  await expect(list).toContainText("Reaberto (o mesmo problema voltou)");
  await expect(list.getByRole("listitem")).toHaveCount(7);
});
