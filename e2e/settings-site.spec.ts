import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase)
  throw new Error("Testes das definições do site precisam do Supabase local.");
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");
// Os dois testes mudam a mesma linha das definições do site: um de cada vez.
test.describe.configure({ mode: "serial" });

const sb = () =>
  createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );

let user: TestUser | undefined;
let suffix = "";
test.afterEach(async () => {
  const admin = sb();
  // As promoções guardam quem as criou: apagar antes do membro de teste.
  if (suffix)
    await admin.from("site_promotions").delete().like("title", `%${suffix}`);
  await admin
    .from("site_settings")
    .update({ phone_e164: null, opening_hours: null })
    .eq("id", true);
  if (user) await deleteTestUser(user);
  user = undefined;
});

test("o administrador muda os contactos, cria uma promoção e mostra-se na equipa", async ({
  page,
}) => {
  suffix = randomUUID().slice(0, 6);
  user = await signInAsNewStaff(page, "admin");
  await page.goto("/definicoes/site");

  const info = page.getByRole("region", { name: "Dados da clínica no site" });
  await info.getByRole("textbox", { name: "Telefone" }).fill("234 111 222");
  await info
    .getByRole("textbox", { name: "Horário", exact: true })
    .fill("Segunda a sexta: 8h–20h");
  await info.getByRole("button", { name: "Guardar dados" }).click();
  await expect(page.getByTestId("site-info-result")).toContainText("Guardado");

  const team = page.getByRole("region", { name: "Equipa no site" });
  const row = team.getByRole("listitem").filter({ hasText: user.name });
  await row.getByRole("checkbox").check();
  await row
    .getByRole("textbox", { name: `Função de ${user.name} no site` })
    .fill("Fisioterapeuta");
  await row.getByRole("button", { name: "Guardar" }).click();
  await expect(row.getByRole("status")).toHaveText("Guardado.");

  await page.goto("/definicoes/promocoes");
  const promos = page.getByRole("region", { name: "Promoções e novidades" });
  await promos.getByRole("button", { name: "Nova promoção" }).click();
  await promos
    .getByRole("textbox", { name: "Título" })
    .fill(`Avaliação ${suffix}`);
  await promos
    .getByRole("textbox", { name: "Texto (opcional)" })
    .fill("Primeira avaliação a preço reduzido.");
  await promos.getByRole("button", { name: "Criar promoção" }).click();
  await expect(
    promos.getByRole("listitem").filter({ hasText: `Avaliação ${suffix}` }),
  ).toContainText("No site agora");

  await page.goto("/");
  await expect(
    page.getByRole("region", { name: "Novidades e promoções" }),
  ).toContainText(`Avaliação ${suffix}`);
  await expect(
    page.getByRole("link", { name: "Ligar 234 111 222" }),
  ).toBeVisible();
  await expect(page.getByRole("region", { name: "A equipa" })).toContainText(
    user.name,
  );

  // Desligar: sai do site sem ser apagada.
  await page.goto("/definicoes/promocoes");
  const item = page
    .getByRole("region", { name: "Promoções e novidades" })
    .getByRole("listitem")
    .filter({ hasText: `Avaliação ${suffix}` });
  await item.getByRole("button", { name: "Desligar" }).click();
  await expect(item).toContainText("Desligada");
  await page.goto("/");
  await expect(page.getByText(`Avaliação ${suffix}`)).toHaveCount(0);
});

test("a receção não vê as definições do site", async ({ page }) => {
  user = await signInAsNewStaff(page, "reception");
  await page.goto("/definicoes/site");
  await expect(page.getByText(/Não tens (acesso|permissão)/)).toBeVisible();
});

// Avaliações do Google: o Google não é chamado nos testes (a resposta do servidor é simulada).
const REVIEWS = {
  ok: true,
  rating: 4.8,
  count: 127,
  allUrl: "https://www.google.com/maps/place/?q=place_id:ChIJ_teste_1234567",
  writeUrl:
    "https://search.google.com/local/writereview?placeid=ChIJ_teste_1234567",
  reviews: [
    {
      author: "Ana Exemplo",
      authorUrl: "https://www.google.com/maps/contrib/1",
      rating: 5,
      text: "Equipa muito simpática e atenciosa.",
      when: "há 2 semanas",
    },
    {
      author: "Marta Teste",
      authorUrl: null,
      rating: 3,
      text:
        "Boa receção. " + "O estacionamento às vezes está cheio. ".repeat(8),
      when: "há 2 meses",
    },
  ],
};

