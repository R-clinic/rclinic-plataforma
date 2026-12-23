import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { admin } from "./helpers/portal";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase)
  throw new Error("Testes do site precisam do Supabase local.");
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

const fixture = (name: string) => join(__dirname, "fixtures", name);

let user: TestUser | undefined;
let suffix = "";
test.afterEach(async () => {
  // As fotografias não se apagam na app; nos testes apagam-se pela chave secreta.
  if (suffix)
    await admin().from("site_photos").delete().like("alt", `%${suffix}%`);
  if (user?.staffId)
    await admin().from("site_photos").delete().eq("staff_id", user.staffId);
  if (user) await deleteTestUser(user);
  user = undefined;
  suffix = "";
});

test("fotografias do espaço: acrescentar, ver no site e esconder", async ({
  page,
  request,
}) => {
  suffix = randomUUID().slice(0, 8);
  const alt = `Ginásio de reabilitação ${suffix}`;
  user = await signInAsNewStaff(page, "admin");
  await page.goto("/definicoes/site");
  const section = page.getByRole("region", { name: "Fotografias do espaço" });
  const form = section.getByTestId("photo-add");
  await form.getByLabel("Fotografia").setInputFiles(fixture("foto-espaco.jpg"));
  await expect(form.getByTestId("photo-preview")).toBeVisible();
  await form.getByLabel("O que mostra").fill(alt);
  await form
    .getByLabel("Onde aparece")
    .selectOption({ label: "Página inicial" });
  await form.getByRole("button", { name: "Acrescentar fotografia" }).click();
  await expect(form.getByRole("status")).toHaveText(
    "Fotografia acrescentada ao site.",
  );
  const row = section
    .getByTestId("photo-row")
    .filter({ has: page.getByRole("img", { name: alt }) });
  await expect(row).toBeVisible();

  // No site: a fotografia aparece reduzida (lado maior 1600 px) e em cache.
  await page.goto("/");
  const img = page.getByRole("img", { name: alt }).first();
  await img.scrollIntoViewIfNeeded();
  await expect(img).toBeVisible();
  const src = await img.getAttribute("src");
  expect(src).toMatch(/^\/fotos\/[0-9a-f-]{36}$/);
  await expect
    .poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth))
    .toBe(1600);
  const res = await request.get(src!);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("image/jpeg");
  expect(res.headers()["cache-control"]).toContain("immutable");
  // Sem os dados da câmara: começa logo pelo cabeçalho JPEG sem bloco EXIF.
  const body = await res.body();
  expect(body.subarray(0, 2).toString("hex")).toBe("ffd8");
  expect(body.includes(Buffer.from("Exif"))).toBe(false);

  // Esconder: sai do site e o endereço deixa de abrir.
  await page.goto("/definicoes/site");
  await row.getByRole("button", { name: "Esconder do site" }).click();
  await expect(row.getByText("Escondida", { exact: true })).toBeVisible();
  await page.goto("/");
  await expect(page.getByRole("img", { name: alt })).toHaveCount(0);
  expect((await request.get(src!)).status()).toBe(404);
});

test("fotografia da equipa só com a autorização da pessoa", async ({
  page,
}) => {
  user = await signInAsNewStaff(page, "admin");
  await admin()
    .from("staff_members")
    .update({ show_on_site: true, site_title: "Fisioterapeuta" })
    .eq("id", user.staffId!);
  await page.goto("/definicoes/site");
  const member = page
    .getByRole("list", { name: "Equipa no site" })
    .getByRole("listitem")
    .filter({ hasText: user.name });
  const photo = member.getByTestId("team-photo");
  await photo.getByRole("button", { name: "Acrescentar fotografia" }).click();
  await photo
    .getByLabel(`Fotografia de ${user.name}`)
    .setInputFiles(fixture("foto-pessoa.jpg"));
  const save = photo.getByRole("button", { name: "Guardar fotografia" });
  await expect(
    photo.getByRole("img", { name: "Pré-visualização" }),
  ).toBeVisible();
  await expect(save).toBeDisabled();
  await photo.getByRole("checkbox").check();
  await save.click();
  await expect(photo.getByRole("status")).toHaveText(
    "Fotografia guardada: já aparece no site.",
  );

  const { data } = await admin()
    .from("site_photos")
    .select("consent_at, consent_by")
    .eq("staff_id", user.staffId!)
    .eq("is_active", true)
    .single();
  expect(data?.consent_by).toBe(user.staffId);
  expect(data?.consent_at).toBeTruthy();

  await page.goto("/");
  const card = page.getByTestId("team-card").filter({ hasText: user.name });
  const face = card.getByRole("img", { name: `Fotografia de ${user.name}` });
  await face.scrollIntoViewIfNeeded();
  await expect(face).toBeVisible();
});
