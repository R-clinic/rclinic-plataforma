import { describe, expect, it } from "vitest";
import { safeFilename, sniffMime } from "./files";

describe("sniffMime", () => {
  it("reconhece PDF, JPEG e PNG pelos primeiros bytes", () => {
    expect(sniffMime(new TextEncoder().encode("%PDF-1.7"))).toBe(
      "application/pdf",
    );
    expect(sniffMime(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe(
      "image/jpeg",
    );
    expect(
      sniffMime(
        new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]),
      ),
    ).toBe("image/png");
  });
  it("recusa o resto (ex.: um executável com nome .pdf)", () => {
    expect(sniffMime(new TextEncoder().encode("MZ\x90\x00"))).toBeNull();
    expect(sniffMime(new Uint8Array([]))).toBeNull();
  });
  it("nome seguro", () => {
    expect(safeFilename("../etc/passwd")).toBe(".._etc_passwd");
    expect(safeFilename("")).toBe("ficheiro");
  });
});
