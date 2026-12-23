import { describe, expect, it } from "vitest";
import {
  auditAction,
  auditColumns,
  auditCsv,
  auditQuery,
  auditWhat,
  auditWho,
  parseAuditFilters,
  type AuditRow,
} from "./labels";

const row = (over: Partial<AuditRow> = {}): AuditRow => ({
  id: 1,
  occurred_at: "2026-12-23T10:00:00Z",
  actor_kind: "staff",
  actor_staff_id: "s",
  actor_name: "Rita Receção",
  action: "VIEW",
  table_schema: "public",
  table_name: "clients",
  record_id: "c",
  changed_columns: null,
  client_id: "c",
  client_name: "Ana Silva",
  total: 1,
  ...over,
});

describe("auditWhat", () => {
  it("dá nomes às consultas e às tabelas", () => {
    expect(auditWhat(row())).toBe("Ficha do cliente");
    expect(
      auditWhat(row({ table_schema: "clinical", table_name: "record" })),
    ).toBe("Ficha clínica");
    expect(
      auditWhat(row({ action: "UPDATE", table_name: "appointments" })),
    ).toBe("Marcação");
  });
  it("sem nome conhecido mostra o técnico", () => {
    expect(auditWhat(row({ action: "INSERT", table_name: "nova" }))).toBe(
      "public.nova",
    );
  });
});

describe("auditWho e auditAction", () => {
  it("equipa, cliente e plataforma", () => {
    expect(auditWho(row())).toBe("Rita Receção");
    expect(auditWho(row({ actor_kind: "client", actor_name: "Ana" }))).toBe(
      "Ana (área de cliente)",
    );
    expect(auditWho(row({ actor_kind: "system", actor_name: null }))).toBe(
      "Plataforma (automático)",
    );
  });
  it("verbos", () => {
    expect(auditAction("VIEW")).toBe("Abriu");
    expect(auditAction("UPDATE")).toBe("Mudou");
  });
});

describe("auditColumns", () => {
  it("traduz e esconde as colunas que mudam sozinhas", () => {
    expect(auditColumns(["phone", "updated_at", "starts_at", "x_y"])).toEqual([
      "telemóvel",
      "início",
      "x y",
    ]);
    expect(auditColumns(null)).toEqual([]);
  });
});

describe("parseAuditFilters", () => {
  const today = "2026-12-23";
  it("por omissão: últimos 7 dias, tudo", () => {
    expect(parseAuditFilters({}, today)).toEqual({
      from: "2026-12-17",
      to: today,
      staff: null,
      client: null,
      kind: null,
      page: 1,
    });
  });
  it("lê os filtros e recusa lixo", () => {
    const id = "c3260000-0000-0000-0000-00000000000a";
    const f = parseAuditFilters(
      {
        de: "2026-12-01",
        ate: "2027-01-10",
        cliente: id,
        pessoa: "x",
        tipo: "consultas",
        pagina: "3",
      },
      today,
    );
    expect(f).toMatchObject({
      from: "2026-12-01",
      to: today,
      client: id,
      staff: null,
      kind: "view",
      page: 3,
    });
  });
  it("no máximo um ano", () => {
    const f = parseAuditFilters({ de: "2020-01-01" }, today);
    expect(f.from).toBe("2025-12-22");
  });
  it("endereço volta a dar os mesmos filtros", () => {
    const f = parseAuditFilters(
      { de: "2026-12-01", tipo: "mudancas", pagina: "2" },
      today,
    );
    const q = Object.fromEntries(new URLSearchParams(auditQuery(f)));
    expect(parseAuditFilters(q, today)).toEqual(f);
    expect(auditQuery(f, { page: 1 })).not.toContain("pagina");
  });
});

describe("auditCsv", () => {
  it("uma linha por registo, com ; e aspas quando é preciso", () => {
    const csv = auditCsv(
      [
        row(),
        row({
          action: "UPDATE",
          changed_columns: ["notes"],
          client_name: 'Ana "A"; Silva',
        }),
      ],
      () => "23/12/2026 10:00",
    );
    const lines = csv.split("\r\n");
    expect(lines[0]).toBe("Quando;Quem;Ação;O quê;Cliente;Campos mudados");
    expect(lines[1]).toBe(
      "23/12/2026 10:00;Rita Receção;Abriu;Ficha do cliente;Ana Silva;",
    );
    expect(lines[2]).toContain('"Ana ""A""; Silva"');
    expect(lines[2]).toContain(";notas");
  });
});
