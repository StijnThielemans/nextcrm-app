/** @jest-environment node */

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { UrenBoard as Board } from "@/lib/uren/types";
import { EMPTY_REGELING } from "@/lib/uren/prestaties";

jest.mock("next-intl", () => ({
  useTranslations: () => (key: string) => ({
    "presence.away": "Afwezig",
    "punch.in": "Inklokken",
    "punch.out": "Uitklokken",
    noPunch: "Nog geen stempel.",
    noWork: "Nog geen prestatie.",
    notFilled: "Nog niet ingevuld.",
    allPunches: "Alle stempels",
    holidayFor: "Vakantie voor",
  }[key] ?? key),
}));

jest.mock("@/actions/uren/actions", () => ({
  clockPunch: jest.fn(),
  saveRegeling: jest.fn(),
  addVakantie: jest.fn(),
  removeVakantie: jest.fn(),
}));

import { UrenBoard } from "@/app/[locale]/(routes)/uren/UrenBoard";

const empty: Board = {
  viewerName: "Ideler Yannick",
  presence: "away",
  allowed: ["in"],
  punches: [],
  isAdmin: false,
  people: [],
  recent: [],
  periode: "dag",
  anchor: "2026-07-01",
  periodeLabel: "woensdag 1 juli",
  prevAnchor: "2026-06-30",
  nextAnchor: "2026-07-02",
  prestaties: [
    {
      userId: "me",
      label: "Ideler Yannick",
      days: [],
      totalMinutes: null,
      totalLabel: null,
      regelingMinutes: null,
      regelingLabel: null,
      openSince: null,
    },
  ],
  regeling: { ...EMPTY_REGELING },
  vakanties: [],
};

describe("urenscherm", () => {
  it("toont inklokken en geen verzonnen stempel", () => {
    const html = renderToStaticMarkup(createElement(UrenBoard, { initial: empty }));
    expect(html).toContain("Ideler Yannick");
    expect(html).toContain("Afwezig");
    expect(html).toContain("Inklokken");
    expect(html).toContain("Nog geen stempel.");
    expect(html).toContain("Nog geen prestatie.");
    expect(html).toContain("Nog niet ingevuld.");
    expect(html).not.toContain("Uitklokken");
    expect(html).toContain("min-h-16");
    expect(html).toContain("w-full");
    expect(html).not.toContain("08:00");
    expect(html).not.toContain("Datafox");
    expect(html).not.toContain("badge");
  });

  it("toont voor een beheerder de stempels, zonder klok of badge", () => {
    const admin: Board = {
      ...empty,
      isAdmin: true,
      people: [{ id: "11111111-1111-4111-8111-111111111111", label: "Ideler Yannick" }],
      recent: [],
    };
    const html = renderToStaticMarkup(createElement(UrenBoard, { initial: admin }));
    expect(html).toContain("Alle stempels");
    expect(html).toContain("Nog geen stempel.");
    expect(html).toContain("Vakantie voor");
    expect(html).not.toContain("Datafox");
    expect(html).not.toContain("badge");
    expect(html).not.toContain("/api/terminals/datafox");
    expect(html).not.toContain("08:00");
  });
});
