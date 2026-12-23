import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { admin } from "./helpers/portal";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase)
  throw new Error("Testes do site precisam do Supabase local.");
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

let user: TestUser | undefined;
let suffix = "";
test.afterEach(async () => {
  // Dados de teste: no uso normal escondem-se; aqui apagam-se pela chave secreta.
  if (suffix)
    await admin().from("site_articles").delete().like("title", `%${suffix}%`);
  if (user) await deleteTestUser(user);
  user = undefined;
  suffix = "";
});

test("«Conselhos e novidades»: escrever um artigo e lê-lo no site", async ({
  page,
}) => {
  suffix = randomUUID().slice(0, 6);
  const title = `Pausas ao computador ${suffix}`;
  user = await signInAsNewStaff(page, "admin");

  await page.goto("/definicoes/site");
  const section = page.getByRole("region", { name: "Conselhos e novidades" });
  await section.getByRole("button", { name: "+ Novo artigo" }).click();
  const form = section.getByTestId("article-form");
  await form.getByLabel("Título").fill(title);
  await form
    .getByLabel("Resumo (aparece na lista e no Google)")
    .fill("Ideias simples para quem passa o dia sentado.");
  await form
    .getByLabel("Texto")
    .fill(
      "Quem trabalha sentado muitas horas pode organizar o dia com pausas curtas.\n\n## O que pode experimentar\n- Levantar-se de hora a hora\n- Ajustar a altura do ecrã\n\n<b>Sem HTML</b> aqui.",
    );
  await form
    .getByLabel("Especialidade")
    .selectOption({ label: "Fisioterapia (também na página dela)" });
  await form.getByRole("button", { name: "Publicar" }).click();
  await expect(
    section.getByTestId("article-row").filter({ hasText: title }),
  ).toBeVisible();

  // Lista, página do artigo e página da especialidade.
  await page.goto("/conselhos");
  await page.getByTestId("article-card").filter({ hasText: title }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  const body = page.getByTestId("article-body");
  await expect(
    body.getByRole("heading", { name: "O que pode experimentar" }),
  ).toBeVisible();
  await expect(body.getByRole("listitem")).toHaveCount(2);
  await expect(body).toContainText("<b>Sem HTML</b> aqui.");
  await expect(page.getByTestId("article-notice")).toContainText(
    "Não substitui a avaliação",
  );
  expect(page.url()).toMatch(/\/conselhos\/pausas-ao-computador-/);

  await page.goto("/especialidades/fisioterapia");
  await expect(
    page.getByTestId("article-card").filter({ hasText: title }),
  ).toBeVisible();

  // Esconder: sai do site, o endereço deixa de abrir o artigo.
  const url = (
    await admin()
      .from("site_articles")
      .select("slug")
      .like("title", `%${suffix}%`)
      .single()
  ).data!.slug;
  await page.goto("/definicoes/site");
  const row = section.getByTestId("article-row").filter({ hasText: title });
  await row.getByRole("button", { name: "Mudar" }).click();
  await section
    .getByTestId("article-form")
    .getByRole("checkbox", { name: "Mostrar no site" })
    .uncheck();
  await section
    .getByTestId("article-form")
    .getByRole("button", { name: "Guardar" })
    .click();
  await expect(row).toContainText("escondido");
  await page.goto(`/conselhos/${url}`);
  await expect(page.getByRole("heading", { level: 1 })).not.toHaveText(title);
});
