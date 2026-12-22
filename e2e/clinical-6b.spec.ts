import { expect, test, type Page } from "@playwright/test";
import {
  createAgendaFixture,
  retireAgendaFixture,
  openAppointment,
  appointmentDocs,
  type AgendaFixture,
} from "./helpers/agenda";
import { admin } from "./helpers/portal";
import { signInAsNewStaff } from "./helpers/session";
import { hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase) {
  throw new Error("Testes da ficha clínica precisam do Supabase local.");
}
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

// Registos clínicos e consentimentos nunca se apagam: no fim os dados de
// teste ficam desligados e as contas de acesso apagadas.
let fx: AgendaFixture;
let users: TestUser[] = [];
let authIds: string[] = [];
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
  for (const id of authIds) await sb.auth.admin.deleteUser(id);
  users = [];
  authIds = [];
  await retireAgendaFixture(fx);
  await sb.from("clients").update({ is_active: false }).eq("id", clientId);
});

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
  await sb
    .from("staff_members")
    .update({ professional_id: "C-98765" })
    .eq("id", user.staffId!);
  const { error } = await sb.from("appointments").insert({
    client_id: clientId,
    service_id: fx.serviceId,
    staff_id: user.staffId!,
    starts_at: new Date(`${fx.day}T16:00:00Z`).toISOString(),
    ends_at: new Date(`${fx.day}T16:45:00Z`).toISOString(),
    allow_outside_hours: true,
  });
  if (error) throw error;
  return user;
}

test("anexo e declaração de inaptidão na ficha clínica", async ({ page }) => {
  await physioFollowing(page);
  await page.goto(`/clientes/${clientId}/clinica`);

  // Anexo: um PDF verdadeiro passa; o ficheiro abre (e a abertura fica registada).
  await page.getByRole("button", { name: "Acrescentar anexo" }).click();
  const att = page.getByRole("form", { name: "Novo anexo" });
  await att.getByRole("textbox", { name: "Título" }).fill("Ressonância lombar");
  await att.getByLabel("Ficheiro (PDF, JPEG ou PNG, até 5 MB)").setInputFiles({
    name: "rm.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4\n% teste\n"),
  });
  await att.getByRole("button", { name: "Guardar anexo" }).click();
  await expect(page.getByTestId("attachment-result")).toHaveText(
    "Anexo guardado.",
  );
  const link = page
    .getByRole("list", { name: "Anexos" })
    .getByRole("link", { name: "Abrir" });
  const res = await page.request.get((await link.getAttribute("href"))!);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("application/pdf");

  // Um ficheiro que diz ser PDF mas não é: recusado.
  await page.getByRole("button", { name: "Acrescentar anexo" }).click();
  await att.getByRole("textbox", { name: "Título" }).fill("Falso");
  await att.getByLabel("Ficheiro (PDF, JPEG ou PNG, até 5 MB)").setInputFiles({
    name: "falso.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("MZ isto não é um pdf"),
  });
  await att.getByRole("button", { name: "Guardar anexo" }).click();
  await expect(page.getByTestId("attachment-result")).toHaveText(
    "Só PDF, JPEG ou PNG.",
  );

  // Declaração de inaptidão com rascunho, emitida e pronta a imprimir.
  await page.getByRole("button", { name: "Cancelar" }).click();
  await page.getByRole("button", { name: "Novo documento" }).click();
  const doc = page.getByRole("form", { name: "Novo documento" });
  await doc
    .getByRole("combobox", { name: "Tipo" })
    .selectOption({ label: "Declaração de inaptidão temporária" });
  await doc.getByLabel("De", { exact: true }).fill("2030-03-01");
  await doc.getByLabel("Até", { exact: true }).fill("2030-03-15");
  await doc
    .getByRole("textbox", { name: "Atividade a suspender" })
    .fill("educação física");
  // O texto da inaptidão escreve-se sozinho a partir das datas e da atividade.
  await expect(doc.getByRole("textbox", { name: "Texto" })).toHaveValue(
    /suspensão de educação física entre 01\/03\/2030 e 15\/03\/2030/,
  );
  await doc.getByRole("button", { name: "Emitir e imprimir" }).click();
  const printable = page.getByTestId("printable");
  await expect(printable).toContainText("Declaração de inaptidão temporária");
  await expect(printable).toContainText(fx.clientName);
  await expect(printable).toContainText("Cédula profissional n.º C-98765");
});

