import { describe, expect, it } from "vitest";
import {
  buildChecklist,
  MANUAL_TASKS,
  progress,
  REQUIRED_CRON_JOBS,
  type EnvFlags,
  type LaunchStatus,
} from "./checklist";

const env: EnvFlags = {
  email: false,
  sms: false,
  push: false,
  moloni: false,
  payments: false,
  oauth: false,
  secretKey: true,
  domain: true,
};

const db: LaunchStatus = {
  require_mfa: false,
  portal_open: false,
  moloni_enabled: false,
  moloni_setup: false,
  online_payments_on: false,
  reminders_on: true,
  site_missing: ["nif", "ers_number"],
  cron_jobs: [...REQUIRED_CRON_JOBS],
  cron_urls: 2,
  admins_with_account: 1,
  staff_with_account: 3,
  staff_active: 5,
  clients: 10,
  clients_imported: 0,
  errors_open: 2,
};

const item = (s: ReturnType<typeof buildChecklist>, key: string) =>
  s.flatMap((x) => x.items).find((i) => i.key === key)!;

describe("buildChecklist", () => {
  it("sem chaves fica em modo de teste", () => {
    const s = buildChecklist(env, db, {});
    expect(item(s, "email").state).toBe("test");
    expect(item(s, "moloni").state).toBe("test");
    expect(item(s, "payments").optional).toBe(true);
  });
  it("Moloni: com chaves mas sem empresa e série falta acabar", () => {
    const s = buildChecklist({ ...env, moloni: true }, db, {});
    expect(item(s, "moloni").state).toBe("todo");
    const ok = buildChecklist(
      { ...env, moloni: true },
      { ...db, moloni_enabled: true, moloni_setup: true },
      {},
    );
    expect(item(ok, "moloni").state).toBe("ok");
  });
  it("diz o que falta no site, nas tarefas automáticas e na equipa", () => {
    const s = buildChecklist(env, { ...db, cron_jobs: ["mensagens"] }, {});
    expect(item(s, "site").detail).toBe("Falta: NIF, n.º da ERS.");
    expect(item(s, "cron").state).toBe("todo");
    expect(item(s, "cron").detail).toContain("faturas");
    expect(item(s, "staff").detail).toBe(
      "3 de 5 colaboradores ativos já entraram.",
    );
    expect(item(s, "errors").detail).toContain("2 erros por ver");
    expect(item(s, "mfa").state).toBe("todo");
  });
  it("os passos à mão seguem a tabela", () => {
    const s = buildChecklist(env, db, {
      supabase_pro: { done: true, note: null, at: null },
    });
    expect(item(s, "supabase_pro")).toMatchObject({
      state: "ok",
      manual: true,
      detail: "Feito.",
    });
    expect(item(s, "backup_restore").state).toBe("todo");
  });
  it("chaves dos passos à mão são únicas e com a forma da BD", () => {
    const keys = Object.values(MANUAL_TASKS).flatMap((l) =>
      l.map((t) => t.key),
    );
    expect(new Set(keys).size).toBe(keys.length);
    for (const k of keys) expect(k).toMatch(/^[a-z0-9_]{2,40}$/);
  });
});

describe("progress", () => {
  it("só conta os obrigatórios", () => {
    const all = buildChecklist(env, db, {});
    const p = progress(all);
    const required = all.flatMap((s) => s.items).filter((i) => !i.optional);
    expect(p.total).toBe(required.length);
    expect(p.done).toBe(required.filter((i) => i.state === "ok").length);
    expect(p.done).toBeGreaterThan(0);
    expect(p.done).toBeLessThan(p.total);
  });
});
