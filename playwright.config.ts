import { defineConfig, devices } from "@playwright/test";

// Variáveis locais (Supabase em Docker). Sem .env.local, os testes que precisam
// do Supabase são saltados; no CI as variáveis vêm do próprio workflow.
try {
  process.loadEnvFile(".env.local");
} catch {
  /* sem .env.local */
}

const PORT = 3100;
const isCI = !!process.env.CI;

const GLOBAL_SPECS =
  /(moloni|settings-site|settings-holidays|settings-no-shows|settings-survey|online-booking-pay|finance)\.spec\.ts$/;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: "pt-PT",
    timezoneId: "Europe/Lisbon",
    trace: "off",
  },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"] },
      testIgnore: GLOBAL_SPECS,
    },
    {
      name: "telemovel",
      use: { ...devices["Pixel 7"] },
      testIgnore: GLOBAL_SPECS,
    },
    // Testes que mudam definições da clínica toda (ex.: faturação ligada): correm sozinhos,
    // depois dos outros, para não mudarem os ecrãs dos testes que correm ao mesmo tempo.
    {
      name: "global",
      use: { ...devices["Desktop Chrome"] },
      testMatch: GLOBAL_SPECS,
      dependencies: ["desktop", "telemovel"],
    },
  ],
  webServer: {
    // Em CI testa a versão de produção (npm run build corre antes).
    command: isCI
      ? `npm run start -- --port ${PORT}`
      : `npm run dev -- --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !isCI,
    timeout: 120_000,
    // Botão «Continuar com Google» visível nos testes (o Supabase local não o tem ligado).
    env: {
      ...(Object.fromEntries(
        Object.entries(process.env).filter(([, v]) => v !== undefined),
      ) as Record<string, string>),
      CLIENT_OAUTH_PROVIDERS: "google",
    },
  },
});
