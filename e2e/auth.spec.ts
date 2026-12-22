import { expect, test, type Page } from "@playwright/test";
import {
  createTestUser,
  deleteTestUser,
  hasSupabase,
  latestEmailHtml,
  type TestUser,
} from "./helpers/supabase";
import { mainNav } from "./helpers/nav";

// No CI o Supabase local tem de estar ligado: falhar em vez de saltar os testes.
if (process.env.CI && !hasSupabase) {
  throw new Error(
    "Testes de entrada precisam do Supabase local (variáveis em falta no CI).",
  );
}
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/entrar");
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByLabel("Palavra-passe").fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
}

test("a área da equipa sem sessão manda para a página de entrada", async ({
  page,
}) => {
  await page.goto("/agenda");
  await expect(page).toHaveURL(/\/entrar\?next=%2Fagenda$/);
  await expect(page.getByRole("heading", { name: "Entrar" })).toBeVisible();
});

test("palavra-passe errada mostra uma mensagem clara", async ({ page }) => {
  const user = await createTestUser("reception");
  try {
    await signIn(page, user.email, "Errada-123456");
    await expect(page.getByTestId("form-error")).toHaveText(
      "Email ou palavra-passe incorretos.",
    );
  } finally {
    await deleteTestUser(user);
  }
});

test("conta que não pertence à equipa não entra", async ({ page }) => {
  const user = await createTestUser();
  try {
    await signIn(page, user.email, user.password);
    await expect(page.getByTestId("form-error")).toHaveText(
      "Esta conta não tem acesso à área da equipa.",
    );
    await page.goto("/agenda");
    await expect(page).toHaveURL(/\/entrar/);
  } finally {
    await deleteTestUser(user);
  }
});

test("membro da equipa entra com email e palavra-passe e sai", async ({
  page,
}) => {
  const user = await createTestUser("reception");
  try {
    await signIn(page, user.email, user.password);
    await expect(page).toHaveURL(/\/agenda(\?vista=dia)?$/);
    await expect(page.getByTestId("agenda-title")).toBeVisible();
    // No telemóvel o nome e o «Sair» estão no menu ☰.
    await mainNav(page);
    await expect(
      page.getByRole("banner").getByText(user.name).filter({ visible: true }),
    ).toBeVisible();

    // As páginas do código de segurança não são usadas: voltam para a agenda.
    await page.goto("/entrar/codigo");
    await expect(page).toHaveURL(/\/agenda(\?vista=dia)?$/);

    await mainNav(page);
    await page.getByRole("button", { name: "Sair" }).click();
    await expect(page).toHaveURL(/\/entrar$/);
    await page.goto("/agenda");
    await expect(page).toHaveURL(/\/entrar\?next=/);
  } finally {
    await deleteTestUser(user);
  }
});

test("8 palavras-passe erradas seguidas bloqueiam a conta temporariamente", async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop",
    "Um teste de bloqueio por execução chega",
  );
  test.setTimeout(90_000);
  const user = await createTestUser("reception");
  try {
    for (let i = 1; i <= 7; i++) {
      await signIn(page, user.email, `Errada-${i}-Aa123`);
      await expect(page.getByTestId("form-error")).toHaveText(
        "Email ou palavra-passe incorretos.",
      );
    }
    await signIn(page, user.email, "Errada-8-Aa123");
    await expect(page.getByTestId("form-error")).toContainText(
      "bloqueada até às",
    );

    // Mesmo com a palavra-passe certa, enquanto durar o bloqueio não entra.
    await signIn(page, user.email, user.password);
    await expect(page.getByTestId("form-error")).toContainText(
      "bloqueada até às",
    );
    await expect(page).toHaveURL(/\/entrar/);
  } finally {
    await deleteTestUser(user);
  }
});

test("esqueci-me da palavra-passe: recebe o email, define uma nova e entra", async ({
  page,
  baseURL,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Um email por execução chega");
  const user: TestUser = await createTestUser("reception");
  try {
    await page.goto("/entrar");
    await expect(
      page.getByRole("link", { name: "Esqueci-me da palavra-passe" }),
    ).toHaveAttribute("href", "/entrar/recuperar");
    await page.goto("/entrar/recuperar");
    await page.getByRole("textbox", { name: "Email" }).fill(user.email);
    await page.getByRole("button", { name: "Enviar link" }).click();
    await expect(page.getByRole("status")).toContainText(
      "vais receber um link",
    );

    const html = await latestEmailHtml(user.email);
    const href = html.match(/href="([^"]*\/auth\/confirm[^"]*)"/)?.[1];
    expect(href, "link no email").toBeTruthy();
    const link = new URL(href!.replace(/&amp;/g, "&"));
    await page.goto(`${baseURL}${link.pathname}${link.search}`);

    await expect(page).toHaveURL(/\/definir-palavra-passe$/);
    await page.getByLabel("Nova palavra-passe").fill("semmaiusculas123");
    await page.getByLabel("Repetir a palavra-passe").fill("semmaiusculas123");
    await page.getByRole("button", { name: "Guardar palavra-passe" }).click();
    await expect(page.getByTestId("form-error")).toContainText(
      "Falta uma letra maiúscula.",
    );

    const newPassword = "NovaPalavraPasse2026";
    await page.getByLabel("Nova palavra-passe").fill(newPassword);
    await page.getByLabel("Repetir a palavra-passe").fill(newPassword);
    await page.getByRole("button", { name: "Guardar palavra-passe" }).click();
    await expect(page).toHaveURL(/\/agenda(\?vista=dia)?$/);
  } finally {
    await deleteTestUser(user);
  }
});