test("declaração de inaptidão a partir da marcação, com duração rápida", async ({
  page,
}) => {
  const user = await physioFollowing(page);
  await page.goto(`/agenda?vista=dia&data=${fx.day}`);
  await page
    .getByRole("region", { name: user.name })
    .getByRole("button", { name: new RegExp(fx.clientName) })
    .click();
  await openAppointment(page);
  await appointmentDocs(page);
  const appt = page.getByRole("dialog", { name: fx.clientName, exact: true });
  await appt
    .getByRole("group", { name: "Declarações" })
    .getByRole("link", { name: "Declaração de inaptidão" })
    .click();

  const doc = page.getByRole("form", { name: "Novo documento" });
  await expect(doc.getByRole("combobox", { name: "Tipo" })).toHaveValue(
    "unfitness",
  );
  await expect(doc.getByLabel("De", { exact: true })).toHaveValue(fx.day);
  await doc
    .getByRole("radiogroup", { name: "Duração" })
    .getByRole("radio", { name: "2 semanas" })
    .click();
  const [y, m, d] = fx.day.split("-").map(Number);
  const end = new Date(Date.UTC(y, m - 1, d + 13)).toISOString().slice(0, 10);
  await expect(doc.getByLabel("Até", { exact: true })).toHaveValue(end);
  const pt = (k: string) =>
    `${k.slice(8, 10)}/${k.slice(5, 7)}/${k.slice(0, 4)}`;
  await doc
    .getByRole("textbox", { name: "Atividade a suspender" })
    .fill("educação física");
  await expect(doc.getByRole("textbox", { name: "Texto" })).toHaveValue(
    new RegExp(`suspensão de educação física entre ${pt(fx.day)} e ${pt(end)}`),
  );
  await doc.getByRole("button", { name: "Emitir e imprimir" }).click();
  await expect(page.getByTestId("printable")).toContainText(
    "Declaração de inaptidão temporária",
  );
});

async function openFixtureAppointment(page: Page) {
  await page.goto(`/agenda?vista=dia&data=${fx.day}`);
  await page
    .getByRole("region", { name: fx.staffName })
    .getByRole("button", { name: new RegExp(fx.clientName) })
    .first()
    .click();
  await openAppointment(page);
  await appointmentDocs(page);
  return page
    .getByRole("dialog", { name: fx.clientName, exact: true })
    .getByRole("group", { name: "Declarações" });
}

test("receção emite a declaração de inaptidão da marcação, com o nome dela e o carimbo", async ({
  page,
}) => {
  const user = await signInAsNewStaff(page, "reception");
  users.push(user);
  const decl = await openFixtureAppointment(page);
  await decl.getByRole("link", { name: "Declaração de inaptidão" }).click();

  const doc = page.getByRole("form", { name: "Novo documento" });
  await expect(doc.getByLabel("De", { exact: true })).toHaveValue(fx.day);
  await expect(doc.getByText(/^Motivo/)).toHaveCount(0);
  await doc
    .getByRole("radiogroup", { name: "Duração" })
    .getByRole("radio", { name: "1 semana" })
    .click();
  await doc
    .getByRole("textbox", { name: "Atividade a suspender" })
    .fill("educação física");
  await expect(doc.getByRole("textbox", { name: "Texto" })).toHaveValue(
    /acompanhamento de Fisioterapia[^]*recomenda-se a suspensão de educação física/,
  );
  await doc.getByRole("button", { name: "Emitir e imprimir" }).click();
  const printable = page.getByTestId("printable");
  await expect(printable).toContainText("Declaração de inaptidão temporária");
  await expect(printable).toContainText(user.name);
  // A receção não é da especialidade: assina «Pela …», sem «Fisioterapia».
  await expect(printable.locator("footer")).not.toContainText("Fisioterapia");
  await expect(printable.getByTestId("company-stamp")).toBeVisible();
});

test("receção faz o pedido de sessões; outro profissional só com motivo", async ({
  page,
}) => {
  const rec = await signInAsNewStaff(page, "reception_basic");
  users.push(rec);
  const decl = await openFixtureAppointment(page);
  await decl.getByRole("link", { name: "Pedido de sessões" }).click();
  let doc = page.getByRole("form", { name: "Novo documento" });
  await doc
    .getByRole("textbox", { name: "Sintomatologia referente a" })
    .fill("uma lombalgia");
  await doc.getByRole("button", { name: "Emitir e imprimir" }).click();
  await expect(page.getByTestId("printable")).toContainText(
    "2380 - Treino em Atividade de Vida Diária",
  );

  // Fisioterapeuta que não acompanha este utente: tem de dizer porquê.
  await page.context().clearCookies();
  const other = await signInAsNewStaff(page, "clinician");
  users.push(other);
  await admin()
    .from("staff_disciplines")
    .insert({ staff_id: other.staffId!, discipline_id: "physio" });
  // Vê a agenda de todos (exceção por pessoa), mas nunca viu este utente.
  await admin().from("staff_permission_overrides").insert({
    staff_id: other.staffId!,
    permission_code: "agenda.view_all",
    granted: true,
  });
  const decl2 = await openFixtureAppointment(page);
  await decl2.getByRole("link", { name: "Declaração de inaptidão" }).click();
  doc = page.getByRole("form", { name: "Novo documento" });
  await doc
    .getByRole("radiogroup", { name: "Duração" })
    .getByRole("radio", { name: "2 semanas" })
    .click();
  await doc.getByRole("button", { name: "Emitir e imprimir" }).click();
  await expect(doc.getByRole("alert")).toContainText("Indica o motivo");
  await doc
    .getByRole("textbox", { name: /^Motivo/ })
    .fill("Substituição da colega hoje");
  await doc.getByRole("button", { name: "Emitir e imprimir" }).click();
  await expect(page.getByTestId("printable")).toContainText(other.name);

  // Pelo endereço da ficha clínica: explica que se emite pela marcação.
  await page.goto(`/clientes/${clientId}/clinica?documento=inaptidao`);
  await expect(page.getByTestId("document-blocked")).toContainText(
    "a partir da marcação",
  );
});

