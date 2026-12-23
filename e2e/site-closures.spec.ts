import { expect, test } from "@playwright/test";
import { admin } from "./helpers/portal";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase)
  throw new Error("Testes do site precisam do Supabase local.");
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

/** Dia (AAAA-MM-DD) daqui a n dias, em Lisboa. */
function lisbonDay(n: number) {
  const d = new Date(Date.now() + n * 86400000);
  return d.toLocaleDateString("sv-SE", { timeZone: "Europe/Lisbon" });
}

let user: TestUser | undefined;
test.afterEach(async () => {
  if (user) await deleteTestUser(user);
  user = undefined;
});

test("aviso de encerramento no site: fechar um dia e reabrir", async ({
  page,
}, info) => {
  // Um dia diferente por projeto (computador/telemóvel correm em paralelo).
  const day = lisbonDay(info.project.name === "telemovel" ? 19 : 18);
  await admin().from("clinic_closures").delete().eq("day", day);
  user = await signInAsNewStaff(page, "admin");

  await page.goto("/definicoes/encerramentos");
  const res = page.getByTestId("closure-result");
  await expect(async () => {
    await page.getByLabel("Dia", { exact: true }).fill(day);
    await page
      .getByRole("textbox", { name: "Motivo" })
      .fill("Inventário interno");
    await page.getByRole("button", { name: "Fechar dia" }).click();
    await expect(res).toContainText(/Dia fechado|Fechar na mesma/, {
      timeout: 2000,
    });
  }).toPass();
  if (await res.getByRole("button", { name: "Fechar na mesma" }).count())
    await res.getByRole("button", { name: "Fechar na mesma" }).click();
  await expect(res).toHaveText("Dia fechado.");

  const [, m, d] = day.split("-").map(Number);
  const months = [
    "janeiro",
    "fevereiro",
    "março",
    "abril",
    "maio",
    "junho",
    "julho",
    "agosto",
    "setembro",
    "outubro",
    "novembro",
    "dezembro",
  ];
  await page.goto("/");
  const notice = page.getByTestId("closure-notice");
  await expect(notice).toContainText(`${d} de ${months[m - 1]}`);
  // O motivo escrito pela equipa nunca aparece no site.
  await expect(notice).not.toContainText("Inventário");
  await page.goto("/contactos");
  await expect(page.getByTestId("closure-notice")).toBeVisible();

  // Reabrir tira o aviso.
  await page.goto("/definicoes/encerramentos");
  const row = page
    .getByRole("list", { name: "Dias fechados" })
    .getByRole("listitem")
    .filter({ hasText: "Inventário interno" });
  await row.getByRole("button", { name: "Reabrir" }).click();
  await row.getByRole("button", { name: "Sim, reabrir" }).click();
  await expect(res).toHaveText("Dia reaberto.");
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(
    page
      .getByTestId("closure-notice")
      .filter({ hasText: `${d} de ${months[m - 1]}` }),
  ).toHaveCount(0);
});
