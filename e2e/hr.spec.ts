import { expect, test, type Browser } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { signInAsNewStaff } from "./helpers/session";
import { createAgendaFixture } from "./helpers/agenda";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";
import { mainNav } from "./helpers/nav";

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
  await (
    await mainNav(pro.page)
  )
    .getByRole("link", { name: "Ponto", exact: true })
    .click();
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

test("férias pedidas e aprovadas; baixa registada com comprovativo; resumo do mês", async ({
  browser,
}) => {
  const sb = admin();
  const fx = await createAgendaFixture(); // profissional com 2 marcações hoje
  try {
    // 1. Pedido de férias pelo próprio
    const pro = await staffPage(browser, "clinician");
    await sb.from("working_hours").insert(
      [1, 2, 3, 4, 5].map((weekday) => ({
        staff_id: pro.user.staffId,
        weekday,
        start_time: "09:00",
        end_time: "18:00",
      })),
    );
    await pro.page.goto("/ponto/meu");
    const leave = pro.page.getByRole("region", { name: "Férias e ausências" });
    await expect(leave.getByTestId("leave-form")).toHaveAttribute(
      "data-ready",
      "true",
    );
    await leave.getByLabel("Primeiro dia").fill("2030-07-01");
    await leave.getByLabel("Último dia").fill("2030-07-05");
    await leave.getByRole("button", { name: "Enviar pedido" }).click();
    await expect(pro.page.getByTestId("leave-result")).toHaveText(
      "Pedido enviado. Fica à espera de aprovação.",
    );
    await expect(
      leave.getByRole("list", { name: "Os meus pedidos" }),
    ).toContainText("À espera de aprovação");

    // 2. O administrador aprova
    const adm = await staffPage(browser, "admin");
    await (await mainNav(adm.page)).getByRole("link", { name: "RH" }).click();
    await adm.page.getByRole("link", { name: "Férias e ausências" }).click();
    const req = adm.page
      .getByRole("list", { name: "Pedidos à espera" })
      .getByRole("listitem")
      .filter({ hasText: pro.user.name });
    await expect(req).toContainText(
      "Férias · 01/07/2030 a 05/07/2030 · 5 dias úteis",
    );
    await req.getByRole("button", { name: "Aprovar" }).click();
    await expect(adm.page.getByTestId("decision-result")).toHaveText(
      "Aprovado: já está na agenda.",
    );
    await pro.page.reload();
    await expect(
      pro.page.getByRole("list", { name: "Os meus pedidos" }),
    ).toContainText("Aprovado");

    // Calendário do ano: as férias aparecem em julho de 2030.
    await adm.page.goto(`/rh/ausencias?ano=2030&pessoa=${pro.user.staffId}`);
    const july = adm.page.getByRole("region", { name: "Julho" });
    await expect(
      july.getByLabel(new RegExp(`^1: ${pro.user.name} — Férias`)),
    ).toBeVisible();
    await expect(
      july.getByLabel(new RegExp(`^5: ${pro.user.name} — Férias`)),
    ).toBeVisible();

    // 3. Baixa do profissional do fixture, hoje: as 2 marcações aparecem para mudar
    const form = adm.page
      .locator("form")
      .filter({ hasText: "Registar baixa, falta ou ausência" });
    await form.getByLabel("Pessoa").selectOption({ label: fx.staffName });
    await form.getByLabel("Tipo").selectOption("sick");
    await form.getByLabel("Primeiro dia").fill(fx.day);
    await form.getByLabel("Último dia").fill(fx.day);
    await form.getByRole("button", { name: "Registar" }).click();
    await expect(adm.page.getByTestId("register-result")).toHaveText(
      "Baixa médica registada: já está na agenda.",
    );
    await form.getByRole("button", { name: "Ver marcações a mudar" }).click();
    await expect(form.getByTestId("affected")).toContainText(
      "2 marcações a mudar",
    );
    await expect(form.getByTestId("affected")).toContainText(fx.clientName);

    // Na agenda aparece só "Ausência" (nada de saúde) e as marcações continuam lá.
    await adm.page.goto(`/agenda?vista=dia&data=${fx.day}`);
    const col = adm.page.getByRole("region", { name: fx.staffName });
    await expect(col.getByText("Ausência — Ausência")).toBeVisible();
    await expect(
      col.getByRole("button", { name: new RegExp(`10:00.*${fx.clientName}`) }),
    ).toBeVisible();

    // 4. Comprovativo: só quem tem autorização
    const month = fx.day.slice(0, 7);
    await adm.page.goto(`/rh/ausencias?mes=${month}`);
    const item = adm.page
      .getByRole("list", { name: "Ausências do mês" })
      .getByRole("listitem")
      .filter({ hasText: fx.staffName });
    await item.getByLabel("Comprovativo").setInputFiles({
      name: "baixa.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n% teste\n"),
    });
    await item.getByRole("button", { name: "Anexar comprovativo" }).click();
    const link = item.getByRole("link", { name: "baixa.pdf" });
    await expect(link).toBeVisible();
    const href = (await link.getAttribute("href"))!;
    const ok = await adm.page.request.get(href);
    expect(ok.status()).toBe(200);
    expect(ok.headers()["content-type"]).toBe("application/pdf");

    const rec = await staffPage(browser, "reception");
    expect((await rec.page.request.get(href)).status()).toBe(403);
    await rec.page.goto("/rh");
    await expect(rec.page.getByText("Não tens acesso ao RH.")).toBeVisible();

    // 5. Resumo do mês e exportação
    await adm.page.goto(`/rh/resumo?mes=${month}`);
    await expect(
      adm.page.getByRole("row", { name: new RegExp(fx.staffName) }),
    ).toContainText("Baixa médica: 1");
    const csv = await adm.page.request.get(`/rh/resumo/csv?mes=${month}`);
    expect(csv.status()).toBe(200);
    expect(await csv.text()).toContain(`${month};${fx.staffName}`);
    for (const c of [pro.ctx, adm.ctx, rec.ctx]) await c.close();
  } finally {
    await sb.from("leave_requests").delete().eq("staff_id", fx.staffId);
    await fx.cleanup();
  }
});