test("pedido de sessões de fisioterapia a partir da marcação, com os códigos e o logótipo", async ({
  page,
}) => {
  const user = await physioFollowing(page);
  await page.goto(`/agenda?vista=dia&data=${fx.day}`);
  await page
    .getByRole("region", { name: user.name })
    .getByRole("button", { name: new RegExp(fx.clientName) })
    .click();
  await openAppointment(page);
  await appointmentDocs(page);
  await page
    .getByRole("dialog", { name: fx.clientName, exact: true })
    .getByRole("group", { name: "Declarações" })
    .getByRole("link", { name: "Pedido de sessões" })
    .click();

  const doc = page.getByRole("form", { name: "Novo documento" });
  await expect(doc.getByRole("combobox", { name: "Tipo" })).toHaveValue(
    "session_request",
  );
  await expect(
    doc.getByRole("spinbutton", { name: "N.º de sessões" }),
  ).toHaveValue("20");
  await doc.getByRole("spinbutton", { name: "N.º de sessões" }).fill("12");
  await doc
    .getByRole("textbox", { name: "Sintomatologia referente a" })
    .fill("uma tendinopatia");
  await expect(doc.getByRole("textbox", { name: "Texto" })).toHaveValue(
    new RegExp(
      `^Peço, atenciosamente, 12 sessões de fisioterapia em nome de ${fx.clientName}, por apresentar sintomatologia referente a uma tendinopatia,`,
    ),
  );
  await doc.getByRole("button", { name: "Emitir e imprimir" }).click();
  const printable = page.getByTestId("printable");
  await expect(printable).toContainText("Pedido de sessões de fisioterapia");
  await expect(printable).toContainText(
    "2380 - Treino em Atividade de Vida Diária",
  );
  await expect(printable).toContainText(
    "2343 - Massagem Manual de mais de uma região",
  );
  await expect(printable.getByRole("img", { name: "Rclinic" })).toBeVisible();
});

