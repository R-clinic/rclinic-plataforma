import { describe, expect, it } from "vitest";
import { formatPhone, isPortugueseMobile, normalizePhone } from "./phone";

describe("normalizePhone", () => {
  it.each([
    ["912345678", "+351912345678"],
    ["912 345 678", "+351912345678"],
    ["912-345-678", "+351912345678"],
    ["+351 912 345 678", "+351912345678"],
    ["00351912345678", "+351912345678"],
    ["(+351) 912.345.678", "+351912345678"],
    ["  234 123 456 ", "+351234123456"],
  ])("normaliza %j para %s", (input, expected) => {
    expect(normalizePhone(input)).toBe(expected);
  });

  it("aceita números estrangeiros com indicativo", () => {
    expect(normalizePhone("+34 612 345 678")).toBe("+34612345678");
    expect(normalizePhone("0044 7911 123456")).toBe("+447911123456");
  });

  it.each([
    "",
    "   ",
    "12345",
    "812345678", // nenhum número PT começa por 8
    "91234567", // 8 dígitos
    "9123456789", // 10 dígitos
    "+351 81 234 5678",
    "+0 123 456 789",
    "912abc678",
    "ligar 912345678",
  ])("rejeita %j", (input) => {
    expect(normalizePhone(input)).toBeNull();
  });

  it("dá o mesmo resultado para formas diferentes do mesmo número", () => {
    const forms = ["912345678", "+351912345678", "00351 912 345 678"];
    expect(new Set(forms.map(normalizePhone)).size).toBe(1);
  });
});

describe("isPortugueseMobile", () => {
  it.each(["+351912345678", "+351923456789", "+351934567890", "+351961234567"])(
    "%s é telemóvel",
    (n) => expect(isPortugueseMobile(n)).toBe(true),
  );

  it.each(["+351234123456", "+351951234567", "+34612345678"])(
    "%s não é telemóvel PT",
    (n) => expect(isPortugueseMobile(n)).toBe(false),
  );
});

describe("formatPhone", () => {
  it("portugueses com espaços; outros iguais; vazio = null", () => {
    expect(formatPhone("+351910000001")).toBe("+351 910 000 001");
    expect(formatPhone("+34600111222")).toBe("+34600111222");
    expect(formatPhone(null)).toBeNull();
    expect(formatPhone("")).toBeNull();
  });
});
