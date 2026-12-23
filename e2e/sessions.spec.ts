import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { admin } from "./helpers/portal";
import { signInAsNewStaff } from "./helpers/session";
import {
  deleteTestUser,
  hasSupabase,
  latestEmailHtml,
  type TestUser,
} from "./helpers/supabase";

if (process.env.CI && !hasSupabase)
  throw new Error("Testes de sessão precisam do Supabase local.");
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

let user: TestUser | undefined;
const emails: string[] = [];
test.afterEach(async () => {
  if (user) await deleteTestUser(user);
  user = undefined;
  const sb = admin();
  for (const e of emails.splice(0)) {
    const { data } = await sb.from("clients").select("id").eq("email", e);
    for (const c of data ?? [])
      await sb.from("clients").delete().eq("id", c.id);
    const { data: users } = await sb.auth.admin.listUsers({ perPage: 1000 });
    const u = users.users.find((x) => x.email === e);
    if (u) await sb.auth.admin.deleteUser(u.id);
  }
});

test("equipa: sessão termina ao fechar o navegador e ao fim de 1 hora sem uso", async ({
  page,
  context,
}) => {
  user = await signInAsNewStaff(page, "admin");
  // No telemóvel a agenda ainda muda o endereço (abre no dia) depois de entrar: esse pedido
  // renovava a última atividade por cima da data falsa. Sair da página antes de a mudar.
  await page.waitForLoadState("networkidle");
  await page.goto("about:blank");
  const cookies = await context.cookies();
  const auth = cookies.filter((c) => c.name.startsWith("sb-"));
  expect(auth.length).toBeGreaterThan(0);
  // Cookies de sessão: sem data de fim (o navegador apaga-os ao fechar).
  for (const c of auth) expect(c.expires).toBe(-1);
  expect(cookies.find((c) => c.name === "rc_kind")?.value).toBe("staff");

  // Simula 2 horas sem uso.
  const seen = cookies.find((c) => c.name === "rc_seen")!;
  await context.addCookies([
    { ...seen, value: String(Date.now() - 2 * 60 * 60 * 1000) },
  ]);
  await page.goto("/clientes");
  await expect(page).toHaveURL(/\/entrar\?.*expirou=1/);
  await expect(
    page.getByText("A sessão terminou depois de 1 hora sem uso."),
  ).toBeVisible();
  await page.goto("/agenda");
  await expect(page).toHaveURL(/\/entrar/);
});

test("cliente: entra com código enviado por email (sem palavra-passe)", async ({
  page,
  context,
}) => {
  await admin()
    .from("portal_settings")
    .update({ is_open: true })
    .eq("id", true);
  const email = `codigo-${randomUUID().slice(0, 8)}@teste.pt`;
  emails.push(email);
  await page.goto("/cliente/entrar");
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByRole("button", { name: "Receber código" }).click();
  await expect(page.getByRole("status")).toContainText(email);

  const html = await latestEmailHtml(email);
  const code = /letter-spacing[^>]*>\s*(\d{6,8})\s*</.exec(html)?.[1];
  expect(code, "código no email").toBeTruthy();
  await page.getByRole("textbox", { name: "Código" }).fill(code!);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(
    page.getByRole("heading", { name: "Falta só um passo" }),
  ).toBeVisible();

  const cookies = await context.cookies();
  expect(cookies.find((c) => c.name === "rc_kind")?.value).toBe("client");
  // Clientes: a sessão fica guardada (não acaba ao fechar o navegador).
  expect(
    cookies.filter((c) => c.name.startsWith("sb-")).every((c) => c.expires > 0),
  ).toBe(true);
});

test("código errado não entra", async ({ page }) => {
  await admin()
    .from("portal_settings")
    .update({ is_open: true })
    .eq("id", true);
  const email = `errado-${randomUUID().slice(0, 8)}@teste.pt`;
  emails.push(email);
  await page.goto("/cliente/entrar");
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByRole("button", { name: "Receber código" }).click();
  await page.getByRole("textbox", { name: "Código" }).fill("000000");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByTestId("form-error")).toContainText(
    "Código errado ou já expirado",
  );
});
