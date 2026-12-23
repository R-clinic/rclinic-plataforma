import { describe, expect, it } from "vitest";
import { bookingCookieValue } from "./booking-cookie";
import { bookingPath } from "./format";

describe("marcar a partir do site", () => {
  it("o link leva a especialidade (o Pilates vai para a entrada)", () => {
    expect(bookingPath("fisioterapia")).toBe(
      "/cliente/marcar?especialidade=fisioterapia",
    );
    expect(bookingPath("pilates")).toBe("/cliente");
    expect(bookingPath(null)).toBe("/cliente");
    expect(bookingPath("<x>")).toBe("/cliente");
  });
  it("o cookie só guarda endereços de especialidade válidos", () => {
    expect(bookingCookieValue("terapia-da-fala")).toBe("terapia-da-fala");
    expect(bookingCookieValue("pilates")).toBeNull();
    expect(bookingCookieValue("a;b")).toBeNull();
    expect(bookingCookieValue("x".repeat(41))).toBeNull();
    expect(bookingCookieValue(null)).toBeNull();
  });
});
