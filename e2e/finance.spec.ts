import { devices, expect, test, type Page } from "@playwright/test";
import { admin } from "./helpers/portal";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase) {
  throw new Error("Testes do financeiro precisam do Supabase local.");
}
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

let user: TestUser | undefined;

// Cada execução usa um mês antigo ao acaso (as despesas e a receita são da clínica toda e
// não se apagam).
const randomMonth = () => {
  const n = Math.floor(Math.random() * 12 * 18);
  return `${2000 + Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, "0")}`;
};

test.afterEach(async () => {
  // As despesas guardam quem as registou e não se apagam: desativa-se o profissional.
  if (user) {
    if (user.staffId)
      await admin()
        .from("staff_members")
        .update({ is_active: false })
        .eq("id", user.staffId);
    await admin().auth.admin.deleteUser(user.userId);
  }
  user = undefined;
});

async function adminFlow(page: Page) {
  const m = randomMonth();
  const avenca = `Avença-teste ${Date.now().toString(36)}`;
  const sb = admin();
  // Restos de execuções interrompidas (com mais de 15 min, para não tocar num teste que
  // esteja a correr ao mesmo tempo): despesas fixas de teste ainda a correr e o que já
  // estiver neste mês.
  const stale = new Date(Date.now() - 15 * 60_000).toISOString();
  const { data: left } = await sb
    .from("expense_recurring")
    .select("id, starts_on")
    .like("description", "Avença-teste %")
    .is("ends_on", null)
    .lt("created_at", stale);
  for (const r of left ?? []) {
    await sb
      .from("expense_recurring")
      .update({ ends_on: r.starts_on })
      .eq("id", r.id);
    await sb
      .from("expenses")
      .update({ voided_at: new Date().toISOString(), void_reason: "teste" })
      .eq("recurring_id", r.id)
      .is("voided_at", null);
  }
  await sb
    .from("expenses")
    .update({ voided_at: new Date().toISOString(), void_reason: "teste" })
    .eq("month", `${m}-01`)
    .is("voided_at", null);
  const { data: c } = await sb
    .from("clients")
    .insert({ full_name: "Cliente Financeiro" })
    .select("id")
    .single();
  // Receita de execuções anteriores no mesmo mês (os pagamentos não se apagam).
  const { data: old } = await sb
    .from("manual_payments")
    .select("amount_cents")
    .is("voided_at", null)
    .gte("paid_on", `${m}-01`)
    .lte("paid_on", `${m}-28`);
  const revenue = 200000 + (old ?? []).reduce((a, p) => a + p.amount_cents, 0);
  const eur = (c: number) =>
    new Intl.NumberFormat("pt-PT", {
      style: "currency",
      currency: "EUR",
    }).format(c / 100);
  await sb.from("manual_payments").insert({
    client_id: c!.id,
    kind: "other",
    amount_cents: 200000,
    method: "cash",
    paid_on: `${m}-15`,
  });
  user = await signInAsNewStaff(page, "admin");
  await page.goto(`/relatorios/despesas?mes=${m}`);
  await expect(page.getByRole("link", { name: "Financeiro" })).toBeVisible();

  const form = page.getByRole("form", { name: "Nova despesa" });
  const add = async (
    cat: string,
    desc: string,
    value: string,
    repeat = false,
  ) => {
    await form.getByLabel("Data").fill(`${m}-10`);
    await form.getByLabel("Categoria").selectOption({ label: cat });
    await form.getByLabel("Descrição / fornecedor").fill(desc);
    await form.getByLabel("Valor pago, com IVA (€)").fill(value);
    if (repeat) await form.getByLabel(/Repete-se todos os meses/).check();
    await form.getByRole("button", { name: "Guardar despesa" }).click();
    await expect(page.getByTestId("expense-msg")).toContainText("guardada");
  };
  await add("Renda", "Renda teste", "500,00");
  await add("Material clínico e consumíveis", "Material teste", "100");
  await add("Contabilidade e serviços", avenca, "200", true);
  await expect(page.getByTestId("expenses-total")).toHaveText("800,00 €");

  // Anular com motivo.
  await page.getByRole("button", { name: "Anular Material teste" }).click();
  await page
    .getByLabel("Motivo para anular Material teste")
    .fill("Valor errado");
  await page.getByRole("button", { name: "Confirmar" }).click();
  await expect(page.getByTestId("expenses-total")).toHaveText("700,00 €");
  await page.getByText(/^Anuladas \(/).click();
  await expect(page.getByText("Anulada: Valor errado").first()).toBeVisible();

  // A despesa fixa pára no próprio mês (os meses seguintes ficam anulados).
  await page.getByRole("button", { name: `Parar ${avenca}` }).click();
  await page.getByLabel(`Último mês de ${avenca}`).fill(m);
  await page.getByRole("button", { name: "Confirmar" }).click();
  await expect(page.getByText("Despesa fixa parada.")).toBeVisible();
  await expect(page.getByTestId("expenses-total")).toHaveText("700,00 €");

  // Financeiro: 2000 € de receita − 700 € = 1300 € de EBITDA (65 %).
  await page.getByRole("link", { name: "Financeiro" }).click();
  await page.goto(`/relatorios/financeiro?periodo=mes&data=${m}-01`);
  await expect(page.getByTestId("kpi-revenue")).toHaveText(eur(revenue));
  await expect(page.getByTestId("kpi-expenses")).toHaveText("700,00 €");
  await expect(page.getByTestId("kpi-ebitda")).toHaveText(eur(revenue - 70000));
  if (revenue === 200000)
    await expect(page.getByTestId("kpi-margin")).toHaveText("65 %");
  await expect(page.getByTestId("finance-accounts")).toContainText("Renda");
  const csv = await page.request.get(
    `/relatorios/financeiro/csv?periodo=mes&data=${m}-01`,
  );
  expect(csv.status()).toBe(200);
  const ebitda = ((revenue - 70000) / 100).toFixed(2).replace(".", ",");
  expect(await csv.text()).toContain(`EBITDA;${ebitda};${ebitda}`);

  // Importar o ficheiro do contabilista: substitui o que estava no mês.
  await page.goto(`/relatorios/despesas?mes=${m}`);
  await page.getByText("Importar do contabilista (Excel)").click();
  await page
    .getByLabel("Ficheiro do contabilista (Excel .xlsx ou CSV)")
    .setInputFiles({
      name: "gastos.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        "Balancete\nConta;Descrição;Débito\n63;Gastos com o pessoal;1.000,00\n12;Banco;50\n",
      ),
    });
  await page.getByRole("button", { name: "Ver o que vai entrar" }).click();
  await expect(page.getByTestId("import-preview")).toContainText(
    "63 Gastos com o pessoal",
  );
  await page.getByRole("button", { name: /Importar 1 despesas/ }).click();
  await expect(page.getByTestId("import-msg")).toContainText(
    "1 despesas importadas",
  );
  await expect(page.getByTestId("expenses-total")).toHaveText("1000,00 €");
}

// As despesas fixas criam linhas em todos os meses até hoje: os testes correm um de cada
// vez, no fim (projeto "global"), no computador e no telemóvel.
test.describe.configure({ mode: "serial" });

test("administrador regista despesas e vê o EBITDA (computador)", async ({
  page,
}) => {
  await adminFlow(page);
});

test.describe("telemóvel", () => {
  const { defaultBrowserType: _ignored, ...pixel } = devices["Pixel 7"];
  void _ignored;
  test.use(pixel);
  test("administrador regista despesas e vê o EBITDA (telemóvel)", async ({
    page,
  }) => {
    await adminFlow(page);
  });
});

test("a receção não vê o financeiro", async ({ page }) => {
  user = await signInAsNewStaff(page, "reception");
  const rec = user;
  user = undefined;
  await page.goto("/relatorios/financeiro");
  await expect(
    page.getByText("O relatório financeiro é só para o administrador."),
  ).toBeVisible();
  await page.goto("/relatorios/despesas");
  await expect(
    page.getByText("As despesas são só para o administrador."),
  ).toBeVisible();
  await deleteTestUser(rec);
});
