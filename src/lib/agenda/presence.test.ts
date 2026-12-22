import { describe, expect, it } from "vitest";
import { presenceSegments, presenceTimes } from "./presence";

// 10:00–10:45 em Lisboa (inverno = UTC).
const start = new Date("2027-01-12T10:00:00Z");
const end = new Date("2027-01-12T10:45:00Z");

describe("presenceTimes", () => {
  it("sem horas escolhidas usa as da marcação", () => {
    const t = presenceTimes(start, end, undefined, "");
    expect(t).toMatchObject({ invalid: false, edited: false });
    expect(t.from).toEqual(start);
    expect(t.to).toEqual(end);
  });

  it("as horas escolhidas ficam no dia da marcação (hora de Lisboa)", () => {
    const t = presenceTimes(start, end, "09:30", "11:15");
    expect(t).toMatchObject({ invalid: false, edited: true });
    expect(t.from.toISOString()).toBe("2027-01-12T09:30:00.000Z");
    expect(t.to.toISOString()).toBe("2027-01-12T11:15:00.000Z");
  });

  it("no verão conta a hora de Lisboa (UTC+1)", () => {
    const s = new Date("2027-07-12T09:00:00Z"); // 10:00 em Lisboa
    const t = presenceTimes(
      s,
      new Date("2027-07-12T09:45:00Z"),
      "10:00",
      "12:00",
    );
    expect(t.from.toISOString()).toBe("2027-07-12T09:00:00.000Z");
    expect(t.to.toISOString()).toBe("2027-07-12T11:00:00.000Z");
  });

  it("fim antes do início ou hora mal escrita volta às da marcação", () => {
    expect(presenceTimes(start, end, "11:00", "10:00")).toMatchObject({
      invalid: true,
      from: start,
      to: end,
    });
    expect(presenceTimes(start, end, "25:00", "10:00").invalid).toBe(true);
    expect(presenceTimes(start, end, "10:00", "10:00").invalid).toBe(true);
  });

  it("iguais às da marcação não contam como mudadas", () => {
    expect(presenceTimes(start, end, "10:00", "10:45").edited).toBe(false);
  });
});

describe("presenceSegments", () => {
  const base = {
    client: "Ana Silva",
    companion: "",
    company: "Rclinic Lda",
    from: start,
    to: end,
    discipline: null,
  };
  const text = (s: { text: string }[]) => s.map((x) => x.text).join("");

  it("diz o nome, o sítio, o dia e as horas, sem especialidade", () => {
    expect(text(presenceSegments(base))).toBe(
      "Para os devidos efeitos, declara-se que Ana Silva esteve presente nas instalações da Rclinic Lda no dia 12/01/2027, entre as 10:00 e as 10:45.",
    );
  });

  it("acompanhante e especialidade só quando escolhidos; nomes a negrito", () => {
    const s = presenceSegments({
      ...base,
      companion: "Rui Silva",
      discipline: "Fisioterapia",
    });
    expect(text(s)).toContain("Rui Silva esteve presente");
    expect(text(s)).toContain(
      "como acompanhante de Ana Silva, em consulta de Fisioterapia.",
    );
    expect(s.filter((x) => x.bold).map((x) => x.text)).toEqual([
      "Rui Silva",
      "Ana Silva",
    ]);
  });
});
