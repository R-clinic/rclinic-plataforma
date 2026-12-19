import type { Page } from "@playwright/test";

/**
 * Menu principal da equipa. No telemóvel fica atrás do botão ☰ (abre-se aqui);
 * no computador está sempre à vista.
 */
export async function mainNav(page: Page) {
  // O Next guarda páginas anteriores escondidas: só conta o botão à vista.
  const burger = page.getByTestId("mobile-menu").filter({ visible: true });
  if ((await burger.count()) > 0) {
    await burger.click();
    await page.getByRole("dialog", { name: "Menu" }).waitFor();
  }
  return page.getByRole("navigation", { name: "Principal" });
}
