import { describe, expect, it } from "vitest";
import { deflateRawSync } from "node:zlib";
import { columnIndex, parseCsv, parseXlsx } from "./table";

describe("parseCsv", () => {
  it("separador ; com aspas, BOM e linhas vazias", () => {
    expect(
      parseCsv(
        '\uFEFFNº;Nome;Morada\r\n1;"Silva; Ana";"Rua ""A"""\r\n\r\n2;Rui;\r\n',
      ),
    ).toEqual([
      ["Nº", "Nome", "Morada"],
      ["1", "Silva; Ana", 'Rua "A"'],
      ["2", "Rui", ""],
    ]);
  });

  it("descobre o separador (vírgula ou tabulação)", () => {
    expect(parseCsv("a,b\n1,2")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
    expect(parseCsv("a\tb\n1\t2")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });
});

describe("parseXlsx", () => {
  it("lê a 1.ª folha (textos partilhados, números e células vazias)", async () => {
    const shared = `<sst><si><t>Nº</t></si><si><t>Nome</t></si><si><r><t>Ana </t></r><r><t>&amp; Rui</t></r></si></sst>`;
    const sheet = `<worksheet><sheetData>
      <row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="inlineStr"><is><t>Aniv.</t></is></c></row>
      <row r="2"><c r="A2"><v>12</v></c><c r="C2"><v>29343</v></c><c r="B2" t="s"><v>2</v></c></row>
      <row r="3"><c r="B3" t="s"><v>1</v></c></row>
    </sheetData></worksheet>`;
    const zip = makeZip({
      "xl/sharedStrings.xml": shared,
      "xl/worksheets/sheet1.xml": sheet,
      "xl/worksheets/sheet2.xml": "<worksheet><sheetData/></worksheet>",
    });
    expect(await parseXlsx(zip)).toEqual([
      ["Nº", "Nome", "Aniv."],
      ["12", "Ana & Rui", "29343"],
      ["", "Nome", ""],
    ]);
  });

  it("ficheiro que não é Excel", async () => {
    await expect(
      parseXlsx(new TextEncoder().encode("olá").buffer),
    ).rejects.toThrow(/guarda como .xlsx ou CSV/);
  });

  it("letras das colunas", () => {
    expect([columnIndex("A"), columnIndex("Z"), columnIndex("AA")]).toEqual([
      0, 25, 26,
    ]);
  });
});

/** Zip mínimo (deflate) como o que o Excel grava. */
function makeZip(files: Record<string, string>): ArrayBuffer {
  const enc = new TextEncoder();
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const nameBytes = enc.encode(name);
    const data = deflateRawSync(enc.encode(text));
    const local = new Uint8Array(30 + nameBytes.length + data.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(8, 8, true);
    lv.setUint32(18, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);
    local.set(data, 30 + nameBytes.length);
    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(10, 8, true);
    cv.setUint32(20, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    locals.push(local);
    centrals.push(central);
    offset += local.length;
  }
  const centralSize = centrals.reduce((n, c) => n + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, centrals.length, true);
  ev.setUint16(10, centrals.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  const all = new Uint8Array(offset + centralSize + 22);
  let p = 0;
  for (const part of [...locals, ...centrals, end]) {
    all.set(part, p);
    p += part.length;
  }
  return all.buffer;
}
