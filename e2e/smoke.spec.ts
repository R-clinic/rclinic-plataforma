import { expect, test } from "@playwright/test";

test("a página inicial abre em português", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Fisioterapia e Pilates em Vagos",
    }),
  ).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "pt-PT");

  // O logótipo carrega mesmo (não é uma imagem partida).
  const logo = page.getByRole("img", { name: "Rclinic" });
  await expect(logo).toBeVisible();
  expect(
    await logo.evaluate((img: HTMLImageElement) => img.naturalWidth),
  ).toBeGreaterThan(0);
});

test("a app é instalável (manifesto e ícones)", async ({ page, request }) => {
  await page.goto("/");
  const href = await page.locator('link[rel="manifest"]').getAttribute("href");
  expect(href).toBeTruthy();

  const res = await request.get(href!);
  expect(res.ok()).toBe(true);
  const manifest = await res.json();
  expect(manifest.name).toBe("Rclinic");
  expect(manifest.display).toBe("standalone");

  const sizes = manifest.icons.map((i: { sizes: string }) => i.sizes);
  expect(sizes).toEqual(expect.arrayContaining(["192x192", "512x512"]));
  for (const icon of manifest.icons as { src: string }[]) {
    const iconRes = await request.get(icon.src);
    expect(iconRes.ok(), icon.src).toBe(true);
  }
});

test("cabeçalhos de segurança presentes", async ({ request }) => {
  const res = await request.get("/");
  const h = res.headers();
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["referrer-policy"]).toBe("same-origin");
  expect(h["x-powered-by"]).toBeUndefined();
});

test("as rotas das tarefas automáticas exigem a chave da BD", async ({
  request,
}) => {
  for (const path of ["/api/mensagens/enviar", "/api/faturas/processar"]) {
    expect((await request.post(path)).status()).toBe(401);
    expect(
      (
        await request.post(path, { headers: { "x-cron-secret": "errada" } })
      ).status(),
    ).toBe(401);
  }
});

test("robots.txt e sitemap.xml só mostram as páginas do site", async ({
  request,
}) => {
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Disallow: /");
  expect(robots).toContain("Allow: /pilates");
  expect(robots).toContain("/sitemap.xml");
  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.status()).toBe(200);
  const xml = await sitemap.text();
  expect(xml).toContain("/pilates</loc>");
  expect(xml).toContain("/contactos</loc>");
  expect(xml).not.toContain("/cliente");
});
