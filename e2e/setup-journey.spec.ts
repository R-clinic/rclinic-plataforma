import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { slotAction } from "./helpers/agenda";
import { admin } from "./helpers/portal";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";

/**
 * Configurar de raiz, só pelo ecrã, como o Rodrigo faz: serviço novo → colaborador
 * novo → marcar com ele na agenda. (Bug de 2026-12-02: o colaborador aparecia na
 * agenda mas não se podia escolher, porque a especialidade não lhe dava serviços.)
 */

if (process.env.CI && !hasSupabase) {
  throw new Error("Este teste precisa do Supabase local.");
}
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

let user: TestUser | undefined;
const cleanups: (() => Promise<void>)[] = [];
test.afterEach(async () => {
  for (const c of cleanups.splice(0).reverse()) await c();
  if (user) await deleteTestUser(user);
  user = undefined;
});

/** Um dia útil (terça) daqui a 1–2 semanas, em YYYY-MM-DD. */
function nextTuesday() {
  const d = new Date(Date.now() + 7 * 86_400_000);
  while (d.getUTCDay() !== 2) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

test("colaborador novo com especialidade fica logo pronto a marcar", async ({
  page,
}) => {
  const sb = admin();
  const suffix = randomUUID().slice(0, 6);
  const staffName = `Marta Nova ${suffix}`;
  const serviceName = `Avaliação ${suffix}`;
  const clientName = `Utente Jornada ${suffix}`;
  const email = `marta-${suffix}@teste.pt`;
  cleanups.push(async () => {
    const { data: st } = await sb
      .from("staff_members")
      .select("id")
      .eq("email", email)
      .maybeSingle();
    if (st) {
      await sb.from("appointments").delete().eq("staff_id", st.id);
      await sb.from("staff_members").delete().eq("id", st.id);
    }
    await sb.from("services").delete().eq("name", serviceName);
    await sb.from("clients").delete().eq("full_name", clientName);
  });
  await sb.from("clients").insert({ full_name: clientName });

  user = await signInAsNewStaff(page, "admin");

  // 1. Colaborador sem especialidade: o formulário não deixa (tem agenda própria).
  await page.goto("/definicoes/equipa/nova");
  await page
    .getByRole("textbox", { name: "Nome completo", exact: true })
    .fill(staffName);
  await page.getByRole("textbox", { name: "Email", exact: true }).fill(email);
  await page
    .getByRole("combobox", { name: "Nível de acesso" })
    .selectOption("clinician");
  await page.getByRole("button", { name: "Adicionar" }).click();
  await expect(
    page.getByRole("group", { name: "Especialidades" }),
  ).toContainText("Escolhe pelo menos uma especialidade");

  // 2. Com especialidade: fica com os serviços dela sozinho; só falta o horário.
  await page.getByRole("checkbox", { name: "Terapia da fala" }).check();
  await page.getByRole("button", { name: "Adicionar" }).click();
  await expect(page.getByRole("heading", { name: staffName })).toBeVisible();
  const gaps = page.getByTestId("staff-gaps");
  await expect(gaps).toContainText("Horário semanal");
  await expect(gaps).not.toContainText("Serviços e salas");

  // Horário (todos os dias) e a lista da equipa deixa de avisar.
  const { data: st } = await sb
    .from("staff_members")
    .select("id")
    .eq("email", email)
    .single();
  await sb.from("working_hours").insert(
    [1, 2, 3, 4, 5, 6].map((weekday) => ({
      staff_id: st!.id,
      weekday,
      start_time: "08:00",
      end_time: "20:00",
    })),
  );

  // 3. Serviço novo da especialidade: já vem com a Marta escolhida.
  await page.goto("/definicoes/servicos/novo");
  await page
    .getByRole("combobox", { name: "Especialidade" })
    .selectOption({ label: "Terapia da fala" });
  await page
    .getByRole("textbox", { name: "Nome do serviço" })
    .fill(serviceName);
  const who = page.getByRole("group", { name: "Quem faz este serviço" });
  await expect(
    who.getByRole("checkbox", { name: `Marta ${suffix}` }),
  ).toBeChecked();
  await page.getByRole("button", { name: "Criar serviço" }).click();
  await expect(page).toHaveURL(/guardado=1/);

  await page.goto("/definicoes/equipa");
  await expect(
    page
      .getByRole("table", { name: "Membros da equipa" })
      .getByRole("row", { name: new RegExp(`Marta ${suffix}`) })
      .getByTestId("team-gaps"),
  ).toHaveCount(0);

  // 4. Marcar na agenda com o colaborador novo.
  const day = nextTuesday();
  await page.goto(`/agenda?vista=dia&data=${day}`);
  await page.getByRole("button", { name: "Nova marcação" }).click();
  const dialog = page.getByRole("dialog", { name: "Nova marcação" });
  await dialog
    .getByRole("textbox", { name: "Procurar cliente" })
    .fill(clientName);
  await dialog.getByRole("button", { name: new RegExp(clientName) }).click();
  const { data: svc } = await sb
    .from("services")
    .select("id")
    .eq("name", serviceName)
    .single();
  await dialog.getByRole("combobox", { name: "Serviço" }).selectOption(svc!.id);
  await dialog
    .getByRole("combobox", { name: "Profissional" })
    .selectOption(st!.id);
  await dialog.getByLabel("Dia").fill(day);
  await dialog.getByLabel("Hora de início").fill("10:00");
  await dialog.getByRole("button", { name: "Marcar" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect
    .poll(
      async () =>
        (await sb.from("appointments").select("id").eq("staff_id", st!.id)).data
          ?.length ?? 0,
    )
    .toBe(1);
});

test("a agenda explica quando um colaborador ainda não tem serviços", async ({
  page,
}) => {
  const sb = admin();
  const suffix = randomUUID().slice(0, 6);
  const name = `Sem Serviços ${suffix}`;
  const { data: st } = await sb
    .from("staff_members")
    .insert({
      full_name: name,
      display_name: name,
      email: `sem-${suffix}@teste.pt`,
      role_id: "clinician",
      calendar_color: "#2f7d5b",
    })
    .select("id")
    .single();
  cleanups.push(async () => {
    await sb.from("staff_members").delete().eq("id", st!.id);
  });

  user = await signInAsNewStaff(page, "admin");
  await page.goto("/definicoes/equipa");
  await expect(
    page
      .getByRole("table", { name: "Membros da equipa" })
      .getByRole("row", { name: new RegExp(name) })
      .getByTestId("team-gaps"),
  ).toContainText("falta especialidade, serviços e horário");

  // Carregar num espaço vazio da coluna dela.
  await page.goto(`/agenda?vista=dia&data=${nextTuesday()}&intervalo=30`);
  const grid = page.getByRole("region", { name }).getByTestId("grid-column");
  await page.locator("[data-ready=true]").first().waitFor();
  const px = Number(await grid.first().getAttribute("data-slot-px"));
  await grid.click({ position: { x: 20, y: 4 * px + 5 } });
  await slotAction(page, "Nova marcação");
  await expect(page.getByTestId("booking-setup-hint")).toContainText(
    "ainda não tem serviços",
  );
});
