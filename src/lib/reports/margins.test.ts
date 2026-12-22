import { describe, expect, it } from "vitest";
import {
  commissionOf,
  computeCommissions,
  computeMargins,
  costText,
  marginsCsv,
  type MarginsData,
} from "./margins";

const M1 = "2026-11-01";
const M2 = "2026-12-01";

const w = (
  staff: string,
  discipline: string,
  month: string,
  v: Partial<MarginsData["work"][number]>,
): MarginsData["work"][number] => ({
  staff_id: staff,
  staff_name: staff.toUpperCase(),
  discipline,
  month,
  appts: 0,
  appt_minutes: 0,
  value_cents: 0,
  classes: 0,
  class_minutes: 0,
  ...v,
});

const data: MarginsData = {
  work: [
    // Ana: só Fisioterapia, 100 consultas de 60 min a 40 €.
    w("ana", "Fisioterapia", M1, {
      appts: 100,
      appt_minutes: 6000,
      value_cents: 400000,
    }),
    // Rui: Fisioterapia (20 consultas, 20 h) e Pilates (40 aulas de 50 min ≈ 33 h).
    w("rui", "Fisioterapia", M1, {
      appts: 20,
      appt_minutes: 1200,
      value_cents: 80000,
    }),
    w("rui", "Pilates", M1, { classes: 40, class_minutes: 2000 }),
    // Eva: Pilates, 10 aulas de 50 min; sem custo registado.
    w("eva", "Pilates", M1, { classes: 10, class_minutes: 500 }),
    // Mês fora do período.
    w("ana", "Fisioterapia", M2, {
      appts: 5,
      appt_minutes: 300,
      value_cents: 20000,
    }),
  ],
  pilates_revenue: [
    { month: M1, amount_cents: 250000 },
    { month: M2, amount_cents: 99999 },
  ],
  costs: [
    {
      staff_id: "ana",
      staff_name: "ANA",
      kind: "monthly",
      amount_cents: 200000,
      starts_on: "2026-01-01",
      ends_on: null,
    },
    {
      staff_id: "rui",
      staff_name: "RUI",
      kind: "per_session",
      amount_cents: 1500,
      starts_on: "2026-11-01",
      ends_on: null,
    },
    // Custo antigo do Rui, já terminado: não conta.
    {
      staff_id: "rui",
      staff_name: "RUI",
      kind: "monthly",
      amount_cents: 999999,
      starts_on: "2026-01-01",
      ends_on: "2026-10-01",
    },
    // Joana tem custo mas não trabalhou.
    {
      staff_id: "jo",
      staff_name: "JOANA",
      kind: "monthly",
      amount_cents: 50000,
      starts_on: "2026-11-01",
      ends_on: "2026-11-01",
    },
  ],
  expenses: [
    { month: M1, staff_cents: 300000, other_cents: 120000 },
    { month: M2, staff_cents: 1, other_cents: 1 },
  ],
};

describe("computeMargins", () => {
  const m = computeMargins(data, [M1]);
  const disc = (n: string) => m.disciplines.find((d) => d.name === n)!;
  const st = (id: string) => m.staff.find((s) => s.key === id)!;

  it("receita das consultas pelo preçário e Pilates repartido pelos minutos de aula", () => {
    // Pilates 2500 €: Rui 2000/2500 min = 2000 €, Eva 500 €.
    expect(disc("Pilates").revenue).toBe(250000);
    expect(st("rui").revenue).toBe(80000 + 200000);
    expect(st("eva").revenue).toBe(50000);
    expect(disc("Fisioterapia").revenue).toBe(480000);
  });

  it("custo mensal inteiro e por sessão × sessões; quem faz duas especialidades reparte pelos minutos", () => {
    expect(st("ana").cost).toBe(200000);
    // Rui: 60 sessões × 15 € = 900 €; 1200 de 3200 min em Fisioterapia.
    expect(st("rui").cost).toBe(90000);
    expect(disc("Fisioterapia").cost).toBe(
      200000 + Math.round((90000 * 1200) / 3200),
    );
    expect(disc("Pilates").cost).toBe(
      90000 - Math.round((90000 * 1200) / 3200),
    );
  });

  it("margem, percentagem e quem não tem custo", () => {
    expect(disc("Fisioterapia").margin).toBe(
      480000 - disc("Fisioterapia").cost,
    );
    expect(st("eva").noCost).toBe(true);
    expect(st("ana").noCost).toBe(false);
    expect(st("ana").pct).toBeCloseTo(0.5);
    expect(st("ana").perHour).toBe(4000);
  });

  it("custo sem atividade vai para uma linha à parte e fica no fim", () => {
    expect(st("jo").cost).toBe(50000);
    expect(st("jo").revenue).toBe(0);
    expect(m.disciplines.at(-1)!.name).toBe("Sem atividade no período");
    expect(m.disciplines.at(-1)!.cost).toBe(50000);
  });

  it("totais, outras despesas e resultado; só os meses pedidos", () => {
    expect(m.total.revenue).toBe(730000);
    expect(m.total.cost).toBe(200000 + 90000 + 50000);
    expect(m.otherExpenses).toBe(120000);
    expect(m.staffExpenses).toBe(300000);
    expect(m.result).toBe(m.total.margin - 120000);
    expect(m.pilatesUnassigned).toBe(0);
  });

  it("Pilates recebido num mês sem aulas fica por repartir", () => {
    const m2 = computeMargins(data, [M2]);
    expect(m2.pilatesUnassigned).toBe(99999);
    expect(m2.total.revenue).toBe(20000);
    // Joana terminou em novembro: em dezembro não conta.
    expect(m2.staff.find((s) => s.key === "jo")).toBeUndefined();
  });

  it("CSV com ponto e vírgula e vírgula decimal", () => {
    const csv = marginsCsv(m, "Novembro de 2026");
    expect(csv).toContain(
      "Especialidade;Receita;Custo da equipa;Margem;Margem %",
    );
    expect(csv).toContain(`"Pilates";2500,00;`);
    expect(csv).toContain("Outras despesas;;;-1200,00;");
    expect(csv).toContain(`"ANA";4000,00;2000,00;2000,00;50,0;100,0;40,00`);
  });
});