test("consentimento assinado no tablet pela receção", async ({ page }) => {
  const user = await signInAsNewStaff(page, "reception");
  users.push(user);
  await page.goto(`/clientes/${clientId}?separador=comunicacoes`);
  await page
    .getByRole("link", { name: "Recolher assinatura (tablet)" })
    .click();
  await expect(
    page.getByRole("article", { name: "Texto a assinar" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Li e assino" }),
  ).toBeDisabled();
  const pad = page.getByRole("img", { name: "Área de assinatura" });
  await pad.scrollIntoViewIfNeeded();
  const box = (await pad.boundingBox())!;
  await page.mouse.move(box.x + 30, box.y + 100);
  await page.mouse.down();
  await page.mouse.move(box.x + 120, box.y + 60, { steps: 8 });
  await page.mouse.move(box.x + 220, box.y + 120, { steps: 8 });
  await page.mouse.up();
  await page.getByRole("button", { name: "Li e assino" }).click();
  await expect(
    page.getByText("Consentimento assinado e guardado."),
  ).toBeVisible();
  await expect(page.getByTestId("printable")).toContainText(fx.clientName);
  await expect(
    page.getByRole("img", { name: `Assinatura de ${fx.clientName}` }),
  ).toBeVisible();

  await page.getByRole("link", { name: `← ${fx.clientName}` }).click();
  await page.getByRole("link", { name: "Consentimentos e mensagens" }).click();
  await expect(
    page.getByRole("list", { name: "Consentimentos assinados" }),
  ).toContainText("v1");
});

test("questionário: o utente preenche no portal e o profissional passa para a ficha", async ({
  page,
  browser,
}) => {
  const sb = admin();
  await sb.from("portal_settings").update({ is_open: true }).eq("id", true);
  const email = `quest-${fx.suffix}@teste.pt`;
  const password = "ClienteTeste2026";
  const { data: u, error } = await sb.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error) throw error;
  authIds.push(u.user.id);
  await sb
    .from("clients")
    .update({ user_id: u.user.id, email })
    .eq("id", clientId);

  // Fisioterapeuta com uma consulta futura com o utente.
  const ctx = await browser.newContext();
  const staffPage = await ctx.newPage();
  const physio = await signInAsNewStaff(staffPage, "clinician");
  users.push(physio);
  await sb
    .from("staff_disciplines")
    .insert({ staff_id: physio.staffId!, discipline_id: "physio" });
  // A especialidade liga-o a todos os serviços dela (também de outros testes):
  // fica só com o deste teste.
  await sb.from("staff_services").delete().eq("staff_id", physio.staffId!);
  await sb
    .from("staff_services")
    .insert({ staff_id: physio.staffId!, service_id: fx.serviceId });
  const start = new Date(Date.now() + 3 * 86_400_000);
  const { data: appt } = await sb
    .from("appointments")
    .insert({
      client_id: clientId,
      service_id: fx.serviceId,
      staff_id: physio.staffId!,
      starts_at: start.toISOString(),
      ends_at: new Date(start.getTime() + 45 * 60000).toISOString(),
      allow_outside_hours: true,
    })
    .select("id")
    .single();

  // O utente entra no portal e responde.
  await page.goto("/cliente/entrar");
  await page
    .getByRole("button", { name: "Prefiro entrar com palavra-passe" })
    .click();
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.locator("input[name=password]:visible").fill(password);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(
    page.getByRole("link", { name: "Preencher o questionário" }).first(),
  ).toBeVisible();
  await page.goto(`/cliente/questionario/${appt!.id}`);
  await page
    .getByRole("textbox", { name: "O que o traz à consulta?" })
    .fill("Dor no joelho a subir escadas");
  await page.getByRole("checkbox", { name: "Hipertensão" }).check();
  await page.getByRole("button", { name: "Enviar respostas" }).click();
  await expect(page.getByText("As respostas foram enviadas")).toBeVisible();

  // O profissional vê e passa para a ficha.
  await staffPage.goto(`/clientes/${clientId}/clinica`);
  const q = staffPage.getByRole("list", { name: "Questionários" });
  await expect(q).toContainText("Dor no joelho a subir escadas");
  await expect(q).toContainText("Hipertensão");
  await q.getByRole("button", { name: "Revi — passar para a ficha" }).click();
  await expect(staffPage.getByTestId("questionnaire-result")).toContainText(
    "passado para a ficha",
  );
  await expect(staffPage.getByRole("list", { name: "Registos" })).toContainText(
    "Respondido pelo utente no portal",
  );
  await ctx.close();
});

test("declaração de presença: só depois de o utente chegar, sem especialidade por omissão", async ({
  page,
}) => {
  const user = await signInAsNewStaff(page, "reception");
  users.push(user);
  const id = fx.appointmentIds[0];
  // Na janela da marcação o botão só fica ativo depois de "Chegou".
  await page.goto(`/agenda?vista=dia&data=${fx.day}`);
  const region = page.getByRole("region", { name: fx.staffName });
  await region
    .getByRole("button", { name: new RegExp(`10:00.*${fx.clientName}`) })
    .click();
  await openAppointment(page);
  await appointmentDocs(page);
  const decl = page
    .getByRole("dialog", { name: fx.clientName, exact: true })
    .getByRole("group", { name: "Declarações" });
  await expect(decl).toContainText(
    "A declaração de presença fica disponível depois de marcar «Chegou»",
  );
  await expect(
    decl.getByRole("link", { name: "Declaração de presença" }),
  ).toHaveCount(0);
  await page.goto(`/agenda/declaracao/${id}`);
  await expect(
    page.getByRole("alert").filter({ hasText: "Só se emite" }),
  ).toBeVisible();
  await admin().from("appointments").update({ status: "arrived" }).eq("id", id);
  await page.goto(`/agenda?vista=dia&data=${fx.day}`);
  await region
    .getByRole("button", { name: new RegExp(`10:00.*${fx.clientName}`) })
    .click();
  await openAppointment(page);
  await appointmentDocs(page);
  await expect(
    decl.getByRole("link", { name: "Declaração de presença" }),
  ).toHaveAttribute("href", `/agenda/declaracao/${id}`);
  await page.goto(`/agenda/declaracao/${id}?acompanhante=Maria%20Teste`);
  const p = page.getByTestId("printable");
  await expect(p).toContainText("Declaração de presença");
  await expect(p).toContainText(`Maria Teste esteve presente`);
  await expect(p).toContainText(`como acompanhante de ${fx.clientName}`);
  await expect(p).not.toContainText("Fisioterapia");
  await expect(p.getByRole("img", { name: "Rclinic" })).toBeVisible();
});
