import type { Page } from "@playwright/test";

/**
 * Menu principal da equipa. No telemóvel fica atrás do botão ☰ (abre-se aqui);
 * no computador está sempre à vista.
 */
export async function mainNav(page: Page) {
  const burger = page.getByTestId("mobile-menu");
  if (await burger.isVisible()) {
    await burger.click();
    await page.getByRole("dialog", { name: "Menu" }).waitFor();
  }
  return page.getByRole("navigation", { name: "Principal" });
}
