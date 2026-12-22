import { expect, test, type Page } from "@playwright/test";
import {
  createAgendaFixture,
  openAppointment,
  type AgendaFixture,
} from "./helpers/agenda";
import { createClient } from "@supabase/supabase-js";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";
import { mainNav } from "./helpers/nav";

if (process.env.CI && !hasSupabase) {
  throw new Error(
    "Testes de clientes precisam do Supabase local (variáveis em falta no CI).",
  );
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

/** Campo de texto visível pelo nome (o Next guarda páginas antigas escondidas). */
const box = (page: Page, name: string) =>
  page.getByRole("textbox", { name, exact: true });

test("criar um cliente: erros explicados, depois guardado e encontrado na pesquisa", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "reception");
  await (await mainNav(page)).getByRole("link", { name: "Clientes" }).click();
  await expect(page.getByRole("heading", { name: "Clientes" })).toBeVisible();
  await page.getByRole("link", { name: "Novo cliente" }).click();

  const name = `Ana Nova ${fx.suffix}`;
  await box(page, "Nome completo").fill(name);
  await box(page, "Telemóvel").fill("93 111 22 33");
  await box(page, "NIF").fill("123456780"); // algarismo de controlo errado
  await box(page, "Código postal").fill("3840");
  await page.getByRole("button", { name: "Criar cliente" }).click();
  await expect(page.getByTestId("client-form-error")).toHaveText(
    "Corrige os campos assinalados.",
  );
  await expect(
    page.getByText("NIF inválido (confirma os 9 algarismos)."),
  ).toBeVisible();
  await expect(page.getByText("Formato 0000-000.")).toBeVisible();

  await box(page, "NIF").fill("123456789");
  await box(page, "Código postal").fill("3840385");
  await box(page, "Localidade").fill("Vagos");
  await page.getByRole("button", { name: "Criar cliente" }).click();

  await expect(page.getByRole("heading", { name })).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("Ficha guardada.");
  const data = page.getByRole("region", { name: "Dados da ficha" });
  await expect(data).toContainText("+351 931 112 233");
  await expect(data).toContainText("123456789");
  await expect(data).toContainText("3840-385 Vagos");

  // Encontrar pelo telemóvel escrito de outra forma
  await page.getByRole("link", { name: "← Clientes" }).click();
  await page
    .getByRole("searchbox", { name: "Procurar clientes" })
    .fill("931112233");
  await page.getByRole("button", { name: "Procurar" }).click();
  await expect(
    page
      .getByRole("list", { name: "Lista de clientes" })
      .getByRole("link", { name: new RegExp(name) }),
  ).toBeVisible();
});

test("aviso de ficha duplicada (mesmo telemóvel) e guardar na mesma", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "reception");
  await page.goto("/clientes/novo");
  await box(page, "Nome completo").fill(`Irmão ${fx.suffix}`);
  await box(page, "Telemóvel").fill(fx.clientPhone); // o do cliente do fixture
  await page.getByRole("button", { name: "Criar cliente" }).click();
  const err = page.getByTestId("client-form-error");
  await expect(err).toContainText("Já existe uma ficha com dados iguais.");
  await expect(err.getByRole("link", { name: fx.clientName })).toBeVisible();
  await expect(err).toContainText("mesmo telemóvel");
  await page
    .getByRole("button", { name: "É outra pessoa — guardar na mesma" })
    .click();
  await expect(
    page.getByRole("heading", { name: `Irmão ${fx.suffix}` }),
  ).toBeVisible();
});

test("editar, desativar e reativar a ficha; marcações aparecem na ficha", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "reception");
  await page.goto(`/clientes?q=${encodeURIComponent(fx.clientName)}`);
  await page.getByRole("link", { name: new RegExp(fx.clientName) }).click();
  await expect(
    page.getByRole("heading", { name: fx.clientName }),
  ).toBeVisible();
  // As duas marcações do fixture (hoje às 10:00 e 14:00), no separador Marcações
  await page.getByRole("link", { name: "Marcações", exact: true }).click();
  const all = page
    .getByRole("region", { name: "Próximas marcações" })
    .or(page.getByRole("region", { name: "Últimas marcações" }));
  await expect(all.getByRole("listitem")).toHaveCount(2);

  await page.getByRole("link", { name: "Editar" }).click();
  await box(page, "Localidade").fill("Ílhavo");
  await box(page, "Observação na agenda").fill("Prefere de manhã");
  await page.getByRole("combobox", { name: "Sexo" }).selectOption("female");
  await box(page, "Profissão").fill("Professora");
  await page.getByRole("button", { name: "Guardar alterações" }).click();
  await expect(page.getByRole("status")).toHaveText("Ficha guardada.");
  await expect(
    page.getByRole("region", { name: "Dados da ficha" }),
  ).toContainText("Ílhavo");
  await expect(
    page.getByRole("region", { name: "Dados da ficha" }),
  ).toContainText("Observação na agendaPrefere de manhã");
  await expect(
    page.getByRole("region", { name: "Dados da ficha" }),
  ).toContainText("SexoFeminino");
  await expect(
    page.getByRole("region", { name: "Dados da ficha" }),
  ).toContainText("ProfissãoProfessora");

  await page.getByTestId("client-more").locator("summary").click();
  await page.getByRole("button", { name: "Desativar ficha" }).click();
  await page.getByRole("button", { name: "Sim, desativar" }).click();
  await expect(page.getByText("Ficha desativada")).toBeVisible();

  await page.goto(`/clientes?q=${encodeURIComponent(fx.clientName)}`);
  await expect(
    page.getByText("Nenhum cliente com estes filtros."),
  ).toBeVisible();
  // A troca para "desativados" mantém a pesquisa
  await page
    .getByRole("navigation", { name: "Filtros" })
    .getByRole("link", { name: "Desativados" })
    .click();
  await expect(page).toHaveURL(/estado=inativos/);
  await expect(
    page.getByRole("searchbox", { name: "Procurar clientes" }),
  ).toHaveValue(fx.clientName);
  await page.getByRole("link", { name: new RegExp(fx.clientName) }).click();
  await page.getByRole("button", { name: "Reativar ficha" }).click();
  await expect(page.getByText("Ficha desativada")).toBeHidden();
});

