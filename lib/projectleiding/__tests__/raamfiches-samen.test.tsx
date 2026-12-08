import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

(global as unknown as { React: typeof React }).React = React;

import { Raamfiches } from "@/app/[locale]/(routes)/projectleiding/projecten/[projectId]/Raamfiches";
import type { Raamfiche, RaamficheBoard } from "../raamfiches";
import type { VorderingView } from "../vordering";

jest.mock("@prisma/client", () => ({
  Prisma: {
    Decimal: class Decimal {
      n: number;
      constructor(value: unknown) {
        this.n = Number(value);
      }
      gt(other: { n?: number }) {
        return this.n > Number(other?.n ?? other);
      }
      toFixed(digits: number) {
        return this.n.toFixed(digits);
      }
    },
  },
}));
jest.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));
jest.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ refresh: jest.fn() }),
  Link: ({ href, children, ...rest }: { href: string; children?: React.ReactNode }) =>
    React.createElement("a", { href, ...rest }, children),
}));
jest.mock("@/actions/crm/projectleiding/vordering", () => ({
  saveVorderingPercentAction: jest.fn(),
  saveVorderingMeerwerkAction: jest.fn(),
  createVorderingFactuurAction: jest.fn(),
}));
jest.mock("@/actions/crm/projectleiding/raamfiches", () => ({
  previewWerfficheAction: jest.fn(),
  savePostInstallChecklistAction: jest.fn(),
  saveRaamficheNoteAction: jest.fn(),
  saveRaamfichePdfAction: jest.fn(),
}));

function fiche(number: string, withPhoto: boolean): Raamfiche {
  return {
    id: number,
    number,
    place: "keuken",
    note: "dorpel",
    situering: null,
    detail: null,
    facade: null,
    photo: withPhoto ? { documentId: "foto-1", url: "/werf.jpg", name: "werf.jpg", marks: [] } : null,
    calculatiePhoto: null,
    projectPhoto: null,
    ok: false,
  };
}

function board(fiches: Raamfiche[], layout: RaamficheBoard["layout"] = "nieuwbouw"): RaamficheBoard {
  return {
    status: fiches.length ? "ready" : "empty",
    documentId: "tc-1",
    layout,
    fiches,
    checklist: fiches.map((item) => ({ number: item.number, ok: item.number === "11", notes: item.number === "11" ? "nakijken" : "" })),
    materials: [],
  };
}

function view(): VorderingView {
  return {
    projectId: "project-1",
    projectNumber: "1000000126",
    customerName: "Ramenshop",
    status: "GEWONNEN",
    locked: false,
    quotes: [{
      id: "quote-1",
      pdfId: "pdf-1",
      name: "offerte.pdf",
      won: true,
      gross: 4000,
      vatRate: 21,
      positions: [
        { id: "0", number: "11", title: "Raamelement 660mm x 350mm", text: "vast raam", quantity: "1,00 stuk(s)", price: 1160.09 },
        { id: "2", number: "ROL.12", title: "Rol", text: "rolluik", quantity: "1,00 stuk(s)", price: 1024.78 },
      ],
    }],
    percents: {},
    meerwerk: [],
    factuur: null,
  };
}

function html(fiches: Raamfiche[], layout: RaamficheBoard["layout"] = "nieuwbouw") {
  return renderToStaticMarkup(React.createElement(Raamfiches, {
    projectId: "project-1",
    projectName: "Woning",
    projectNumber: "1000000126",
    board: board(fiches, layout),
    locked: false,
    vordering: view(),
  }));
}

const NIEUWBOUW_VELDEN = [
  "Situering op het grondplan",
  "Detail op het grondplan",
  "Gevel/snede",
  "Werffoto met nummer",
] as const;

const RENOVATIE_VELDEN = [
  "Foto calculatie",
  "Foto projectleiding",
  "Opmerking",
] as const;

