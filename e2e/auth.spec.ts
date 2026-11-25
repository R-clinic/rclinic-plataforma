import { expect, test, type Page } from "@playwright/test";
import {
  createTestUser,
  deleteTestUser,
  hasSupabase,
  latestEmailHtml,
  type TestUser,
} from "./helpers/supabase";
import { totp, waitForNextTotpWindow } from "./helpers/totp";

// No CI o Supabase local tem de estar ligado: falhar em vez de saltar os testes.
if (process.env.CI && !hasSupabase) {
  throw new Error(
    "Testes de entrada precisam do Supabase local (variáveis em falta no CI).",
  );
}
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

async function signIn(page: Page, user: TestUser) {
  await page.goto("/entrar");
  await page.getByRole("textbox", { name: "Email" }).fill(user.email);
  await page.getByLabel("Palavra-passe").fill(user.password);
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
    await signIn(page, { ...user, password: "Errada-123456" });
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
    await signIn(page, user);
    await expect(page.getByTestId("form-error")).toHaveText(
      "Esta conta não tem acesso à área da equipa.",
    );
    await page.goto("/agenda");
    await expect(page).toHaveURL(/\/entrar/);
  } finally {
    await deleteTestUser(user);
  }
});

test("primeira entrada ativa o código de segurança; depois entra-se com o código", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const user = await createTestUser("reception");
  try {
    // 1.ª vez: palavra-passe → ativar a app de autenticação
    await signIn(page, user);
    await expect(page).toHaveURL(/\/entrar\/configurar-codigo/);
    await expect(
      page.getByAltText("Código QR para a app de autenticação"),
    ).toBeVisible();
    await page.getByText("Não consigo ler o código QR").click();
    const secret = (await page
      .getByTestId("totp-secret")
      .textContent())!.trim();
    expect(secret.length).toBeGreaterThan(10);

    // Código errado primeiro
    await page.getByLabel("Código de 6 algarismos").fill("000000");
    await page.getByRole("button", { name: "Ativar e entrar" }).click();
    await expect(page.getByTestId("form-error")).toContainText("Código errado");

    await page.getByLabel("Código de 6 algarismos").fill(totp(secret));
    await page.getByRole("button", { name: "Ativar e entrar" }).click();
    await expect(page).toHaveURL(/\/agenda$/);
    await expect(page.getByTestId("agenda-title")).toBeVisible();
    await expect(page.getByRole("banner").getByText(user.name)).toBeVisible();

    // Sair
    await page.getByRole("button", { name: "Sair" }).click();
    await expect(page).toHaveURL(/\/entrar$/);
    await page.goto("/agenda");
    await expect(page).toHaveURL(/\/entrar\?next=/);

    // 2.ª vez: palavra-passe → código
    await signIn(page, user);
    await expect(page).toHaveURL(/\/entrar\/codigo/);
    // Sem o código, a agenda continua fechada
    await page.goto("/agenda");
    await expect(page).toHaveURL(/\/entrar\/codigo/);

    await waitForNextTotpWindow();
    await page.getByLabel("Código de 6 algarismos").fill(totp(secret));
    await page.getByRole("button", { name: "Confirmar" }).click();
    await expect(page).toHaveURL(/\/agenda$/);
  } finally {
    await deleteTestUser(user);
  }
});

test("esqueci-me da palavra-passe: recebe o email, define uma nova e entra", async ({
  page,
  baseURL,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Um email por execução chega");
  const user = await createTestUser("reception");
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
    // Ainda sem código de segurança: segue para o ativar
    await expect(page).toHaveURL(/\/entrar\/configurar-codigo/);

    // O link do email só funciona uma vez
    await page.goto(`${baseURL}${link.pathname}${link.search}`);
    await expect(page).toHaveURL(/\/(entrar|definir-palavra-passe)/);
  } finally {
    await deleteTestUser(user);
  }
});
