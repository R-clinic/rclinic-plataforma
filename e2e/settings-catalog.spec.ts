import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { createAgendaFixture, type AgendaFixture } from "./helpers/agenda";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";

if (process.env.CI && !hasSupabase) {
  throw new Error("Testes das definições precisam do Supabase local.");
}
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

const sb = () =>
  createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    {
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );

let fx: AgendaFixture;
let user: TestUser | undefined;
let suffix: string;
let closureDay: string | undefined;

test.beforeEach(async () => {
  fx = await createAgendaFixture();
  suffix = randomUUID().slice(0, 6);
});
test.afterEach(async () => {
  const admin = sb();
  if (closureDay)
    await admin.from("clinic_closures").delete().eq("day", closureDay);
  closureDay = undefined;
  await admin.from("services").delete().ilike("name", `%${suffix}%`);
  await admin.from("disciplines").delete().ilike("name", `%${suffix}%`);
  await admin.from("resources").delete().ilike("name", `%${suffix}%`);
  await fx.cleanup();
  if (user) await deleteTestUser(user);
  user = undefined;
});

const box = (page: Page, name: string) =>
  page.getByRole("textbox", { name, exact: true });

test("criar e editar um serviço (preço, sala, quem faz)", async ({ page }) => {
  user = await signInAsNewStaff(page, "admin");
  await page.goto("/definicoes/servicos");
  await page.getByRole("link", { name: "Novo serviço" }).click();
  await page
    .getByRole("combobox", { name: "Especialidade" })
    .selectOption("physio");
  await box(page, "Nome do serviço").fill(`Avaliação ${suffix}`);
  await box(page, "Duração (minutos)").fill("47");
  await box(page, "Preço (€)").fill("40,5");
  await page.getByRole("checkbox", { name: "Gabinete 2" }).check();
  // Já vem marcado: é fisioterapeuta (os profissionais da especialidade vêm escolhidos).
  await expect(
    page.getByRole("checkbox", { name: fx.staffName }),
  ).toBeChecked();
  await page.getByRole("button", { name: "Criar serviço" }).click();
  await expect(page.getByText("Em múltiplos de 5 minutos.")).toBeVisible();

  await box(page, "Duração (minutos)").fill("60");
  await page.getByRole("button", { name: "Criar serviço" }).click();
  await expect(
    page.getByRole("heading", { name: `Avaliação ${suffix}` }),
  ).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("Serviço criado.");
  await expect(box(page, "Preço (€)")).toHaveValue("40,50");

  await box(page, "Duração (minutos)").fill("50");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByTestId("service-result")).toHaveText(
    "Serviço guardado.",
  );

  await page.getByRole("link", { name: "← Serviços" }).click();
  const item = page
    .getByRole("list", { name: "Fisioterapia" })
    .getByRole("link", { name: new RegExp(`Avaliação ${suffix}`) });
  await expect(item).toContainText("50 min");
  await expect(item).toContainText("40,50 €");
  await expect(item).toContainText(/\d+ profissiona(l|is) · 1 sala/);

  // O novo serviço já aparece na marcação para esse profissional
  await page.goto(`/agenda?vista=dia&data=${fx.day}`);
  await page.getByRole("button", { name: "Nova marcação" }).click();
  await expect(
    page
      .getByRole("dialog")
      .getByRole("combobox", { name: "Serviço" })
      .getByRole("option", {
        name: new RegExp(`Avaliação ${suffix}`),
      }),
  ).toHaveCount(1);
});

