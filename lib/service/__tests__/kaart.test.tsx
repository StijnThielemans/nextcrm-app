import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

(global as unknown as { React: typeof React }).React = React;

import { ServiceKaart } from "@/components/service/ServiceKaart";
import { googleMapsSearchUrl } from "@/lib/sales/maps-link";
import { googleMapView } from "@/lib/service/google-map";
import {
  buildServiceMap,
  EXAMPLE_DOSSIER_COUNT,
  EXAMPLE_DOSSIER_NOTE,
  EXAMPLE_VAN_COUNT,
  exampleVans,
  FLEMISH_MUNICIPALITIES,
  flandersPath,
  formatAddress,
  MAP_H,
  MAP_W,
  matchMunicipality,
  NO_OPEN_DOSSIERS,
  pickDossierAddress,
  pinPositions,
  projectFlanders,
  type MapDossierInput,
} from "@/lib/service/kaart";

jest.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: React.ReactNode }) =>
    React.createElement("a", { href, ...rest }, children),
}));

function html(node: React.ReactElement) {
  return renderToStaticMarkup(node);
}

function dossier(overrides: Partial<MapDossierInput> = {}): MapDossierInput {
  return {
    id: "d1",
    number: "DNV-9",
    title: "Raam klemt",
    status: "WACHT_OP_PLANNING",
    statusLabel: "Wacht op planning",
    customer: "Echte Klant",
    assignee: "Planner",
    street: "Markt 1",
    postalCode: "9000",
    city: "Gent",
    country: "België",
    ...overrides,
  };
}

