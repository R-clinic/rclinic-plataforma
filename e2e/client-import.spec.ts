import { expect, test } from "@playwright/test";
import { admin } from "./helpers/portal";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase) {
  throw new Error("Testes da importação precisam do Supabase local.");
}
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

// Migração do Zappy, parte 1: importar a lista de clientes a partir do ficheiro exportado
// (dados fictícios). Repetir a importação não cria fichas a dobrar.
let user: TestUser | undefined;
let suffix = "";

test.beforeEach(() => {
  suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`.slice(-9);
});
test.afterEach(async () => {
  const sb = admin();
  const { data } = await sb
    .from("clients")
    .select("id, import_id")
    .like("legacy_ref", `Z${suffix}-%`);
  const imports = [
    ...new Set((data ?? []).map((c) => c.import_id).filter(Boolean)),
  ];
  await sb.from("clients").delete().like("legacy_ref", `Z${suffix}-%`);
  if (imports.length)
    await sb
      .from("client_imports")
      .delete()
      .in("id", imports as string[]);
  if (user) await deleteTestUser(user);
  user = undefined;
});

test("importar a lista de clientes do Zappy (CSV)", async ({ page }) => {
  user = await signInAsNewStaff(page, "admin");
  const csv = [
    "Nº;Nome;Email;Telemóvel;Aniv.;Idade;Última Marcação (dias);Segmento",
    `Z${suffix}-1;Ana Importada ${suffix};ana${suffix}@mail.pt;912 000 111;02/05/1980;46;30;`,
    `Z${suffix}-2;Bruno Importado ${suffix};;12345;02/05;;400;`,
    `Z${suffix}-1;Ana Repetida ${suffix};;;;;;`,
    `Z${suffix}-3;;sem@nome.pt;;;;;`,
  ].join("\r\n");
  const file = {
    name: "clientes-zappy.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv, "utf8"),
  };

  await page.goto("/definicoes/importar");
  await page
    .getByLabel("Ficheiro exportado do Zappy (.xlsx ou .csv)")
    .setInputFiles(file);
  const columns = page.getByRole("region", { name: "Colunas do ficheiro" });
  await expect(
    columns.getByRole("combobox", { name: "Coluna «Nome»" }),
  ).toHaveValue("fullName");
  await expect(
    columns.getByRole("combobox", { name: "Coluna «Última Marcação (dias)»" }),
  ).toHaveValue("lastVisitDays");
  await expect(
    columns.getByRole("combobox", { name: "Coluna «Idade»" }),
  ).toHaveValue("ignore");
  await columns
    .getByRole("button", { name: "Ver o que vai ser importado" })
    .click();

  const summary = page.getByTestId("import-summary");
  await expect(summary).toContainText("2 fichas novas a criar");
  await expect(summary).toContainText("1 n.º do Zappy repetido no ficheiro");
  await expect(summary).toContainText("1 linha sem nome");
  const problems = page.getByTestId("import-problems");
  await expect(problems).toContainText("Número inválido");
  await expect(problems).toContainText("Só dia e mês");

  await page.getByRole("button", { name: "Importar 2 fichas" }).click();
  await expect(page.getByTestId("import-result")).toContainText(
    "Fichas criadas: 2",
  );
  await expect(page.getByTestId("import-history").first()).toContainText(
    "2 fichas criadas de 4 linhas",
  );

  // Na lista de clientes: a última vinda do Zappy decide o estado.
  await page.goto(
    `/clientes?q=${encodeURIComponent(`Ana Importada ${suffix}`)}`,
  );
  await expect(page.getByTestId("client-row")).toHaveCount(1);
  await expect(page.getByTestId("client-row")).toContainText("Ativo");
  await page.goto(
    `/clientes?q=${encodeURIComponent(`Bruno Importado ${suffix}`)}`,
  );
  await expect(page.getByTestId("client-row")).toContainText("Perdido");

  // Repetir a importação: nada a dobrar.
  await page.goto("/definicoes/importar");
  await page
    .getByLabel("Ficheiro exportado do Zappy (.xlsx ou .csv)")
    .setInputFiles(file);
  await page
    .getByRole("button", { name: "Ver o que vai ser importado" })
    .click();
  await expect(page.getByTestId("import-summary")).toContainText(
    "0 fichas novas a criar",
  );
  await expect(page.getByTestId("import-summary")).toContainText(
    "2 já estão na plataforma",
  );
  await expect(
    page.getByRole("button", { name: "Importar 0 fichas" }),
  ).toBeDisabled();
});