test("pedir férias a tocar no calendário (primeiro e último dia)", async ({
  page,
}) => {
  const user = await signInAsNewStaff(page, "clinician");
  users.push(user);
  await page.goto("/ponto/meu");
  const leave = page.getByRole("region", { name: "Férias e ausências" });
  await expect(leave.getByTestId("leave-form")).toHaveAttribute(
    "data-ready",
    "true",
  );
  // Mês seguinte ao de hoje (hora de Lisboa).
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Lisbon",
  }).format(new Date());
  const [y, m] = today.split("-").map(Number);
  const next = `${m === 12 ? y + 1 : y}-${String((m % 12) + 1).padStart(2, "0")}`;
  const picker = leave.getByTestId("leave-picker");
  await picker.getByRole("button", { name: "Mês seguinte" }).click();
  await picker.locator(`button[data-day="${next}-10"]`).click();
  await expect(picker.getByTestId("leave-picked")).toContainText(
    "toca no último dia",
  );
  await picker.locator(`button[data-day="${next}-14"]`).click();
  const fmt = (d: string) => `${d}/${next.slice(5)}/${next.slice(0, 4)}`;
  await expect(picker.getByTestId("leave-picked")).toHaveText(
    `${fmt("10")} a ${fmt("14")} · 5 dias`,
  );
  // As datas escritas acompanham o calendário.
  await expect(leave.getByLabel("Primeiro dia")).toHaveValue(`${next}-10`);
  await expect(leave.getByLabel("Último dia")).toHaveValue(`${next}-14`);
  await expect(picker.locator(`button[data-day="${next}-12"]`)).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await leave.getByRole("button", { name: "Enviar pedido" }).click();
  await expect(page.getByTestId("leave-result")).toHaveText(
    "Pedido enviado. Fica à espera de aprovação.",
  );
  await expect(
    leave.getByRole("list", { name: "Os meus pedidos" }),
  ).toContainText(`${fmt("10")} a ${fmt("14")}`);
  // O pedido aparece no calendário (por aprovar).
  await expect(picker.locator(`button[data-day="${next}-11"]`)).toHaveAttribute(
    "aria-label",
    /já tens Férias \(por aprovar\)/,
  );
});
