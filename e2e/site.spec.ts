import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { hasSupabase } from "./helpers/supabase";

if (process.env.CI && !hasSupabase)
  throw new Error("Testes do site precisam do Supabase local.");
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

const admin = () =>
  createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    {
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );

test("o site mostra os dados da clínica e as promoções em vigor", async ({
  page,
}) => {
  const sb = admin();
  const suffix = randomUUID().slice(0, 6);
  const today = new Date().toISOString().slice(0, 10);
  await sb
    .from("site_settings")
    .update({ phone_e164: "+351234000000", ers_number: "E123" })
    .eq("id", true);
  const { data: promo } = await sb
    .from("site_promotions")
    .insert({
      title: `Promo ${suffix}`,
      body: "Primeira avaliação com desconto.",
      starts_on: today,
      ends_on: "2099-12-31",
    })
    .select("id")
    .single();
  await sb
    .from("site_promotions")
    .insert({ title: `Futura ${suffix}`, starts_on: "2099-01-01" });
  try {
    await page.goto("/");
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Fisioterapia e Pilates em Vagos",
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Ligar 234 000 000" }),
    ).toBeVisible();
    const promos = page.getByRole("region", { name: "Novidades e promoções" });
    await expect(promos).toContainText(`Promo ${suffix}`);
    await expect(promos).toContainText("Até 31 de dezembro");
    await expect(promos).not.toContainText(`Futura ${suffix}`);
    await expect(
      page
        .getByRole("region", { name: "Especialidades" })
        .getByRole("listitem"),
    ).toHaveCount(5);
    await expect(page.getByRole("contentinfo")).toContainText(
      "Registo na ERS n.º E123",
    );
    await expect(
      page.getByRole("link", { name: "Marcar online" }).first(),
    ).toHaveAttribute("href", /\/cliente$/);

    await page
      .getByRole("navigation", { name: "Principal" })
      .getByRole("link", { name: "Pilates" })
      .click();
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Pilates em grupos pequenos",
      }),
    ).toBeVisible();
    await page
      .getByRole("navigation", { name: "Principal" })
      .getByRole("link", { name: "Contactos" })
      .click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Contactos" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "234 000 000" }),
    ).toHaveAttribute("href", "tel:+351234000000");
  } finally {
    await sb.from("site_promotions").delete().like("title", `%${suffix}`);
    await sb
      .from("site_settings")
      .update({ phone_e164: null, ers_number: null })
      .eq("id", true);
    void promo;
  }
});
