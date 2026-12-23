import { expect, test, type Page } from "@playwright/test";
import { createAgendaFixture, type AgendaFixture } from "./helpers/agenda";
import { randomUUID } from "node:crypto";
import {
  admin,
  createPortalFixture,
  deleteClientAccount,
} from "./helpers/portal";
import { signInAsNewStaff } from "./helpers/session";
import { deleteTestUser, hasSupabase, type TestUser } from "./helpers/supabase";

/**
 * Abre todas as páginas da área da equipa e regista erros: resposta 500, erro no
 * navegador, ecrã de erro do Next ou página vazia. Por omissão só com o administrador
 * (vê tudo); `AUDIT_ROLES=admin,reception,...` corre também com os outros níveis
 * (aí cada página tem de abrir ou dizer "Não tens permissão", nunca rebentar).
 */

if (process.env.CI && !hasSupabase) {
  throw new Error("Este teste precisa do Supabase local.");
}
test.skip(!hasSupabase, "Supabase local não configurado (.env.local)");

const ROLES = (process.env.AUDIT_ROLES ?? "admin").split(",");

const STATIC = [
  "/agenda",
  "/agenda?vista=dia",
  "/agenda?vista=mes",
  "/agenda/espera",
  "/aulas",
  "/aulas?vista=dia",
  "/aulas?vista=lista",
  "/aulas/acerto",
  "/aulas/mensalidades",
  "/aulas/mensalidades?vista=meses",
  "/aulas/turmas",
  "/aulas/turmas?nova=1&dia=2027-01-04&hora=18:00",
  "/aulas/nova",
  "/aulas/nova?dia=2027-01-04&hora=09:30",
  "/caixa",
  "/caixa/fecho",
  "/clientes",
  "/clientes/novo",
  "/conta",
  "/definicoes",
  "/definicoes/campanhas",
  "/definicoes/consentimentos",
  "/definicoes/descontos",
  "/definicoes/encerramentos",
  "/definicoes/lista-espera",
  "/definicoes/faturacao",
  "/definicoes/importar",
  "/definicoes/arranque",
  "/definicoes/auditoria",
  "/definicoes/equipa",
  "/definicoes/equipa/nova",
  "/definicoes/exercicios",
  "/definicoes/mensagens",
  "/definicoes/inquerito",
  "/definicoes/modelos-clinicos",
  "/definicoes/packs",
  "/definicoes/pagamentos-online",
  "/definicoes/precos-pilates",
  "/definicoes/pilates",
  "/definicoes/ponto",
  "/definicoes/portal",
  "/definicoes/promocoes",
  "/definicoes/salas",
  "/definicoes/seguros",
  "/definicoes/produtos",
  "/definicoes/servicos",
  "/definicoes/servicos/novo",
  "/definicoes/simulador",
  "/definicoes/site",
  "/hoje",
  "/hoje?dia=amanha",
  "/ponto",
  "/ponto/meu",
  "/relatorios",
  "/relatorios/inquerito",
  "/relatorios/inquerito?periodo=ano",
  "/relatorios/site",
  "/relatorios/site?periodo=ano",
  "/relatorios/ocupacao",
  "/relatorios/ocupacao?periodo=ano",
  "/relatorios/financeiro",
  "/relatorios/financeiro?periodo=12meses",
  "/relatorios/despesas",
  "/relatorios/margens",
  "/relatorios/margens?periodo=ano",
  "/rh",
  "/rh/ausencias",
  "/rh/resumo",
];

let fx: AgendaFixture | undefined;
let user: TestUser | undefined;
test.afterEach(async () => {
  if (fx) await fx.cleanup();
  fx = undefined;
  if (user) await deleteTestUser(user);
  user = undefined;
});

async function problemsOn(page: Page, path: string): Promise<string[]> {
  const found: string[] = [];
  const onError = (e: Error) => found.push(`erro no navegador: ${e.message}`);
  const onConsole = (m: import("@playwright/test").ConsoleMessage) => {
    if (m.type() !== "error") return;
    const t = m.text();
    // Ruído conhecido do modo de desenvolvimento.
    if (/Download the React DevTools|\[HMR\]|Fast Refresh/.test(t)) return;
    found.push(`consola: ${t.slice(0, 200)}`);
  };
  page.on("pageerror", onError);
  page.on("console", onConsole);
  try {
    const res = await page.goto(path, { waitUntil: "load" });
    const status = res?.status() ?? 0;
    if (status >= 500) found.push(`resposta ${status}`);
    // Dar tempo aos componentes do navegador para arrancarem (erros de hidratação).
    await page.waitForTimeout(400);
    const mains = await page.locator("main").count();
    if (mains !== 1) found.push(`${mains} zonas principais (<main>)`);
    const body = mains
      ? (await page.locator("main").first().innerText({ timeout: 5000 })).trim()
      : "";
    if (
      /Application error|Unhandled Runtime Error|Internal Server Error|This page could not be found/i.test(
        await page.locator("body").innerText(),
      )
    )
      found.push("ecrã de erro");
    if (!body) found.push("página vazia");
  } finally {
    page.off("pageerror", onError);
    page.off("console", onConsole);
  }
  return found;
}