test("o administrador liga as avaliações do Google e a página inicial mostra-as", async ({
  page,
}) => {
  test.slow();
  user = await signInAsNewStaff(page, "admin");
  try {
    await page.goto("/definicoes/site");
    const box = page.getByRole("region", { name: "Avaliações do Google" });
    await expect(box.getByTestId("google-reviews-no-key")).toBeVisible();
    await box
      .getByRole("checkbox", {
        name: /Mostrar as avaliações do Google na página inicial/,
      })
      .check();
    await box.getByRole("button", { name: "Guardar avaliações" }).click();
    await expect(page.getByTestId("google-reviews-result")).toHaveText(
      "Para ligar, falta o Place ID.",
    );
    const placeId = box.getByRole("textbox", {
      name: "Place ID da clínica no Google",
    });
    await placeId.fill("https://maps.app.goo.gl/abc");
    await box.getByRole("button", { name: "Guardar avaliações" }).click();
    await expect(page.getByTestId("google-reviews-result")).toContainText(
      "Não é o link do mapa",
    );
    await placeId.fill("ChIJ_teste_1234567");
    await box.getByRole("button", { name: "Guardar avaliações" }).click();
    await expect(page.getByTestId("google-reviews-result")).toHaveText(
      "Guardado. O site já mostra as avaliações.",
    );

    // Sem a chave do Google o servidor responde «não há» e a secção não aparece.
    const res = await page.request.get("/api/avaliacoes");
    expect(res.status()).toBe(200);
    expect(await res.json()).toEqual({ ok: false, reason: "no_key" });
    expect(res.headers()["cache-control"]).toContain("no-store");
    await page.goto("/");
    // A secção só pede as avaliações quando se aproxima do ecrã; depois desaparece.
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(page.getByTestId("google-reviews")).toHaveCount(0);

    await page.route("**/api/avaliacoes", (route) =>
      route.fulfill({ json: REVIEWS }),
    );
    for (const size of [
      { width: 1280, height: 800 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(size);
      await page.goto("/");
      const section = page.getByRole("region", { name: "Avaliações" });
      await section.scrollIntoViewIfNeeded();
      await expect(section.getByTestId("google-rating")).toHaveText("4,8");
      await expect(section).toContainText("Média de 127 avaliações no");
      await expect(section).toContainText("Google Maps");
      await expect(section.getByTestId("google-review")).toHaveCount(2);
      // O autor fica junto da avaliação, com o perfil no Google quando existe.
      await expect(
        section.getByRole("link", { name: "Ana Exemplo" }),
      ).toHaveAttribute("href", "https://www.google.com/maps/contrib/1");
      await expect(
        section.getByRole("img", { name: "3,0 de 5 estrelas" }),
      ).toBeVisible();
      await expect(
        section.getByRole("link", { name: "Ver todas no Google ↗" }),
      ).toHaveAttribute("href", REVIEWS.allUrl);
      await expect(
        section.getByRole("link", { name: "Deixar uma avaliação" }),
      ).toHaveAttribute("href", REVIEWS.writeUrl);
      await section.getByRole("button", { name: "Ler mais" }).click();
      await expect(
        section.getByRole("button", { name: "Ler menos" }),
      ).toBeVisible();
    }

    // Desligar: a secção sai do site.
    await page.unroute("**/api/avaliacoes");
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/definicoes/site");
    const box2 = page.getByRole("region", { name: "Avaliações do Google" });
    await box2.getByRole("checkbox").uncheck();
    await box2.getByRole("button", { name: "Guardar avaliações" }).click();
    await expect(page.getByTestId("google-reviews-result")).toHaveText(
      "Guardado. As avaliações não aparecem no site.",
    );
    await page.goto("/");
    await expect(page.getByTestId("google-reviews")).toHaveCount(0);
  } finally {
    await sb()
      .from("site_settings")
      .update({ google_reviews_enabled: false, google_place_id: null })
      .eq("id", true);
  }
});
