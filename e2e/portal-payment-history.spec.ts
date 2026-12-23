import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { admin } from "./helpers/portal";
import { hasSupabase } from "./helpers/supabase";

if (process.env.CI && !hasSupabase)
  throw new Error("Testes da área de cliente precisam do Supabase local.");
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

// Área de cliente: pagamentos feitos e faturas-recibo. Pagamentos não se apagam: a ficha e a
// conta de teste ficam desativadas/apagadas no fim.
let clientId = "";
let userId = "";

test.afterEach(async () => {
  const sb = admin();
  if (clientId)
    await sb
      .from("clients")
      .update({ is_active: false, user_id: null })
      .eq("id", clientId);
  if (userId) await sb.auth.admin.deleteUser(userId);
  clientId = userId = "";
});

test("o cliente vê o que pagou na clínica e a fatura-recibo de cada pagamento", async ({
  page,
}) => {
  const sb = admin();
  const suffix = randomUUID().slice(0, 6);
  const email = `historico-${suffix}@teste.pt`;
  const password = "ClienteTeste2026";
  const { data: u, error } = await sb.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error) throw error;
  userId = u.user.id;
  const { data: c } = await sb
    .from("clients")
    .insert({ full_name: `Histórico ${suffix}`, email, user_id: userId })
    .select("id")
    .single();
  clientId = c!.id;
  const { data: type } = await sb
    .from("pack_types")
    .insert({
      name: `Pack histórico ${suffix}`,
      sessions: 5,
      price_cents: 17500,
    })
    .select("id")
    .single();
  const { data: pack } = await sb
    .from("client_packs")
    .insert({
      client_id: clientId,
      pack_type_id: type!.id,
      name: `Pack histórico ${suffix}`,
      sessions_total: 5,
      price_cents: 17500,
    })
    .select("id")
    .single();
  const { data: pays } = await sb
    .from("manual_payments")
    .insert([
      {
        client_id: clientId,
        kind: "pack",
        client_pack_id: pack!.id,
        amount_cents: 17500,
        method: "cash",
      },
      {
        client_id: clientId,
        kind: "other",
        amount_cents: 2000,
        method: "mbway",
        note: "nota só da receção",
      },
    ])
    .select("id, kind");
  const packPay = pays!.find((p) => p.kind === "pack")!;
  const otherPay = pays!.find((p) => p.kind === "other")!;
  const { error: invError } = await sb.from("payment_invoices").insert([
    {
      payment_id: packPay.id,
      number: `FR T/${suffix}`,
      issued_on: new Date().toISOString().slice(0, 10),
      source: "moloni",
      provider_document_id: 1,
    },
    {
      payment_id: otherPay.id,
      number: `FR M/${suffix}`,
      issued_on: new Date().toISOString().slice(0, 10),
      // Inserir várias linhas de uma vez manda as mesmas colunas em todas.
      source: "manual",
      provider_document_id: null,
    },
  ]);
  if (invError) throw invError;

  await page.goto("/cliente/entrar");
  await page
    .getByRole("button", { name: "Prefiro entrar com palavra-passe" })
    .click();
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.locator("input[name=password]:visible").fill(password);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: /Olá, Histórico/ }),
  ).toBeVisible();

  // «Pagamentos» aparece sempre (mesmo com os pagamentos online desligados).
  await page
    .getByRole("navigation", { name: "Área de cliente" })
    .getByRole("link", { name: "Pagamentos" })
    .click();
  const rows = page.getByTestId("history-row");
  await expect(rows).toHaveCount(2);
  const packRow = rows.filter({ hasText: `Pack histórico ${suffix}` });
  await expect(packRow).toContainText("175,00 €");
  await expect(packRow).toContainText(`Fatura-recibo FR T/${suffix}`);
  const otherRow = rows.filter({ hasText: "Outro pagamento" });
  await expect(otherRow).toContainText("peça uma cópia na receção");
  await expect(otherRow.getByTestId("history-invoice")).toHaveCount(0);
  await expect(page.getByTestId("payment-history")).not.toContainText(
    "nota só da receção",
  );

  // Sem o Moloni ligado (testes), o PDF não abre e a página explica.
  await page.goto(
    (await packRow.getByTestId("history-invoice").getAttribute("href"))!,
  );
  await expect(page).toHaveURL(/fatura=indisponivel/);
  await expect(
    page.getByText("Não foi possível abrir a fatura agora"),
  ).toBeVisible();
});