for (const role of ROLES) {
  test(`todas as páginas abrem sem erros (${role})`, async ({ page }) => {
    test.setTimeout(300_000);
    fx = await createAgendaFixture();
    const sb = admin();
    const { data: client } = await sb
      .from("clients")
      .select("id")
      .eq("full_name", fx.clientName)
      .single();
    const { data: session } = await sb
      .from("class_sessions")
      .select("id")
      .limit(1)
      .maybeSingle();
    const paths = [
      ...STATIC,
      `/agenda?vista=dia&data=${fx.day}`,
      `/clientes/${client!.id}`,
      `/clientes/${client!.id}?separador=marcacoes`,
      `/clientes/${client!.id}?separador=conta`,
      `/clientes/${client!.id}?separador=pilates`,
      `/clientes/${client!.id}?separador=comunicacoes`,
      `/clientes/${client!.id}/editar`,
      `/clientes/${client!.id}/juntar`,
      `/clientes/${client!.id}/reembolso`,
      `/clientes/${client!.id}/clinica`,
      `/clientes/${client!.id}/consentimento`,
      `/definicoes/equipa/${fx.staffId}`,
      `/definicoes/servicos/${fx.serviceId}`,
      `/agenda/declaracao/${fx.appointmentIds[0]}`,
      `/agenda/documento/${fx.appointmentIds[0]}?tipo=inaptidao`,
      `/agenda/documento/${fx.appointmentIds[0]}?tipo=pedido-sessoes`,
      ...(session ? [`/aulas/aula/${session.id}`] : []),
    ];

    user = await signInAsNewStaff(page, role);
    const report: string[] = [];
    for (const p of paths) {
      const t0 = Date.now();
      for (const problem of await problemsOn(page, p))
        report.push(`${p} → ${problem}`);
      if (process.env.AUDIT_TIMES) console.log(`${Date.now() - t0} ms ${p}`);
    }
    expect(report, report.join("\n")).toEqual([]);
  });
}

test("site público e área de cliente abrem sem erros", async ({ page }) => {
  test.setTimeout(180_000);
  const report: string[] = [];
  const check = async (paths: string[]) => {
    for (const p of paths)
      for (const problem of await problemsOn(page, p))
        // A página inexistente responde 404 de propósito.
        if (!(p === "/pagina-que-nao-existe" && problem.includes("404")))
          report.push(`${p} → ${problem}`);
  };
  // Visitante (no endereço da agenda, "/" vai para /cliente).
  await check([
    "/cliente",
    "/cliente/entrar",
    "/cliente/criar-conta",
    "/cliente/recuperar",
    "/entrar",
    "/entrar/recuperar",
    "/privacidade",
    "/especialidades/fisioterapia",
    "/especialidades/psicologia",
    "/conselhos",
    "/r/0123456789abcdef",
    "/inquerito/0123456789abcdef",
    "/pagina-que-nao-existe",
  ]);

  // Cliente com conta, portal aberto.
  const portal = await createPortalFixture();
  const email = `auditoria-${randomUUID().slice(0, 8)}@teste.pt`;
  try {
    const password = "ClienteTeste2026";
    await admin().auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: "Cliente Auditoria",
        phone: "+351912000222",
        birth_date: "1990-01-01",
      },
    });
    await page.goto("/cliente/entrar");
    await page
      .getByRole("button", { name: "Prefiro entrar com palavra-passe" })
      .click();
    await page.getByRole("textbox", { name: "Email", exact: true }).fill(email);
    await page.locator("input[name=password]:visible").fill(password);
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await page.getByRole("button", { name: "Continuar", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: /Olá, Cliente/ }),
    ).toBeVisible();
    await check([
      "/cliente",
      "/cliente/marcar",
      "/cliente/pilates",
      "/cliente/exercicios",
      "/cliente/pagamentos",
      "/cliente/preferencias",
    ]);
  } finally {
    await deleteClientAccount(email);
    await portal.cleanup();
  }
  expect(report, report.join("\n")).toEqual([]);
});