describe("comissões", () => {
  const cost = (
    staff: string,
    amount: number,
    starts_on: string,
    ends_on: string | null = null,
  ): MarginsData["costs"][number] => ({
    staff_id: staff,
    staff_name: staff.toUpperCase(),
    kind: "percent",
    amount_cents: amount,
    starts_on,
    ends_on,
  });
  const base: MarginsData = {
    work: [
      // Sara: Fisioterapia 10 consultas (400 €) e Osteopatia 2 (100 €) em novembro.
      w("sara", "Fisioterapia", M1, {
        appts: 10,
        appt_minutes: 600,
        value_cents: 40000,
      }),
      w("sara", "Osteopatia", M1, {
        appts: 2,
        appt_minutes: 120,
        value_cents: 10000,
      }),
      w("sara", "Fisioterapia", M2, {
        appts: 5,
        appt_minutes: 300,
        value_cents: 20000,
      }),
      // Aulas de Pilates não contam para a comissão.
      w("sara", "Pilates", M2, { classes: 4, class_minutes: 200 }),
    ],
    pilates_revenue: [{ month: M2, amount_cents: 30000 }],
    costs: [cost("sara", 4000, M1, M1), cost("sara", 5000, M2)],
    expenses: [],
  };

  it("percentagem do valor das consultas, mês a mês", () => {
    const [r] = computeCommissions(base, [M1, M2]);
    expect(r.months).toEqual([
      {
        month: M1,
        appts: 12,
        valueCents: 50000,
        bp: 4000,
        commissionCents: 20000,
      },
      {
        month: M2,
        appts: 5,
        valueCents: 20000,
        bp: 5000,
        commissionCents: 10000,
      },
    ]);
    expect(r.commissionCents).toBe(30000);
    expect(r.appts).toBe(17);
    expect(r.bp).toBeNull(); // mudou de 40 % para 50 %
    expect(computeCommissions(base, [M1])[0].bp).toBe(4000);
  });

  it("entra no custo da margem, repartido pelo valor de cada especialidade", () => {
    const m = computeMargins(base, [M1]);
    const sara = m.staff.find((s) => s.key === "sara")!;
    expect(sara.cost).toBe(20000);
    expect(m.disciplines.find((d) => d.name === "Fisioterapia")!.cost).toBe(
      16000,
    );
    expect(m.disciplines.find((d) => d.name === "Osteopatia")!.cost).toBe(4000);
  });

  it("sem consultas não há comissão (só aulas)", () => {
    const only = {
      ...base,
      work: base.work.filter((x) => x.discipline === "Pilates"),
    };
    expect(computeCommissions(only, [M2])).toEqual([]);
    expect(computeMargins(only, [M2]).staff[0].cost).toBe(0);
  });

  it("só quem tem comissão, e só nos meses em que vale", () => {
    const other = { ...base, costs: [cost("sara", 4000, M2)] };
    expect(computeCommissions(other, [M1])).toEqual([]);
    expect(
      computeCommissions({ ...base, costs: data.costs }, [M1, M2]),
    ).toEqual([]);
  });

  it("arredonda ao cêntimo e escreve a percentagem", () => {
    expect(commissionOf(3333, 3750)).toBe(1250);
    expect(costText("percent", 4000)).toBe("40 % das consultas");
    expect(costText("percent", 3750)).toBe("37,5 % das consultas");
  });

  it("CSV com as comissões mês a mês", () => {
    const csv = marginsCsv(
      computeMargins(base, [M1, M2]),
      "Teste",
      computeCommissions(base, [M1, M2]),
    );
    expect(csv).toContain('"SARA";2026-11;12;500,00;40,00;200,00');
    expect(csv).toContain('"SARA";2026-12;5;200,00;50,00;100,00');
    expect(csv).toContain("Total;;17;700,00;;300,00");
  });
});