test("profissional de saúde: vê as fichas mas não as altera", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "clinician");
  await page.goto(`/clientes?q=${encodeURIComponent(fx.clientName)}`);
  await expect(page.getByRole("link", { name: "Novo cliente" })).toHaveCount(0);
  await page.getByRole("link", { name: new RegExp(fx.clientName) }).click();
  await expect(
    page.getByRole("heading", { name: fx.clientName }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Editar" })).toHaveCount(0);
  await page.goto("/clientes/novo");
  await expect(
    page.getByText("Não tens permissão para criar fichas de clientes."),
  ).toBeVisible();
});

test("da marcação na agenda para a ficha do cliente", async ({ page }) => {
  user = await signInAsNewStaff(page, "reception");
  await page.goto(`/agenda?vista=dia&data=${fx.day}`);
  await page
    .getByRole("region", { name: fx.staffName })
    .getByRole("button", { name: new RegExp(`10:00.*${fx.clientName}`) })
    .click();
  await openAppointment(page);
  await page.getByRole("link", { name: "Abrir ficha do cliente" }).click();
  await expect(page).toHaveURL(/\/clientes\/[0-9a-f-]{36}$/);
  await expect(
    page.getByRole("heading", { name: fx.clientName }),
  ).toBeVisible();
});

test("lista de clientes: estado, idade, aniversário, filtros e exportar", async ({
  page,
}) => {
  const sb = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Lisbon",
  }).format(new Date());
  const lost = `Lista Perdido ${fx.suffix}`;
  const potential = `Lista Potencial ${fx.suffix}`;
  const { data: cs, error } = await sb
    .from("clients")
    .insert([
      { full_name: lost, phone_e164: "+351919000111" },
      { full_name: potential, birth_date: `2000-${today.slice(5)}` },
    ])
    .select("id, full_name");
  if (error) throw error;
  // Veio há um ano (e não tem nada marcado): perdido.
  const lostId = cs.find((c) => c.full_name === lost)!.id;
  const yearAgo = new Date(Date.now() - 365 * 86400_000);
  yearAgo.setUTCHours(10, 0, 0, 0);
  const { error: e2 } = await sb.from("appointments").insert({
    client_id: lostId,
    service_id: fx.serviceId,
    staff_id: fx.staffId,
    starts_at: yearAgo.toISOString(),
    ends_at: new Date(yearAgo.getTime() + 45 * 60_000).toISOString(),
    status: "completed",
    allow_outside_hours: true,
    allow_overlap: true,
  });
  if (e2) throw e2;

  user = await signInAsNewStaff(page, "admin");
  await page.goto(`/clientes?q=${fx.suffix}`);
  const list = page.getByRole("list", { name: "Lista de clientes" });
  const lostRow = list.getByRole("link", { name: new RegExp(lost) });
  const potRow = list.getByRole("link", { name: new RegExp(potential) });
  await expect(lostRow).toContainText("Perdido");
  await expect(lostRow).toContainText("+351 919 000 111");
  await expect(potRow).toContainText("Potencial");
  await expect(potRow).toContainText(
    `${Number(today.slice(0, 4)) - 2000} anos`,
  );
  await expect(potRow).toContainText("Faz anos hoje");

  const filters = page.getByRole("navigation", { name: "Filtros" });
  await filters.getByRole("link", { name: "Perdidos" }).click();
  await expect(page).toHaveURL(/estado=perdidos/);
  await expect(lostRow).toBeVisible();
  await expect(list.getByTestId("client-row")).toHaveCount(1);
  await expect(page.getByText("não vem há mais de 6 meses")).toBeVisible();
  await filters.getByRole("link", { name: "Todos" }).click();
  await expect(page).not.toHaveURL(/estado=/);
  await filters.getByRole("link", { name: "Fazem anos este mês" }).click();
  await expect(page).toHaveURL(/anos=1/);
  await expect(list.getByTestId("client-row")).toHaveCount(1);
  await expect(potRow).toBeVisible();
  await filters.getByRole("link", { name: "Fazem anos este mês" }).click();
  await expect(page).not.toHaveURL(/anos=1/);
  await page.getByRole("link", { name: "Letra L" }).click();
  await expect(page).toHaveURL(/letra=L/);
  await expect(list.getByTestId("client-row")).toHaveCount(2);

  // Exportar: as duas fichas da letra L, com os contactos.
  const href = await page
    .getByRole("link", { name: "Exportar (Excel)" })
    .getAttribute("href");
  const res = await page.request.get(href!);
  expect(res.status()).toBe(200);
  const csv = await res.text();
  expect(csv).toContain("Telemóvel");
  expect(csv).toContain(`${lost};`);
  expect(csv).toContain("+351 919 000 111");
  expect(csv).toContain(`${potential};`);
  expect(csv).not.toContain(fx.clientName);
});

