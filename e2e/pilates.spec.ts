import { randomUUID } from "node:crypto";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase)
  throw new Error("Testes do Pilates precisam do Supabase local.");
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

const sb = () =>
  createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    {
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );

/** Dia (AAAA-MM-DD) daqui a n dias, em Lisboa. */
function lisbonDay(n: number) {
  const d = new Date(Date.now() + n * 86400000);
  return d.toLocaleDateString("sv-SE", { timeZone: "Europe/Lisbon" });
}
const isoWeekday = (day: string) =>
  ((new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;

let user: TestUser | undefined;
let suffix = "";
let clientIds: string[] = [];

async function makeClient(name: string) {
  const { data, error } = await sb()
    .from("clients")
    .insert({ full_name: name })
    .select("id")
    .single();
  if (error) throw error;
  clientIds.push(data.id);
  return data.id as string;
}

async function pick(scope: Locator, name: string) {
  await scope.getByRole("textbox", { name: "Procurar cliente" }).fill(name);
  await scope.getByRole("button", { name: new RegExp(name) }).click();
}

test.afterEach(async () => {
  const admin = sb();
  // Termina lugares fixos e desliga as turmas de teste (as aulas futuras são canceladas).
  const { data: t } = await admin
    .from("class_templates")
    .select("id")
    .like("name", `%${suffix}`);
  for (const { id } of t ?? []) {
    const { data: m } = await admin
      .from("class_memberships")
      .select("id")
      .eq("template_id", id)
      .is("ends_on", null);
    for (const x of m ?? [])
      await admin.rpc("pilates_end_membership", {
        p_membership: x.id,
        p_last_day: lisbonDay(0),
      });
    await admin
      .from("class_templates")
      .update({ is_active: false })
      .eq("id", id);
  }
  // Os registos de pagamentos/reposições não se apagam: as fichas de teste ficam desativadas.
  if (clientIds.length)
    await admin
      .from("clients")
      .update({ is_active: false })
      .in("id", clientIds);
  clientIds = [];
  if (user) await deleteTestUser(user).catch(() => undefined);
  user = undefined;
});

async function createTemplate(
  page: Page,
  name: string,
  day: string,
  time: string,
) {
  await page.goto("/aulas/turmas");
  await page.getByRole("button", { name: "Nova turma" }).click();
  await page.getByRole("textbox", { name: "Nome da turma" }).fill(name);
  await page
    .getByRole("combobox", { name: "Estúdio" })
    .selectOption({ label: "Estúdio B (8 lugares)" });
  await page
    .getByRole("combobox", { name: "Dia da semana" })
    .selectOption(String(isoWeekday(day)));
  await page.getByLabel("Hora", { exact: true }).fill(time);
  await page.getByRole("textbox", { name: /^Lugares/ }).fill("2");
  await page.getByRole("button", { name: "Criar turma" }).click();
}

test("turma, lugar fixo, aula cheia e lista de espera", async ({
  page,
}, info) => {
  suffix = randomUUID().slice(0, 6);
  const [fixa, avulsa, espera] = [
    `Fixa ${suffix}`,
    `Avulsa ${suffix}`,
    `Espera ${suffix}`,
  ];
  for (const n of [fixa, avulsa, espera]) await makeClient(n);
  user = await signInAsNewStaff(page, "admin");

  // Dia e hora diferentes em cada projeto (correm ao mesmo tempo no mesmo estúdio).
  const day = lisbonDay(info.project.name === "desktop" ? 3 : 4);
  const name = `Pilates e2e ${suffix}`;
  await createTemplate(
    page,
    name,
    day,
    info.project.name === "desktop" ? "21:00" : "21:30",
  );
  await expect(page.getByText("Turma criada")).toBeVisible();

  const turma = page
    .getByRole("list", { name: "Turmas" })
    .getByRole("listitem")
    .filter({ hasText: name })
    .first();
  await turma.getByRole("button", { name: "Alunos fixos" }).click();
  await pick(turma, fixa);
  await turma.getByRole("button", { name: "Dar lugar fixo" }).click();
  await expect(page.getByTestId("members-result")).toContainText(
    "Lugar fixo criado",
  );
  await expect(
    turma.getByRole("list", { name: `Alunos fixos de ${name}` }),
  ).toContainText(fixa);

  await page.goto(`/aulas?semana=${day}`);
  const card = page.getByRole("link", { name: new RegExp(name) });
  await expect(card).toContainText("1/2");
  await card.click();
  await expect(page.getByRole("heading", { level: 2, name })).toBeVisible();
  const inscritos = page.getByRole("list", { name: "Inscritos" });
  await expect(inscritos).toContainText(fixa);
  await expect(inscritos).toContainText("Fixo");

  await pick(page.getByRole("region", { name: "Juntar aluno" }), avulsa);
  await page.getByRole("button", { name: "Inscrever" }).click();
  await expect(page.getByTestId("session-result")).toHaveText("Inscrito.");
  await expect(inscritos).toContainText(avulsa);

  const cheia = page.getByRole("region", {
    name: "Aula cheia — lista de espera",
  });
  await pick(cheia, espera);
  await cheia.getByRole("button", { name: "Pôr na lista de espera" }).click();
  await expect(
    page.getByRole("list", { name: "Lista de espera" }),
  ).toContainText(`${espera} À espera`);

  // A avulsa desmarca com antecedência → vaga oferecida ao 1.º da lista.
  page.once("dialog", (d) => d.accept());
  await inscritos
    .getByRole("listitem")
    .filter({ hasText: avulsa })
    .getByRole("button", { name: "Desmarcar" })
    .click();
  await expect(page.getByTestId("session-result")).toContainText(
    "Desmarcado a tempo",
  );
  await expect(
    page.getByRole("list", { name: "Lista de espera" }),
  ).toContainText("Vaga oferecida");
  await page.getByRole("button", { name: "Aceitar vaga" }).click();
  await expect(inscritos).toContainText(espera);
});

test("mensalidade criada e paga", async ({ page }) => {
  suffix = randomUUID().slice(0, 6);
  const nome = `Mensal ${suffix}`;
  await makeClient(nome);
  user = await signInAsNewStaff(page, "admin");
  await page.goto("/aulas/mensalidades");
  const nova = page.getByRole("region", { name: "Nova mensalidade" });
  await pick(nova, nome);
  await nova.getByRole("textbox", { name: "Preço por mês (€)" }).fill("40,00");
  await nova.getByRole("button", { name: "Criar mensalidade" }).click();
  await expect(page.getByTestId("plan-result")).toHaveText(
    "Mensalidade criada.",
  );

  const row = page
    .getByRole("list", { name: "Mensalidades" })
    .getByRole("listitem")
    .filter({ hasText: nome });
  await expect(row).toContainText("Em falta");
  await row
    .getByRole("combobox", { name: `Como pagou ${nome}` })
    .selectOption("mbway");
  await row.getByRole("button", { name: "Registar pagamento" }).click();
  await expect(row).toContainText("Pago 40,00 €");
});

test("a instrutora vê as aulas mas não as mensalidades", async ({ page }) => {
  suffix = randomUUID().slice(0, 6);
  user = await signInAsNewStaff(page, "pilates_instructor");
  await page
    .getByRole("navigation", { name: "Principal" })
    .getByRole("link", { name: "Pilates" })
    .click();
  const tabs = page.getByRole("navigation", { name: "Pilates" });
  await expect(tabs.getByRole("link", { name: "Aulas" })).toBeVisible();
  await expect(tabs.getByRole("link", { name: "Mensalidades" })).toHaveCount(0);
  await page.goto("/aulas/mensalidades");
  await expect(
    page.getByText("Não tens permissão para ver os pagamentos."),
  ).toBeVisible();
});
