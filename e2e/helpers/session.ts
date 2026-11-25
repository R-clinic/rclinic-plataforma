import { expect, type Page } from "@playwright/test";
import { createTestUser, type TestUser } from "./supabase";
import { totp } from "./totp";

/**
 * Cria um membro da equipa novo e entra com ele (palavra-passe + ativação do
 * código de segurança). Devolve o utilizador para ser apagado no fim.
 */
export async function signInAsNewStaff(
  page: Page,
  role: string,
): Promise<TestUser> {
  const user = await createTestUser(role);
  await page.goto("/entrar");
  await page.getByRole("textbox", { name: "Email" }).fill(user.email);
  await page.getByLabel("Palavra-passe").fill(user.password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/entrar\/configurar-codigo/);
  await page.getByText("Não consigo ler o código QR").click();
  const secret = (await page.getByTestId("totp-secret").textContent())!.trim();
  await page.getByLabel("Código de 6 algarismos").fill(totp(secret));
  await page.getByRole("button", { name: "Ativar e entrar" }).click();
  await expect(page).toHaveURL(/\/agenda/);
  return user;
}