test("a receção não exporta a lista de clientes", async ({ page }) => {
  user = await signInAsNewStaff(page, "reception");
  await page.goto(`/clientes?q=${fx.suffix}`);
  await expect(
    page.getByRole("list", { name: "Lista de clientes" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Exportar (Excel)" }),
  ).toHaveCount(0);
  const res = await page.request.get("/clientes/exportar");
  expect(res.status()).toBe(403);
});

test("juntar fichas repetidas: tudo passa para a que fica", async ({
  page,
}) => {
  const sb = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  // Ficha repetida: mesmo telemóvel, com NIF e uma consulta já feita.
  const dupName = `Repetida ${fx.suffix}`;
  const { data: dup, error } = await sb
    .from("clients")
    .insert({
      full_name: dupName,
      phone_e164: `+351${fx.clientPhone}`,
      nif: "123456789",
    })
    .select("id")
    .single();
  if (error) throw error;
  const past = new Date(Date.now() - 20 * 86400_000);
  past.setUTCHours(10, 0, 0, 0);
  const { error: e2 } = await sb.from("appointments").insert({
    client_id: dup.id,
    service_id: fx.serviceId,
    staff_id: fx.staffId,
    starts_at: past.toISOString(),
    ends_at: new Date(past.getTime() + 45 * 60_000).toISOString(),
    status: "completed",
    allow_outside_hours: true,
    allow_overlap: true,
  });
  if (e2) throw e2;

  try {
    user = await signInAsNewStaff(page, "admin");
    await page.goto(`/clientes/${fx.clientId}`);
    await page.getByTestId("client-more").locator("summary").click();
    await page.getByRole("link", { name: "Juntar fichas" }).click();
    await page
      .getByRole("region", { name: "Fichas parecidas" })
      .getByRole("link", { name: new RegExp(dupName) })
      .click();
    await expect(page.getByRole("region", { name: dupName })).toContainText(
      "Marcações: 1",
    );
    await expect(
      page.getByRole("region", { name: fx.clientName }),
    ).toContainText("Marcações: 2");
    const juntar = page.getByRole("button", { name: "Juntar fichas" });
    await expect(juntar).toBeDisabled();
    await page.getByRole("checkbox", { name: /mesma pessoa/ }).check();
    await juntar.click();

    await expect(page).toHaveURL(
      new RegExp(`/clientes/${fx.clientId}\\?juntou=1`),
    );
    await expect(page.getByRole("status")).toContainText("Fichas juntas");
    await expect(
      page.getByRole("region", { name: "Dados da ficha" }),
    ).toContainText("123456789");
    await page.getByRole("link", { name: "Marcações", exact: true }).click();
    const all = page
      .getByRole("region", { name: "Próximas marcações" })
      .or(page.getByRole("region", { name: "Últimas marcações" }));
    await expect(all.getByRole("listitem")).toHaveCount(3);

    // A ficha repetida fica desativada e aponta para a que ficou.
    await page.goto(`/clientes/${dup.id}`);
    await expect(page.getByText("Ficha junta a outra")).toBeVisible();
    await expect(page.getByRole("link", { name: "Juntar fichas" })).toHaveCount(
      0,
    );
  } finally {
    // Limpar: o registo da junção e a ligação entre fichas (antes do cleanup).
    await sb.from("client_merges").delete().eq("merged_client_id", dup.id);
    await sb.from("clients").update({ merged_into: null }).eq("id", dup.id);
  }
});

test("a receção não junta fichas", async ({ page }) => {
  user = await signInAsNewStaff(page, "reception");
  await page.goto(`/clientes/${fx.clientId}`);
  await expect(
    page.getByRole("heading", { name: fx.clientName }),
  ).toBeVisible();
  const more = page.getByTestId("client-more");
  if (await more.count()) await more.locator("summary").click();
  await expect(page.getByRole("link", { name: "Juntar fichas" })).toHaveCount(
    0,
  );
  await page.goto(`/clientes/${fx.clientId}/juntar`);
  await expect(
    page.getByText("Não tens permissão para juntar fichas."),
  ).toBeVisible();
});