describe("service map", () => {
  it("places example vans in random Flemish municipalities and keeps the draw deterministic", () => {
    const first = exampleVans(1);
    const again = exampleVans(1);
    const other = exampleVans(99);
    const names = new Set(FLEMISH_MUNICIPALITIES.map((place) => place.name));
    expect(first).toHaveLength(EXAMPLE_VAN_COUNT);
    expect(first.map((van) => van.municipality)).toEqual(again.map((van) => van.municipality));
    expect(first.map((van) => van.municipality).join()).not.toBe(other.map((van) => van.municipality).join());
    expect(new Set(first.map((van) => van.municipality)).size).toBe(EXAMPLE_VAN_COUNT);
    for (const van of first) {
      expect(names.has(van.municipality)).toBe(true);
      expect(van.label).toBe(`Voorbeeldwagen ${van.id.split("-")[1]}`);
      expect(van.example).toBe(true);
      expect(van.mapsUrl).toBe(googleMapsSearchUrl(`${van.municipality}, Vlaanderen`));
      expect(van.mapsUrl).not.toMatch(/\d{4}/);
    }
  });

  it("keeps municipality centers inside Flanders and draws north above south", () => {
    expect(new Set(FLEMISH_MUNICIPALITIES.map((place) => place.name)).size).toBe(FLEMISH_MUNICIPALITIES.length);
    for (const place of FLEMISH_MUNICIPALITIES) {
      expect(place.lat).toBeGreaterThan(50.6);
      expect(place.lat).toBeLessThan(51.55);
      expect(place.lng).toBeGreaterThan(2.5);
      expect(place.lng).toBeLessThan(5.95);
      const point = projectFlanders(place.lat, place.lng);
      expect(point.x).toBeGreaterThan(8);
      expect(point.x).toBeLessThan(MAP_W - 8);
      expect(point.y).toBeGreaterThan(8);
      expect(point.y).toBeLessThan(MAP_H - 8);
    }
    expect(projectFlanders(51.054, 3.717).x).toBeLessThan(projectFlanders(51.221, 4.4).x);
    expect(projectFlanders(51.35, 3.3).y).toBeLessThan(projectFlanders(50.748, 5.86).y);
    expect(flandersPath().startsWith("M")).toBe(true);
  });

  it("uses only the address that is already on the dossier", () => {
    expect(pickDossierAddress(
      { street: "Markt 1", postalCode: null, city: null, country: null },
      [{ street: "Andere 9", postalCode: "2000", city: "Antwerpen", country: null, finished: false }],
    )).toEqual({ street: "Markt 1", postalCode: null, city: null, country: null });
    expect(pickDossierAddress(
      { street: null, postalCode: null, city: null, country: null },
      [{ street: "Werfstraat 4", postalCode: "2800", city: "Mechelen", country: "België", finished: false }],
    ).city).toBe("Mechelen");
    expect(formatAddress({ street: null, postalCode: null, city: "Gent", country: null })).toBe("Gent");
    expect(formatAddress({ street: "  ", postalCode: null, city: null, country: null })).toBeNull();

    const open = buildServiceMap([dossier()], 4);
    expect(open.dossiers[0]?.address).toBe("Markt 1, 9000 Gent, België");
    expect(open.dossiers[0]?.mapsUrl).toBe(googleMapsSearchUrl("Markt 1, 9000 Gent, België"));
    expect(open.dossiers[0]?.municipality).toBe("Gent");
    expect(open.dossiers[0]?.nearestExample).toMatch(/Voorbeeldwagen/);
    expect(open.dossiers[0]?.nearestExample).toMatch(/Geen live positie/);

    const closed = buildServiceMap([dossier({ status: "GESLOTEN", customer: "Gesloten Klant" })], 4);
    expect(closed.dossiers).toEqual([]);
    expect(closed.examples).toHaveLength(EXAMPLE_DOSSIER_COUNT);

    const abroad = buildServiceMap([dossier({ city: "Gent", country: "Nederland", customer: "Buitenland" })], 4);
    expect(abroad.dossiers[0]?.lat).toBeNull();
    expect(abroad.dossiers[0]?.address).toContain("Nederland");

    const unknown = buildServiceMap([dossier({
      city: "Luik",
      postalCode: "4000",
      street: "Place 1",
      country: null,
      customer: "Waalse klant",
    })], 4);
    expect(unknown.dossiers[0]?.lat).toBeNull();
    expect(unknown.dossiers[0]?.address).toBe("Place 1, 4000 Luik");
    expect(matchMunicipality("9000 Gent")).toBe(matchMunicipality("Gent"));
    expect(matchMunicipality("Knokke")?.name).toBe("Knokke-Heist");
    expect(matchMunicipality("Heist-op-den-Berg")?.name).toBe("Heist-op-den-Berg");
  });

  it("spreads two dossiers in the same municipality on the drawing only", () => {
    const positions = pinPositions([
      { id: "a", lat: 51.054, lng: 3.717 },
      { id: "b", lat: 51.054, lng: 3.717 },
    ]);
    expect(positions.get("a")).not.toEqual(positions.get("b"));
  });

  it("keeps the point cloud and the vans on one Google map, with ten example dossiers", () => {
    const model = buildServiceMap([], 7);
    expect(model.examples).toHaveLength(EXAMPLE_DOSSIER_COUNT);
    expect(model.vans).toHaveLength(EXAMPLE_VAN_COUNT);
    for (const row of model.examples) {
      expect(row.example).toBe(true);
      expect(row.customer).toBe("Voorbeeld");
      expect(row.number.startsWith("VOORBEELD-")).toBe(true);
      expect(row.address).toBe(`${row.municipality}, Vlaanderen`);
      expect(row.address).not.toMatch(/\d/);
    }
    const towns = new Set(model.examples.map((row) => row.municipality));
    for (const van of model.vans) expect(towns.has(van.municipality)).toBe(false);

    const scene = googleMapView([
      ...model.examples.map((row) => ({ id: row.id, lat: row.lat ?? 0, lng: row.lng ?? 0 })),
      ...model.vans.map((van) => ({ id: van.id, lat: van.lat, lng: van.lng })),
    ]);
    expect(scene.tiles.length).toBeGreaterThan(0);
    expect(scene.tiles[0]?.url).toContain("google.com/vt");
    expect(scene.tiles[0]?.url).toContain("lyrs=m");
    const byId = new Map(scene.markers.map((marker) => [marker.id, marker]));
    for (const marker of scene.markers) {
      expect(marker.left).toBeGreaterThan(8);
      expect(marker.left).toBeLessThan(scene.width - 8);
      expect(marker.top).toBeGreaterThan(8);
      expect(marker.top).toBeLessThan(scene.height - 8);
    }
    for (const row of model.examples) {
      const pin = byId.get(row.id);
      for (const van of model.vans) {
        const other = byId.get(van.id);
        const gap = Math.hypot((pin?.left ?? 0) - (other?.left ?? 0), (pin?.top ?? 0) - (other?.top ?? 0));
        expect(gap).toBeGreaterThan(18);
      }
    }

    const empty = html(<ServiceKaart model={model} />);
    expect(empty).toContain("De koppeling met track and trace moet nog gemaakt worden.");
    expect(empty).toContain("voorbeeldwagens in willekeurige Vlaamse gemeenten");
    expect(empty).toContain("geen live posities");
    expect(empty).toContain(NO_OPEN_DOSSIERS);
    expect(empty).toContain(EXAMPLE_DOSSIER_NOTE);
    expect(empty).toContain("VOORBEELD-1");
    expect(empty).toContain("VOORBEELD-10");
    expect(empty).toContain("Voorbeeldwagen 1");
    expect(empty.match(/data-testid="service-map-example-pin"/g)).toHaveLength(EXAMPLE_DOSSIER_COUNT);
    expect(empty.match(/data-testid="service-map-van-pin"/g)).toHaveLength(EXAMPLE_VAN_COUNT);
    expect(empty).toContain('data-testid="google-map"');
    expect(empty).toContain("google.com/vt");
    expect(empty).toContain("lyrs=m");
    expect(empty).toContain('data-testid="service-map-van-link"');
    expect(empty).toContain('data-testid="service-map-example-link"');
    expect(empty).toContain('target="_blank"');
    expect(empty).toContain('rel="noopener noreferrer"');
    expect(empty).toContain("https://www.google.com/maps/search/?api=1&amp;query=");
    expect(empty).toContain('data-layout="red"');
    expect(empty).toContain("opent in Google Maps, in een nieuw tabblad");
    expect(empty).toContain("Toon puntenwolk en wagens");
    expect(empty).not.toContain("Kerkstraat");
    expect(empty).not.toContain("Echte Klant");
    expect(empty).not.toContain('data-testid="service-map-dossier-link"');

    const page = html(<ServiceKaart model={buildServiceMap([dossier()], 7)} />);
    expect(page).toContain("Echte Klant");
    expect(page).toContain("Markt%201%2C%209000%20Gent%2C%20Belgi%C3%AB");
    expect(page).toContain('data-testid="service-map-dossier-link"');
    expect(page).toContain('target="_blank"');
    expect(page).toContain("De koppeling met track and trace moet nog gemaakt worden.");

    const blank = html(<ServiceKaart model={buildServiceMap([dossier({
      street: null,
      postalCode: null,
      city: null,
      country: null,
      customer: "Zonder Adres",
    })], 7)} />);
    expect(blank).toContain("Zonder Adres");
    expect(blank).toContain("Geen adres op het dossier.");
    expect(blank).not.toContain('data-testid="service-map-dossier-link"');
    expect(blank).toContain('data-testid="service-map-van-link"');
  });
});
