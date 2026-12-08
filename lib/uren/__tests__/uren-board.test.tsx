/** @jest-environment node */

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { placeForClockIn, readableAddress, reverseGeocode } from "@/lib/uren/address";
import type { UrenBoard as Board, UrenPunchView } from "@/lib/uren/types";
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
  doelen: [],
  openDoel: null,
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

  it("toont een adres bij een inklok met coördinaten", async () => {
    const point = { latitude: 50.84673, longitude: 4.35247 };
    const address = await reverseGeocode(point, async (input) => {
      const url = input instanceof URL ? input : new URL(String(input));
      expect(url.searchParams.get("lat")).toBe(String(point.latitude));
      expect(url.searchParams.get("lon")).toBe(String(point.longitude));
      return Response.json({
        address: {
          house_number: "29",
          road: "Grote Markt",
          neighbourhood: "Centrumwijk",
          suburb: "Vijfhoek",
          city_district: "Brussel",
          city: "Brussel",
          postcode: "1000",
          country: "België",
        },
      });
    });
    expect(address).toBe("Grote Markt 29, 1000 Brussel");

    const place = await placeForClockIn("in", point, null, async () => address);
    expect(place?.address).toBe(address);

    const punch: UrenPunchView = {
      id: "in-1",
      userId: "me",
      label: "Ideler Yannick",
      kind: "in",
      source: "phone",
      at: "2026-12-08T07:12:00.000Z",
      day: "2026-12-08",
      timeLabel: "08:12",
      address: place?.address ?? null,
      doel: null,
    };
    const html = renderToStaticMarkup(
      createElement(UrenBoard, {
        initial: {
          ...empty,
          isAdmin: true,
          punches: [punch],
          recent: [{ ...punch, id: "in-admin" }],
        },
      }),
    );
    expect(html).toContain("Grote Markt 29, 1000 Brussel");
    expect(html.match(/data-testid="uren-address"/g)).toHaveLength(2);
  });

  it("verzint geen adres zonder locatie", async () => {
    expect(readableAddress({})).toBeNull();
    const place = await placeForClockIn("in", null, null, async () => "Verzonnenstraat 1");
    expect(place).toBeNull();
    const out = await placeForClockIn("out", { latitude: 50.84673, longitude: 4.35247 }, null, async () => "Verzonnenstraat 1");
    expect(out).toBeNull();

    const bare: UrenPunchView = {
      id: "in-bare",
      userId: "me",
      label: "Ideler Yannick",
      kind: "in",
      source: "desktop",
      at: "2026-12-08T07:12:00.000Z",
      day: "2026-12-08",
      timeLabel: "08:12",
      address: null,
      doel: null,
    };
    const html = renderToStaticMarkup(createElement(UrenBoard, { initial: { ...empty, punches: [bare] } }));
    expect(html).not.toContain("uren-address");
    expect(html).not.toContain("Verzonnenstraat");
    expect(html).not.toContain("Grote Markt");
  });

  it("laat een project of dienstdossier kiezen bij inklokken", () => {
    const html = renderToStaticMarkup(createElement(UrenBoard, {
      initial: {
        ...empty,
        doelen: [
          { id: "22222222-2222-4222-8222-222222222222", kind: "project", label: "1000000126 · Werkstraat" },
          { id: "33333333-3333-4333-8333-333333333333", kind: "dienst", label: "DNV-4 · Service" },
        ],
      },
    }));
    expect(html).toContain("data-testid=\"uren-doel\"");
    expect(html).toContain("1000000126 · Werkstraat");
    expect(html).toContain("DNV-4 · Service");
    expect(html).toContain("Projecten");
    expect(html).toContain("Dienst na verkoop");
    expect(html).not.toContain("uren-open-doel");
  });

  it("toont het open doel bij uitklokken", () => {
    const html = renderToStaticMarkup(createElement(UrenBoard, {
      initial: {
        ...empty,
        presence: "in",
        allowed: ["out", "break_start"],
        openDoel: { id: "22222222-2222-4222-8222-222222222222", kind: "project", label: "1000000126 · Werkstraat" },
      },
    }));
    expect(html).toContain("Ingeklokt op 1000000126 · Werkstraat");
    expect(html).toContain("Uitklokken");
    expect(html).not.toContain("data-testid=\"uren-doel\"");
  });
});
