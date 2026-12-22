import { expect, test } from "@playwright/test";
import { admin } from "./helpers/portal";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase) {
  throw new Error("Testes da agenda no calendário precisam do Supabase local.");
}
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

// Agenda pessoal no calendário do telemóvel: só «Ocupado», link trocável e desligável.
let user: TestUser | undefined;

test.afterEach(async () => {
  if (user) await deleteTestUser(user);
  user = undefined;
});

test("liga, mostra só «Ocupado», troca e desliga o link", async ({ page }) => {
  user = await signInAsNewStaff(page, "clinician");
  const start = new Date(Date.now() + 2 * 86_400_000);
  start.setUTCHours(12, 0, 0, 0);
  const end = new Date(start.getTime() + 3_600_000);
  const { error } = await admin()
    .from("agenda_blocks")
    .insert({
      staff_id: user.staffId!,
      kind: "meeting",
      note: "Reunião secreta",
      period: `[${start.toISOString()},${end.toISOString()})`,
    });
  if (error) throw error;

  await page.goto("/conta");
  const card = page.getByTestId("calendar-feed");
  await card
    .getByRole("button", { name: "Ligar a agenda no calendário" })
    .click();
  const urlBox = card.getByTestId("calendar-feed-url");
  await expect(urlBox).toHaveValue(/\/api\/calendario\/[0-9a-f]{32}\.ics$/);
  const url = new URL(await urlBox.inputValue());
  await expect(
    card.getByRole("link", { name: "Abrir no calendário" }),
  ).toHaveAttribute("href", /^webcal:\/\//);

  // O ficheiro: uma linha «Ocupado», sem a nota nem o tipo do bloqueio.
  const res = await page.request.get(url.pathname);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("text/calendar");
  const ics = await res.text();
  expect(ics.match(/BEGIN:VEVENT/g)?.length).toBe(1);
  expect(ics).toContain("SUMMARY:Ocupado");
  expect(ics).not.toMatch(/Reuni|secreta|meeting/i);

  // Link novo: o antigo deixa de funcionar.
  await card.getByRole("button", { name: "Criar link novo" }).click();
  await expect(urlBox).not.toHaveValue(url.href);
  expect((await page.request.get(url.pathname)).status()).toBe(404);
  const url2 = new URL(await urlBox.inputValue());
  expect((await page.request.get(url2.pathname)).status()).toBe(200);

  // Desligar.
  await card.getByRole("button", { name: "Desligar" }).click();
  await expect(
    card.getByRole("button", { name: "Ligar a agenda no calendário" }),
  ).toBeVisible();
  expect((await page.request.get(url2.pathname)).status()).toBe(404);
  expect((await page.request.get("/api/calendario/xpto.ics")).status()).toBe(
    404,
  );
});
