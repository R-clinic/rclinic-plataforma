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
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "telemovel", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    // Em CI testa a versão de produção (npm run build corre antes).
    command: isCI
      ? `npm run start -- --port ${PORT}`
      : `npm run dev -- --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !isCI,
    timeout: 120_000,
  },
});
