import { expect, type Page } from "@playwright/test";
import { createTestUser, type TestUser } from "./supabase";

/**
 * Cria um membro da equipa novo e entra com ele (email + palavra-passe).
 * O 2.º fator está desligado por decisão do Rodrigo (ver CLAUDE.md).
 * Devolve o utilizador para ser apagado no fim.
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
  await expect(page).toHaveURL(/\/agenda/);
  return user;
}