function part(markup: string, number: string, name: string): string {
  const line = markup.split(`data-testid="raam-lijn" data-number="${number}"`)[1] ?? "";
  const next = line.split('data-testid="raam-lijn"')[0] ?? line;
  const chunk = next.split(`data-part="${name}"`)[1] ?? "";
  return chunk.split('data-part="')[0] ?? "";
}

describe("samengevoegde raamlijn", () => {
  it("toont de programmafoto, het aantikvak en de opmerking op hetzelfde nummer", () => {
    const markup = html([fiche("11", true)]);
    const fichePart = part(markup, "11", "fiche");
    const checkPart = part(markup, "11", "checklist");
    const vordPart = part(markup, "11", "vordering");
    for (const label of NIEUWBOUW_VELDEN) expect(fichePart).toContain(label);
    expect(fichePart).toContain('data-testid="raamfiche-photo"');
    expect(fichePart).toContain("/werf.jpg");
    expect(fichePart).not.toContain('data-testid="raam-knipsel"');
    expect(fichePart).not.toContain("Foto of knipsel");
    expect(fichePart).toContain('data-testid="raamfiche-note"');
    expect(fichePart).toContain('data-testid="raamfiche-save"');
    expect(fichePart).toContain("dorpel");
    expect(fichePart).not.toContain(">—<");
    expect(checkPart).toContain('data-testid="checklist-ok"');
    expect(checkPart).toContain("checked");
    expect(checkPart).toContain('data-testid="checklist-note"');
    expect(checkPart).toContain("nakijken");
    expect(checkPart).not.toContain(">—<");
    expect(vordPart).toContain('data-testid="vordering-procent-quote-1:0"');
    expect(markup.split('data-testid="vordering-alle-procenten"').length - 1).toBe(1);
    expect(vordPart).toContain("1.160,09");
    expect(vordPart).toContain('data-figuur="leesbaar"');
    expect(vordPart).toContain("/api/crm/dossiers/project-1/quotes/pdf-1/positions/0/image");
  });

  it("laat het knipsel na opmerking weg en toont de offertefoto achteraan bij de vordering", () => {
    const markup = html([fiche("11", false)]);
    const rol = part(markup, "ROL.12", "fiche");
    const rolVord = part(markup, "ROL.12", "vordering");
    const check = part(markup, "ROL.12", "checklist");
    expect(markup).not.toContain('data-testid="raam-knipsel"');
    expect(markup).not.toContain("Foto of knipsel");
    expect(rol).toContain(">—<");
    expect(rol).not.toContain('data-testid="raamfiche-velden"');
    expect(rolVord).toContain("/api/crm/dossiers/project-1/quotes/pdf-1/positions/2/image");
    expect(rolVord).toContain('data-figuur="leesbaar"');
    expect(check).toContain('data-testid="checklist-ok"');
    expect(check).toContain('placeholder="Opmerking"');
    expect(rolVord).toContain('data-testid="vordering-procent-quote-1:2"');
    const zonderFoto = part(markup, "11", "fiche");
    const vord11 = part(markup, "11", "vordering");
    for (const label of NIEUWBOUW_VELDEN) expect(zonderFoto).toContain(label);
    expect(zonderFoto).toContain("Geen grondplan");
    expect(zonderFoto).toContain('data-testid="raamfiche-note"');
    expect(zonderFoto).toContain('data-testid="raamfiche-save"');
    expect(zonderFoto).toContain("dorpel");
    expect(vord11).toContain("/api/crm/dossiers/project-1/quotes/pdf-1/positions/0/image");
    expect(vord11).toContain('data-figuur="leesbaar"');
  });

  it("zet vier velden op nieuwbouw en drie op renovatie, naast checklist en vordering", () => {
    const nieuw = html([fiche("11", false)]);
    const ficheNieuw = part(nieuw, "11", "fiche");
    expect(nieuw).toContain('data-layout="nieuwbouw"');
    expect(ficheNieuw).toContain('data-testid="raamfiche-velden"');
    for (const label of NIEUWBOUW_VELDEN) expect(ficheNieuw).toContain(label);
    expect(ficheNieuw).not.toContain("Foto calculatie");
    expect(ficheNieuw).not.toContain("Foto projectleiding");
    expect(part(nieuw, "11", "checklist")).toContain('data-testid="checklist-ok"');
    expect(part(nieuw, "11", "vordering")).toContain('data-testid="vordering-procent-quote-1:0"');

    const renovatie = html([fiche("11", false)], "renovatie");
    const ficheRenovatie = part(renovatie, "11", "fiche");
    expect(renovatie).toContain('data-layout="renovatie"');
    for (const label of RENOVATIE_VELDEN) expect(ficheRenovatie).toContain(label);
    for (const label of NIEUWBOUW_VELDEN) expect(ficheRenovatie).not.toContain(label);
    expect(ficheRenovatie).toContain("Geen foto calculatie");
    expect(ficheRenovatie).toContain("Geen foto projectleiding");
    expect(ficheRenovatie).toContain("dorpel");
    expect(ficheRenovatie).toContain('data-testid="raamfiche-save"');
    expect(ficheRenovatie).not.toContain('data-testid="raam-knipsel"');
    expect(ficheRenovatie).not.toContain("Foto of knipsel");
    expect(part(renovatie, "11", "checklist")).toContain('data-testid="checklist-note"');
    expect(part(renovatie, "11", "vordering")).toContain('data-testid="vordering-procent-quote-1:0"');
    expect(part(renovatie, "11", "vordering")).toContain('data-figuur="leesbaar"');
    expect(part(renovatie, "11", "vordering")).toContain("/api/crm/dossiers/project-1/quotes/pdf-1/positions/0/image");
  });

  it("zet fiche, checklist en vordering van één positie op één rij", () => {
    const markup = html([fiche("11", true)]);
    const marker = markup.indexOf('data-testid="raam-lijn"');
    const open = markup.slice(markup.lastIndexOf("<article", marker), markup.indexOf(">", marker) + 1);
    expect(open).toContain("flex-wrap");
    expect(open).toContain("xl:flex-nowrap");
    const fichePart = part(markup, "11", "fiche");
    expect(fichePart).toContain('data-compact="true"');
    for (const label of NIEUWBOUW_VELDEN) expect(fichePart).toContain(label);
    expect(fichePart).toContain('data-testid="raamfiche-note"');
    expect(fichePart).toContain('data-testid="raamfiche-save"');
    expect(fichePart).toContain("dorpel");
    expect(fichePart).not.toContain('data-testid="raam-knipsel"');
    expect(fichePart).not.toContain("Foto of knipsel");
    expect(fichePart).toContain("max-h-48");
    expect(fichePart).toContain("w-56");
    expect(fichePart).toContain("shrink-0");
    expect(fichePart).not.toContain("max-h-14");
    expect(fichePart).not.toContain("max-h-12");
    expect(fichePart).not.toContain("max-h-72");
    const checkPart = part(markup, "11", "checklist");
    expect(checkPart).toContain('data-testid="checklist-ok"');
    expect(checkPart).toContain("checked");
    expect(checkPart).toContain('data-testid="checklist-note"');
    expect(checkPart).toContain("nakijken");
    const vordPart = part(markup, "11", "vordering");
    expect(vordPart).toContain('data-testid="vordering-procent-quote-1:0"');
    expect(vordPart).toContain("1.160,09");
    expect(vordPart).toContain('data-figuur="leesbaar"');
    expect(vordPart).not.toContain('data-figuur="klein"');
    expect(vordPart).toContain("max-h-48");
    expect(vordPart).toContain("min-w-40");
    expect(vordPart).not.toContain("max-h-12");
    expect(vordPart).not.toContain("max-w-16");
    expect(vordPart).not.toContain("max-h-72");
    expect(markup).toContain('data-testid="checklist-save"');

    const renovatie = html([fiche("11", false)], "renovatie");
    const ficheRenovatie = part(renovatie, "11", "fiche");
    expect(ficheRenovatie).toContain('data-compact="true"');
    for (const label of RENOVATIE_VELDEN) expect(ficheRenovatie).toContain(label);
    for (const label of NIEUWBOUW_VELDEN) expect(ficheRenovatie).not.toContain(label);
    expect(ficheRenovatie).not.toContain('data-testid="raam-knipsel"');
    expect(ficheRenovatie).toContain('data-testid="raamfiche-save"');
    const vordRenovatie = part(renovatie, "11", "vordering");
    expect(vordRenovatie).toContain('data-figuur="leesbaar"');
    expect(vordRenovatie).toContain("max-h-48");
    expect(vordRenovatie).not.toContain("max-h-12");
    expect(vordRenovatie).not.toContain('data-figuur="klein"');
  });

  it("toont de werffoto's op renovatie en de RaamStudio-velden op nieuwbouw", () => {
    const metFotos: Raamfiche = {
      ...fiche("11", false),
      calculatiePhoto: { documentId: "calc", url: "/fotos/calc.jpg", name: "calc.jpg", marks: [] },
      projectPhoto: { documentId: "lead", url: "/fotos/lead.jpg", name: "lead.jpg", marks: [] },
    };
    const renovatie = html([metFotos], "renovatie");
    const ficheRenovatie = part(renovatie, "11", "fiche");
    expect(ficheRenovatie).toContain("/fotos/calc.jpg");
    expect(ficheRenovatie).toContain("/fotos/lead.jpg");
    expect(ficheRenovatie).toContain("Foto calculatie");
    expect(ficheRenovatie).toContain("Foto projectleiding");
    expect(ficheRenovatie).toContain('data-testid="raamfiche-note"');
    expect(ficheRenovatie).toContain('data-testid="raamfiche-save"');
    expect(ficheRenovatie).not.toContain("Situering op het grondplan");
    expect(ficheRenovatie).not.toContain("Werffoto met nummer");
    expect(ficheRenovatie).not.toContain('data-testid="raam-knipsel"');
    expect(ficheRenovatie).not.toContain("Foto of knipsel");
    expect(part(renovatie, "11", "checklist")).toContain('data-testid="checklist-ok"');
    expect(part(renovatie, "11", "vordering")).toContain('data-testid="vordering-procent-quote-1:0"');
    expect(part(renovatie, "11", "vordering")).toContain('data-figuur="leesbaar"');
    expect(part(renovatie, "11", "vordering")).toContain("/api/crm/dossiers/project-1/quotes/pdf-1/positions/0/image");

    const nieuwbouw = html([{
      ...fiche("11", true),
      calculatiePhoto: metFotos.calculatiePhoto,
      projectPhoto: metFotos.projectPhoto,
    }]);
    const ficheNieuw = part(nieuwbouw, "11", "fiche");
    expect(ficheNieuw).toContain("/werf.jpg");
    expect(ficheNieuw).not.toContain("/fotos/calc.jpg");
    expect(ficheNieuw).not.toContain("Foto calculatie");
    expect(ficheNieuw).not.toContain("Foto projectleiding");
    expect(ficheNieuw).not.toContain('data-testid="raam-knipsel"');
    expect(ficheNieuw).not.toContain("Foto of knipsel");
    expect(part(nieuwbouw, "11", "vordering")).toContain('data-figuur="leesbaar"');
    expect(part(nieuwbouw, "11", "vordering")).toContain("/api/crm/dossiers/project-1/quotes/pdf-1/positions/0/image");
    for (const label of NIEUWBOUW_VELDEN) expect(ficheNieuw).toContain(label);
  });
});