test("acrescentar e alterar uma sala", async ({ page }) => {
  user = await signInAsNewStaff(page, "admin");
  await page.goto("/definicoes/salas");
  await page
    .getByRole("textbox", { name: "Nova sala: nome" })
    .fill(`Sala ${suffix}`);
  await page
    .getByRole("combobox", { name: "Nova sala: tipo" })
    .selectOption("gym");
  await page.getByRole("textbox", { name: "Nova sala: capacidade" }).fill("3");
  await page.getByRole("button", { name: "Acrescentar sala" }).click();
  await expect(page.getByTestId("room-result")).toHaveText(
    `Sala ${suffix} guardada.`,
  );

  const row = page.getByRole("listitem", { name: `Sala ${suffix}` });
  await row
    .getByRole("textbox", { name: `Sala ${suffix}: capacidade` })
    .fill("60");
  await row.getByRole("button", { name: `Guardar Sala ${suffix}` }).click();
  await expect(row.getByRole("alert")).toHaveText(
    `Sala ${suffix}: capacidade entre 1 e 50 pessoas.`,
  );
  await row
    .getByRole("textbox", { name: `Sala ${suffix}: capacidade` })
    .fill("5");
  await row
    .getByRole("checkbox", { name: `Sala ${suffix}: atribuição automática` })
    .uncheck();
  await row.getByRole("button", { name: `Guardar Sala ${suffix}` }).click();
  await expect(row.getByRole("status")).toHaveText(`Sala ${suffix} guardada.`);

  await page.reload();
  const again = page.getByRole("listitem", { name: `Sala ${suffix}` });
  await expect(
    again.getByRole("textbox", { name: `Sala ${suffix}: capacidade` }),
  ).toHaveValue("5");
  await expect(
    again.getByRole("checkbox", {
      name: `Sala ${suffix}: atribuição automática`,
    }),
  ).not.toBeChecked();
});

test("fechar um dia com marcações avisa antes", async ({ page }) => {
  // Dia futuro único para este teste (não interfere com os outros testes).
  const n = parseInt(suffix, 16) % 300;
  const d = new Date(Date.UTC(2031, 0, 1 + n));
  const day = d.toISOString().slice(0, 10);
  closureDay = day;
  const admin = sb();
  const { error } = await admin.from("appointments").insert({
    client_id: (
      await admin
        .from("clients")
        .select("id")
        .eq("full_name", fx.clientName)
        .single()
    ).data!.id,
    service_id: fx.serviceId,
    staff_id: fx.staffId,
    starts_at: `${closureDay}T10:00:00Z`,
    ends_at: `${closureDay}T10:45:00Z`,
    status: "confirmed",
  });
  expect(error).toBeNull();

  user = await signInAsNewStaff(page, "admin");
  await page.goto("/definicoes/encerramentos");
  const res = page.getByTestId("closure-result");
  // Se o dia for escrito antes de a página estar pronta (React), perde-se: repete.
  await expect(async () => {
    await page.getByLabel("Dia", { exact: true }).fill(day);
    await page.getByRole("textbox", { name: "Motivo" }).fill("Inventário");
    await page.getByRole("button", { name: "Fechar dia" }).click();
    await expect(res).toContainText("Há 1 marcação nesse dia.", {
      timeout: 2000,
    });
  }).toPass();
  await res.getByRole("button", { name: "Fechar na mesma" }).click();
  await expect(res).toHaveText("Dia fechado.");
  await expect(page.getByRole("list", { name: "Dias fechados" })).toContainText(
    "Inventário",
  );

  // Marcar nesse dia já não é possível
  const { error: e2 } = await admin.from("appointments").insert({
    client_id: (
      await admin
        .from("clients")
        .select("id")
        .eq("full_name", fx.clientName)
        .single()
    ).data!.id,
    service_id: fx.serviceId,
    staff_id: fx.staffId,
    starts_at: `${closureDay}T15:00:00Z`,
    ends_at: `${closureDay}T15:45:00Z`,
    status: "confirmed",
  });
  expect(e2?.hint).toBe("clinic_closed");
});

test("criar uma especialidade nova e usá-la num serviço", async ({ page }) => {
  user = await signInAsNewStaff(page, "admin");
  await page.goto("/definicoes/servicos");
  const sec = page.getByRole("region", { name: "Especialidades" });
  await sec.getByRole("button", { name: "Nova especialidade" }).click();
  await sec
    .getByRole("textbox", { name: "Nome da especialidade" })
    .fill(`Osteopatia ${suffix}`);
  await sec.getByRole("textbox", { name: "Etiqueta na agenda" }).fill("osteo");
  await sec.getByRole("button", { name: "Criar especialidade" }).click();
  await expect(page.getByTestId("discipline-result")).toHaveText(
    "Especialidade criada.",
  );
  await expect(sec.getByRole("list", { name: "Especialidades" })).toContainText(
    `Osteopatia ${suffix}`,
  );
  await expect(sec.getByRole("list", { name: "Especialidades" })).toContainText(
    "OSTEO",
  );

  await page.goto("/definicoes/servicos/novo");
  await expect(
    page.getByRole("option", { name: `Osteopatia ${suffix}` }),
  ).toHaveCount(1);
});
