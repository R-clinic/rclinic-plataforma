import { describe, expect, it } from "vitest";
import { hostsFrom, publicSiteUrl, routeByHost, siteHomeHref } from "./hosts";

const APP = "https://agenda.rclinicvagos.pt";

describe("hostsFrom", () => {
  it("deriva o site do endereço da plataforma", () => {
    expect(hostsFrom(APP)).toEqual({
      app: "agenda.rclinicvagos.pt",
      site: ["rclinicvagos.pt", "www.rclinicvagos.pt"],
    });
  });
  it("sem 'agenda.' não separa nada (pré-visualizações, local)", () => {
    expect(hostsFrom("https://rclinic-plataforma.vercel.app")).toBeNull();
    expect(hostsFrom(undefined)).toBeNull();
    expect(hostsFrom("não é url")).toBeNull();
  });
});

describe("routeByHost", () => {
  it("site: páginas do site ficam; o resto vai para a plataforma", () => {
    expect(routeByHost("rclinicvagos.pt", "/", "", APP)).toBeNull();
    expect(routeByHost("www.rclinicvagos.pt", "/pilates", "", APP)).toBeNull();
    expect(routeByHost("rclinicvagos.pt", "/cliente", "?x=1", APP)).toBe(
      "https://agenda.rclinicvagos.pt/cliente?x=1",
    );
    expect(routeByHost("rclinicvagos.pt", "/agenda", "", APP)).toBe(
      "https://agenda.rclinicvagos.pt/agenda",
    );
  });
  it("páginas das especialidades são do site (só um nível)", () => {
    expect(
      routeByHost(
        "rclinicvagos.pt",
        "/especialidades/terapia-da-fala",
        "",
        APP,
      ),
    ).toBeNull();
    expect(
      routeByHost(
        "agenda.rclinicvagos.pt",
        "/especialidades/fisioterapia",
        "",
        APP,
      ),
    ).toBe("https://rclinicvagos.pt/especialidades/fisioterapia");
    expect(routeByHost("rclinicvagos.pt", "/especialidades/a/b", "", APP)).toBe(
      "https://agenda.rclinicvagos.pt/especialidades/a/b",
    );
  });
  it("plataforma: a raiz é a área de cliente; páginas do site vão para o site", () => {
    expect(routeByHost("agenda.rclinicvagos.pt", "/", "", APP)).toBe(
      "https://agenda.rclinicvagos.pt/cliente",
    );
    expect(routeByHost("agenda.rclinicvagos.pt", "/contactos", "", APP)).toBe(
      "https://rclinicvagos.pt/contactos",
    );
    expect(
      routeByHost("agenda.rclinicvagos.pt", "/agenda", "", APP),
    ).toBeNull();
  });
  it("páginas comuns e outros endereços seguem normalmente", () => {
    expect(routeByHost("rclinicvagos.pt", "/privacidade", "", APP)).toBeNull();
    expect(
      routeByHost("agenda.rclinicvagos.pt", "/privacidade", "", APP),
    ).toBeNull();
    expect(
      routeByHost("rclinic-plataforma.vercel.app", "/", "", APP),
    ).toBeNull();
    expect(routeByHost("localhost:3100", "/agenda", "", APP)).toBeNull();
  });
});

describe("publicSiteUrl", () => {
  it("usa o domínio sem agenda.", () => {
    expect(publicSiteUrl(APP)).toBe("https://rclinicvagos.pt");
  });
  it("sem agenda. usa o próprio endereço", () => {
    expect(publicSiteUrl("https://rclinic-plataforma.vercel.app/")).toBe(
      "https://rclinic-plataforma.vercel.app",
    );
    expect(publicSiteUrl(undefined)).toBe("http://localhost:3000");
  });
});

describe("siteHomeHref", () => {
  it("com domínio próprio vai para o site (não para a área de cliente)", () => {
    expect(siteHomeHref(APP)).toBe("https://rclinicvagos.pt/");
    expect(siteHomeHref(` ${APP}\n`)).toBe("https://rclinicvagos.pt/");
  });
  it("sem agenda. o site está no mesmo endereço", () => {
    expect(siteHomeHref("https://rclinic-plataforma.vercel.app")).toBe("/");
    expect(siteHomeHref(undefined)).toBe("/");
  });
});
