import { describe, expect, it } from "vitest";
import {
  parseClosure,
  parseRoomForm,
  parseServiceForm,
  type ServiceFormInput,
} from "./catalog";

const svc = (): ServiceFormInput => ({
  disciplineId: "physio",
  name: " Sessão  de fisioterapia ",
  durationMin: "45",
  bufferMin: "",
  price: "35,50",
  maxParallel: "1",
  onlineBooking: "staff_only",
  requiresConfirmation: false,
  isActive: true,
});

describe("parseServiceForm", () => {
  it("normaliza e converte o preço para cêntimos", () => {
    const r = parseServiceForm(svc(), ["physio"]);
    expect(r.ok && r.row).toEqual({
      discipline_id: "physio",
      name: "Sessão de fisioterapia",
      duration_min: 45,
      buffer_min: 0,
      price_cents: 3550,
      max_parallel: 1,
      insurance_code: null,
      online_booking: "staff_only",
      requires_confirmation: false,
      is_active: true,
    });
  });

  it("código para os seguros: opcional, até 20 caracteres", () => {
    const ok = parseServiceForm({ ...svc(), insuranceCode: " 2340 " }, [
      "physio",
    ]);
    expect(ok.ok && ok.row.insurance_code).toBe("2340");
    const bad = parseServiceForm({ ...svc(), insuranceCode: "x".repeat(21) }, [
      "physio",
    ]);
    expect(!bad.ok && bad.errors.insuranceCode).toBe("Até 20 caracteres.");
  });

  it("preço vazio = 0 (ex.: aula experimental grátis)", () => {
    const r = parseServiceForm({ ...svc(), price: "" }, ["physio"]);
    expect(r.ok && r.row.price_cents).toBe(0);
  });

  it("erros por campo", () => {
    const r = parseServiceForm(
      {
        ...svc(),
        disciplineId: "x",
        durationMin: "47",
        bufferMin: "200",
        price: "abc",
        maxParallel: "0",
        onlineBooking: "nope",
      },
      ["physio"],
    );
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors).toEqual({
      disciplineId: "Escolhe a especialidade.",
      durationMin: "Em múltiplos de 5 minutos.",
      bufferMin: "Entre 0 e 120 minutos.",
      price: "Valor inválido (ex.: 35 ou 35,50).",
      maxParallel: "Entre 1 e 10.",
      onlineBooking: "Escolhe uma opção.",
    });
  });
});

describe("parseRoomForm", () => {
  const room = {
    name: "Gabinete 7",
    type: "treatment_room",
    capacity: "1",
    autoAssign: true,
    isActive: true,
    sort: "11",
  };
  it("aceita uma sala válida", () => {
    expect(parseRoomForm(room)).toEqual({
      ok: true,
      row: {
        name: "Gabinete 7",
        type: "treatment_room",
        capacity: 1,
        auto_assign: true,
        is_active: true,
        sort: 11,
      },
    });
  });
  it("capacidade fora dos limites", () => {
    expect(parseRoomForm({ ...room, capacity: "0" })).toEqual({
      ok: false,
      message: "Gabinete 7: capacidade entre 1 e 50 pessoas.",
    });
  });
});

describe("parseClosure", () => {
  it("dia e motivo", () => {
    expect(parseClosure("2026-12-25", " Natal ")).toEqual({
      ok: true,
      day: "2026-12-25",
      reason: "Natal",
    });
    expect(parseClosure("25/12/2026", "Natal").ok).toBe(false);
    expect(parseClosure("2026-12-25", "").ok).toBe(false);
  });
});
