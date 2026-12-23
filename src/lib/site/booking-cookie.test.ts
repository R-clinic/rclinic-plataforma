import { describe, expect, it } from "vitest";
import {
  bookingCookieFor,
  bookingCookieValue,
  readBookingCookie,
} from "./booking-cookie";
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

describe("marcar com um profissional", () => {
  const id = "59440000-0000-0000-0000-000000000001";
  it("o link leva a pessoa (só um id válido)", () => {
    expect(bookingPath("fisioterapia", id)).toBe(
      `/cliente/marcar?especialidade=fisioterapia&profissional=${id}`,
    );
    expect(bookingPath("fisioterapia", "x';")).toBe(
      "/cliente/marcar?especialidade=fisioterapia",
    );
    expect(bookingPath("pilates", id)).toBe("/cliente");
  });
  it("o cookie guarda a especialidade e a pessoa", () => {
    expect(bookingCookieFor("fisioterapia", id)).toBe(`fisioterapia~${id}`);
    expect(bookingCookieFor("fisioterapia", "nada")).toBe("fisioterapia");
    expect(bookingCookieFor("<x>", id)).toBeNull();
    expect(readBookingCookie(`fisioterapia~${id}`)).toEqual({
      slug: "fisioterapia",
      staff: id,
    });
    expect(readBookingCookie("fisioterapia")).toEqual({
      slug: "fisioterapia",
      staff: null,
    });
    expect(readBookingCookie(`a~${id}~b`)).toBeNull();
    expect(readBookingCookie("pilates")).toBeNull();
  });
});
