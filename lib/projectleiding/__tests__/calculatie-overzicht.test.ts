import { deflateRawSync, crc32 } from "node:zlib";
import fs from "node:fs";

jest.mock("@/lib/prisma", () => ({ prismadb: {} }));
jest.mock("@/lib/documents/read-bytes", () => ({ readDocumentBytesById: jest.fn() }));
import {
  centenTekst,
  parseCalculatieOverzicht,
  urenTekstUitHonderdsten,
  uurLabel,
} from "../calculatie-overzicht";
import { overzichtUitTags } from "../calculatie-data";

const REAL = "/cursor/stores/bc-e15f01a0-fac8-4c57-88b5-f55053b857fc/uploads/Calculatie Overzicht Brehmen-Claes-Vernieuwbouw van de 8_12_2026.docx";

function zipDocx(documentXml: string): Buffer {
  return zip([{ name: "word/document.xml", data: Buffer.from(documentXml) }]);
}

function zip(files: { name: string; data: Buffer }[]): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const file of files) {
    const name = Buffer.from(file.name);
    const compressed = deflateRawSync(file.data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(crc32(file.data), 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(file.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    const chunk = Buffer.concat([local, name, compressed]);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(crc32(file.data), 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(file.data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(chunk);
    centrals.push(Buffer.concat([central, name]));
    offset += chunk.length;
  }
  const centralDir = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, centralDir, eocd]);
}

function alinea(text: string, bold = false) {
  const safe = text.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const pr = bold ? "<w:rPr><w:b/></w:rPr>" : "";
  return `<w:p><w:r>${pr}<w:t>${safe}</w:t></w:r></w:p>`;
}

function cel(alineas: string) {
  return `<w:tc>${alineas}</w:tc>`;
}

function rij(cellen: string[]) {
  return `<w:tr>${cellen.join("")}</w:tr>`;
}

function docxMetTabel(rijen: string) {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
    <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
      <w:body><w:p><w:r><w:drawing><w:tbl>${rijen}</w:tbl></w:drawing></w:r></w:p></w:body>
    </w:document>`;
  return zipDocx(xml);
}

const KOP = rij([
  cel(alinea("Naam")),
  cel(alinea("Basisprijs")),
  cel(alinea("Korting")),
  cel(alinea("Nettoprijs")),
  cel(alinea("Winst")),
  cel(alinea("Totaal", true)),
]);

describe("calculatieoverzicht", () => {
  it("leest vet als verkoop, nettoprijs zonder winst als materiaal, en splitst de uren", () => {
    const bytes = docxMetTabel([
      rij([cel(alinea("Projectnaam: Brehmen-Claes-Vernieuwbouw"))]),
      rij([cel(alinea("Calculatie: ERPLUS CALC"))]),
      KOP,
      rij([
        cel(alinea("Profielen")),
        cel(alinea("68.705,34")),
        cel(`${alinea("- 38.140,28")}${alinea("55,51%")}`),
        cel(alinea("30.565,05")),
        cel(`${alinea("+ 17.116,43")}${alinea("56%")}`),
        cel(alinea("47.681,49", true)),
      ]),
      rij([
        cel(`${alinea("Profielen")}${alinea("Verlies: 16,96 % Toeslag : 20,42 %")}`),
        cel(alinea("14.027,94")),
        cel(`${alinea("- 7.686,59")}${alinea("54,79%")}`),
        cel(alinea("6.341,35")),
        cel(`${alinea("+ 3.551,16")}${alinea("56%")}`),
        cel(alinea("9.892,51", true)),
      ]),
      rij([
        cel(alinea("Totaal Profielen")),
        cel(alinea("82.733,28")),
        cel(`${alinea("- 45.826,87")}${alinea("55,39%")}`),
        cel(alinea("36.906,41")),
        cel(alinea("+ 20.667,59")),
        cel(alinea("57.573,99", true)),
      ]),
      rij([
        cel(alinea("Beslag ")),
        cel(alinea("11.377,96")),
        cel(`${alinea("- 3.072,05")}${alinea("27%")}`),
        cel(alinea("8.305,91")),
        cel(`${alinea("+ 4.651,31")}${alinea("56%")}`),
        cel(alinea("12.957,22", true)),
      ]),
      rij([
        cel(alinea("Glas")),
        cel(alinea("Oppervlakte : 251,89 m²")),
        cel(alinea("0")),
        cel(alinea("57.149,85")),
        cel(alinea("+ 0")),
        cel(alinea("57.149,85", true)),
      ].slice(0, 1).concat([
        cel(`${alinea("57.149,85")}`),
        cel(`${alinea("0")}${alinea("0%")}`),
        cel(alinea("57.149,85")),
        cel(`${alinea("+ 0")}${alinea("0%")}`),
        cel(alinea("57.149,85", true)),
      ])),
      rij([
        cel(`${alinea("Productie")}${alinea("Prijs: 26 €/h")}`),
        cel(`${alinea("6.129,07")}${alinea("235,73 h")}`),
        cel(`${alinea("0")}${alinea("0%")}`),
        cel(alinea("6.129,07")),
        cel(`${alinea("+ 0")}${alinea("0%")}`),
        cel(alinea("6.129,07", true)),
      ]),
      rij([
        cel(`${alinea("Montage")}${alinea("Prijs: 31 €/h")}`),
        cel(`${alinea("4.108,91")}${alinea("132,55 h")}`),
        cel(`${alinea("0")}${alinea("0%")}`),
        cel(alinea("4.108,91")),
        cel(`${alinea("+ 0")}${alinea("0%")}`),
        cel(alinea("4.108,91", true)),
      ]),
      rij([
        cel(`${alinea("Montage 02")}${alinea("Prijs: 31 €/h")}`),
        cel(`${alinea("6.691,66")}${alinea("215,86 h")}`),
        cel(`${alinea("0")}${alinea("0%")}`),
        cel(alinea("6.691,66")),
        cel(`${alinea("+ 0")}${alinea("0%")}`),
        cel(alinea("6.691,66", true)),
      ]),
      rij([
        cel(alinea("zonder winst")),
        cel(alinea("375,03")),
        cel(`${alinea("0")}${alinea("0%")}`),
        cel(alinea("375,03")),
        cel(`${alinea("+ 0")}${alinea("0%")}`),
        cel(alinea("375,03", true)),
      ]),
      rij([
        cel(alinea("Totaal")),
        cel(alinea("180.379,26")),
        cel(`${alinea("- 51.679,39")}${alinea("28,65%")}`),
        cel(alinea("128.699,87")),
        cel(`${alinea("+ 30.377,39")}${alinea("23,6%")}`),
        cel(alinea("159.077,26", true)),
      ]),
    ].join(""));

    const overzicht = parseCalculatieOverzicht(bytes);
    expect(overzicht?.projectnaam).toBe("Brehmen-Claes-Vernieuwbouw");
    expect(overzicht?.bron).toBe("ERPLUS CALC");
    expect(overzicht?.verkoopTotaal).toEqual({ tekst: "159.077,26", centen: 15907726 });
    expect(overzicht?.materiaal.find((regel) => regel.naam === "Totaal Profielen")?.teltMee).toBe(true);
    expect(overzicht?.materiaal.find((regel) => regel.naam === "Profielen" && !regel.toelichting)?.teltMee).toBe(false);
    expect(overzicht?.materiaalNettoCenten).toBe(3690641 + 830591 + 5714985 + 37503);
    expect(overzicht?.uren.productie).toMatchObject({ urenTekst: "235,73 h", urenHonderdsten: 23573, tariefCenten: 2600, tariefTekst: "Prijs: 26 €/h" });
    expect(overzicht?.uren.montage).toMatchObject({ urenHonderdsten: 13255, tariefCenten: 3100 });
    expect(overzicht?.uren.werf).toMatchObject({ naam: "Montage 02", label: "werf", urenHonderdsten: 21586 });
    expect(overzicht?.urenHonderdsten).toBe(23573 + 13255 + 21586);
    expect(uurLabel("Montage 02")).toBe("werf");
    expect(centenTekst(11177023)).toBe("111.770,23");
    expect(urenTekstUitHonderdsten(58414)).toBe("584,14");
  });

  it("laat een Word-bestand zonder overzicht leeg", () => {
    const bytes = docxMetTabel(rij([cel(alinea("Alleen een brief"))]));
    expect(parseCalculatieOverzicht(bytes)).toBeNull();
  });

  it("bewaart het gelezen overzicht en weigert een andere versie", () => {
    const bytes = docxMetTabel([
      KOP,
      rij([
        cel(alinea("Beslag")),
        cel(alinea("1")),
        cel(alinea("0")),
        cel(alinea("8,00")),
        cel(alinea("0")),
        cel(alinea("8,00", true)),
      ]),
    ].join(""));
    const overzicht = parseCalculatieOverzicht(bytes);
    expect(overzichtUitTags({ calculatieOverzicht: { v: 1, ...overzicht } })).toEqual(overzicht);
    expect(overzichtUitTags({ calculatieOverzicht: { v: 2, ...overzicht } })).toBeNull();
    expect(overzichtUitTags({})).toBeNull();
  });
});

const real = fs.existsSync(REAL) ? fs.readFileSync(REAL) : null;

describe("calculatieoverzicht Brehmen-Claes", () => {
  const itReal = real ? it : it.skip;
  itReal("leest het aangeleverde docx, zonder bedragen die er niet in staan", () => {
    const overzicht = parseCalculatieOverzicht(real as Buffer);
    expect(overzicht).toMatchObject({
      projectnaam: "Brehmen-Claes-Vernieuwbouw",
      bron: "ERPLUS CALC",
      materiaalNettoCenten: 11177023,
      urenHonderdsten: 58414,
      verkoopTotaal: { tekst: "159.077,26", centen: 15907726 },
    });
    expect(overzicht?.materiaal.map((regel) => [regel.naam, regel.netto.tekst, regel.verkoop?.tekst ?? null, regel.teltMee])).toEqual([
      ["Profielen", "30.565,05", "47.681,49", false],
      ["Profielen", "6.341,35", "9.892,51", false],
      ["Totaal Profielen", "36.906,41", "57.573,99", true],
      ["Beslag", "8.305,91", "12.957,22", true],
      ["Toebehoren", "7.647,34", "11.929,85", true],
      ["Rubbers", "1.385,69", "2.161,67", true],
      ["Glas", "57.149,85", "57.149,85", true],
      ["zonder winst", "375,03", "375,03", true],
    ]);
    expect(overzicht?.uren.productie).toMatchObject({
      urenTekst: "235,73 h",
      urenHonderdsten: 23573,
      tariefTekst: "Prijs: 26 €/h",
      tariefCenten: 2600,
      bedrag: { tekst: "6.129,07", centen: 612907 },
      verkoop: { tekst: "6.129,07", centen: 612907 },
    });
    expect(overzicht?.uren.montage).toMatchObject({
      naam: "Montage",
      urenTekst: "132,55 h",
      urenHonderdsten: 13255,
      tariefTekst: "Prijs: 31 €/h",
      tariefCenten: 3100,
      bedrag: { tekst: "4.108,91", centen: 410891 },
    });
    expect(overzicht?.uren.werf).toMatchObject({
      naam: "Montage 02",
      label: "werf",
      urenTekst: "215,86 h",
      urenHonderdsten: 21586,
      tariefTekst: "Prijs: 31 €/h",
      tariefCenten: 3100,
      bedrag: { tekst: "6.691,66", centen: 669166 },
      verkoop: { tekst: "6.691,66", centen: 669166 },
    });
    const mee = overzicht?.materiaal.filter((regel) => regel.teltMee).reduce((som, regel) => som + regel.netto.centen, 0);
    expect(mee).toBe(11177023);
    expect(centenTekst(mee ?? 0)).toBe("111.770,23");
  });
});
