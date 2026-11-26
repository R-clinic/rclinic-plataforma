import { expect, test, type Browser } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase)
  throw new Error("Testes do RH precisam do Supabase local.");
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");
// As definições do ponto são globais: estes testes correm um de cada vez.
test.describe.configure({ mode: "serial" });

const admin = () =>
  createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    {
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );

const CLINIC = { latitude: 40.5546, longitude: -8.6827 };
let users: TestUser[] = [];

test.afterEach(async () => {
  const sb = admin();
  for (const u of users) {
    if (u.staffId) {
      await sb.from("time_clock_events").delete().eq("staff_id", u.staffId);
      await sb.from("leave_requests").delete().eq("staff_id", u.staffId);
    }
    await deleteTestUser(u);
  }
  users = [];
  await sb
    .from("hr_settings")
    .update({
      require_location: false,
      require_network: false,
      clinic_lat: null,
      clinic_lng: null,
      allowed_ips: [],
    })
    .eq("id", true);
});

async function staffPage(
  browser: Browser,
  role: string,
  geo?: { latitude: number; longitude: number },
) {
  const ctx = await browser.newContext(
    geo
      ? { geolocation: { ...geo, accuracy: 10 }, permissions: ["geolocation"] }
      : {},
  );
  const page = await ctx.newPage();
  const user = await signInAsNewStaff(page, role);
  users.push(user);
  return { page, user, ctx };
}

test("definir o PIN, picar no telemóvel e PIN errado no ecrã da clínica", async ({
  browser,
}) => {
  const pro = await staffPage(browser, "clinician");
  await pro.page.getByRole("link", { name: "Ponto", exact: true }).click();
  await pro.page.getByRole("link", { name: "O meu ponto e férias" }).click();

  const pin = pro.page.getByRole("region", { name: "O meu PIN" });
  await pin.getByLabel("Novo PIN").fill("1111");
  await pin.getByLabel("Repetir o PIN").fill("1111");
  await pin.getByRole("button", { name: "Guardar PIN" }).click();
  await expect(pro.page.getByTestId("pin-result")).toHaveText(
    "O PIN tem de ter 4 a 6 algarismos e não pode ser todo igual.",
  );
  await pin.getByLabel("Novo PIN").fill("2580");
  await pin.getByLabel("Repetir o PIN").fill("2580");
  await pin.getByRole("button", { name: "Guardar PIN" }).click();
  await expect(pro.page.getByTestId("pin-result")).toHaveText("PIN guardado.");

  const pick = pro.page.getByRole("region", { name: "Picar agora" });
  await pick.getByLabel("PIN").fill("2580");
  await pick.getByRole("button", { name: "Entrada" }).click();
  await expect(pro.page.getByTestId("clock-result")).toContainText(
    "Entrada registada às",
  );
  await expect(pick.getByRole("button", { name: "Saída" })).toBeVisible();
  await expect(
    pick.getByRole("button", { name: "Início de pausa" }),
  ).toBeVisible();
  await expect(
    pro.page.getByRole("list", { name: "Os meus dias" }),
  ).toContainText("Entrada");

  // No ecrã da clínica (sessão da receção), PIN errado não regista.
  const rec = await staffPage(browser, "reception");
  await rec.page.goto("/ponto");
  await rec.page
    .getByRole("list", { name: "Quem vai picar?" })
    .getByRole("button", { name: new RegExp(pro.user.name) })
    .click();
  await expect(rec.page.getByText(/A trabalhar desde/)).toBeVisible();
  await rec.page.getByLabel("PIN").fill("9999");
  await rec.page.getByRole("button", { name: "Saída" }).click();
  await expect(rec.page.getByTestId("clock-result")).toHaveText("PIN errado.");
  await pro.ctx.close();
  await rec.ctx.close();
});

test("com localização obrigatória: fora da clínica não pica, dentro pica", async ({
  browser,
}) => {
  // O administrador grava a localização da clínica a partir do aparelho (que está lá).
  const adm = await staffPage(browser, "admin", CLINIC);
  await adm.page.goto("/definicoes/ponto");
  await adm.page
    .getByRole("button", { name: "Usar a localização deste aparelho" })
    .click();
  await expect(adm.page.getByText(/Localização deste aparelho/)).toBeVisible();
  await adm.page
    .getByRole("checkbox", { name: /Exigir que o aparelho esteja na clínica/ })
    .check();
  await adm.page.getByRole("button", { name: "Guardar" }).click();
  await expect(adm.page.getByTestId("hr-settings-result")).toHaveText(
    "Guardado.",
  );

  // Alguém em casa (5 km) não consegue picar.
  const far = await staffPage(browser, "clinician", {
    latitude: 40.6,
    longitude: -8.68,
  });
  const sb = admin();
  await far.page.goto("/ponto/meu");
  const pin = far.page.getByRole("region", { name: "O meu PIN" });
  await pin.getByLabel("Novo PIN").fill("3690");
  await pin.getByLabel("Repetir o PIN").fill("3690");
  await pin.getByRole("button", { name: "Guardar PIN" }).click();
  await expect(far.page.getByTestId("pin-result")).toHaveText("PIN guardado.");
  const pick = far.page.getByRole("region", { name: "Picar agora" });
  await pick.getByLabel("PIN").fill("3690");
  await pick.getByRole("button", { name: "Entrada" }).click();
  await expect(far.page.getByTestId("clock-result")).toHaveText(
    "Não foi possível confirmar que estás na clínica (localização).",
  );

  // Na clínica, a mesma pessoa pica.
  await far.ctx.setGeolocation({ ...CLINIC, accuracy: 10 });
  await pick.getByLabel("PIN").fill("3690");
  await pick.getByRole("button", { name: "Entrada" }).click();
  await expect(far.page.getByTestId("clock-result")).toContainText(
    "Entrada registada às",
  );
  const { data } = await sb
    .from("time_clock_events")
    .select("location_ok")
    .eq("staff_id", far.user.staffId!);
  expect(data).toEqual([{ location_ok: true }]);
  await adm.ctx.close();
  await far.ctx.close();
});
