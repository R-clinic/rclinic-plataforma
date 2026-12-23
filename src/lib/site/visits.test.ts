import { describe, expect, it } from "vitest";
import {
  cleanVisitPath,
  isBot,
  share,
  visitDevice,
  visitPathLabel,
  visitSource,
} from "./visits";

const own = ["rclinicvagos.pt", "agenda.rclinicvagos.pt"];

describe("cleanVisitPath", () => {
  it("limpa e valida", () => {
    expect(cleanVisitPath("/especialidades/fisioterapia/?x=1")).toBe(
      "/especialidades/fisioterapia",
    );
    expect(cleanVisitPath("/")).toBe("/");
    expect(cleanVisitPath("/a/b/c")).toBeNull();
    expect(cleanVisitPath("/<script>")).toBeNull();
    expect(cleanVisitPath(3)).toBeNull();
  });
});

describe("visitSource", () => {
  it("origem pelo endereço anterior", () => {
    expect(visitSource("", own)).toBe("direct");
    expect(visitSource("https://www.google.pt/", own)).toBe("google");
    expect(visitSource("https://duckduckgo.com/", own)).toBe("search");
    expect(visitSource("https://l.facebook.com/x", own)).toBe("social");
    expect(visitSource("https://rclinicvagos.pt/pilates", own)).toBe(
      "internal",
    );
    expect(visitSource("internal", own)).toBe("internal");
    expect(visitSource("https://exemplo.pt/", own)).toBe("other");
    expect(visitSource("lixo", own)).toBe("other");
  });
});

describe("aparelho e robôs", () => {
  it("telemóvel ou computador", () => {
    expect(visitDevice("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)")).toBe(
      "mobile",
    );
    expect(visitDevice("Mozilla/5.0 (Windows NT 10.0)")).toBe("desktop");
  });
  it("robôs não contam", () => {
    expect(isBot("Googlebot/2.1")).toBe(true);
    expect(isBot("WhatsApp/2.23")).toBe(true);
    expect(isBot(null)).toBe(true);
    expect(isBot("Mozilla/5.0 (Macintosh) Safari/605")).toBe(false);
  });
});

describe("nomes", () => {
  it("páginas", () => {
    expect(visitPathLabel("/")).toBe("Início");
    expect(visitPathLabel("/especialidades/terapia-da-fala")).toBe(
      "Terapia da fala",
    );
    expect(visitPathLabel("/conselhos/pausas")).toBe("Artigo: Pausas");
    expect(share(1, 4)).toBe(25);
    expect(share(1, 0)).toBe(0);
  });
});
