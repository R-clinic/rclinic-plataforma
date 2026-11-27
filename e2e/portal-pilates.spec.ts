import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { admin } from "./helpers/portal";
import { hasSupabase } from "./helpers/supabase";

if (process.env.CI && !hasSupabase)
  throw new Error("Testes do portal precisam do Supabase local.");
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

// Dados de exemplo (supabase/seed.sql): instrutora Sofia, serviço de Pilates e Estúdio B.
const SOFIA = "00000000-0000-4000-a000-000000000006";
const PILATES = "00000000-0000-4000-b000-000000000007";

let sessionId = "";
let clientId = "";
let userId = "";

test.afterEach(async () => {
  const sb = admin();
  if (sessionId)
    await sb.rpc("pilates_cancel_session", {
      p_session: sessionId,
      p_reason: "Fim do teste",
    });
  // Reposições não se apagam: a ficha de teste fica desativada.
  if (clientId)
    await sb
      .from("clients")
      .update({ is_active: false, user_id: null })
      .eq("id", clientId);
  if (userId) await sb.auth.admin.deleteUser(userId);
  sessionId = clientId = userId = "";
});

test("aula experimental, desmarcar e usar uma reposição", async ({
  page,
}, info) => {
  const sb = admin();
  const suffix = randomUUID().slice(0, 6);
  await sb.from("portal_settings").update({ is_open: true }).eq("id", true);

  // Aula avulsa daqui a 6 dias, às 07:00 (computador) ou 08:00 (telemóvel), no Estúdio B.
  const { data: room } = await sb
    .from("resources")
    .select("id")
    .eq("name", "Estúdio B")
    .single();
  const day = new Date(Date.now() + 6 * 86400000).toLocaleDateString("sv-SE", {
    timeZone: "Europe/Lisbon",
  });
  const hh = info.project.name === "desktop" ? "07:00" : "08:00";
  const startsAt = new Date(`${day}T${hh}:00Z`); // UTC; a hora certa em Lisboa não interessa aqui
  const { data: s, error } = await sb
    .from("class_sessions")
    .insert({
      service_id: PILATES,
      staff_id: SOFIA,
      resource_id: room!.id,
      starts_at: startsAt.toISOString(),
      ends_at: new Date(startsAt.getTime() + 50 * 60000).toISOString(),
      capacity: 3,
    })
    .select("id")
    .single();
  if (error) throw error;
  sessionId = s.id;

  const email = `pilates-${suffix}@teste.pt`;
  const password = "ClienteTeste2026";
  const { data: u, error: e2 } = await sb.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (e2) throw e2;
  userId = u.user.id;
  const { data: c } = await sb
    .from("clients")
    .insert({ full_name: `Aluna ${suffix}`, email, user_id: userId })
    .select("id")
    .single();
  clientId = c!.id;

  await page.goto("/cliente/entrar");
  await page
    .getByRole("button", { name: "Prefiro entrar com palavra-passe" })
    .click();
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.locator("input[name=password]:visible").fill(password);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByRole("heading", { name: `Olá, Aluna` })).toBeVisible();

  await page
    .getByRole("navigation", { name: "Área de cliente" })
    .getByRole("link", { name: "Pilates" })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Pilates" }),
  ).toBeVisible();
  const aulas = page.getByRole("region", { name: "Aulas com vaga" });
  const minha = aulas
    .getByRole("listitem")
    .filter({ hasText: "3 lugares livres" })
    .first();
  await minha.getByRole("button", { name: "Aula experimental" }).click();
  await expect(page.getByTestId("pilates-result")).toHaveText(
    "Aula experimental marcada. Até lá!",
  );

  const mine = page.getByRole("region", { name: "As minhas aulas" });
  await expect(mine.getByRole("listitem")).toHaveCount(1);
  await expect(mine).toContainText("Experimental");
  await mine.getByRole("button", { name: "Desmarcar" }).click();
  await mine.getByRole("button", { name: "Desmarcar" }).click();
  await expect(page.getByTestId("pilates-result")).toContainText(
    "Aula experimental desmarcada",
  );
  await expect(mine).toContainText("Não tens aulas marcadas.");

  // A receção dá uma reposição → a aluna usa-a na mesma aula.
  await sb.rpc("pilates_grant_makeup", { p_client: clientId, p_note: "Teste" });
  await page.reload();
  await expect(page.getByRole("region", { name: "Reposições" })).toContainText(
    "Tens 1 reposição",
  );
  await aulas
    .getByRole("listitem")
    .filter({ hasText: "3 lugares livres" })
    .first()
    .getByRole("button", { name: "Usar reposição" })
    .click();
  await expect(page.getByTestId("pilates-result")).toHaveText(
    "Reposição marcada.",
  );
  await expect(mine).toContainText("Reposição");
  await expect(page.getByRole("region", { name: "Reposições" })).toContainText(
    "Não tens reposições por usar.",
  );
});
