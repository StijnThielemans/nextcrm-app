import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

(global as unknown as { React: typeof React }).React = React;

import { ServiceKaart } from "@/components/service/ServiceKaart";
import { googleMapsSearchUrl } from "@/lib/sales/maps-link";
import { cameraToward, googleMapView, GOOGLE_VIEW_H, GOOGLE_VIEW_W, GOOGLE_ZOOM_MAX, GOOGLE_ZOOM_MIN, GOOGLE_ZOOM_STEP, nextWheelZoom, panCamera, wheelPixels } from "@/lib/service/google-map";
import {
  buildServiceMap,
  EXAMPLE_VAN_COUNT,
  exampleVans,
  FLEMISH_MUNICIPALITIES,
  flandersPath,
  formatAddress,
  MAP_H,
  MAP_W,
  matchMunicipality,
  matchPostal,
  NO_OPEN_DOSSIERS,
  pickDossierAddress,
  pinPositions,
  projectFlanders,
  type MapDossierInput,
  type MapVisitInput,
} from "@/lib/service/kaart";
import { SERVICE_STATUSES, STATUS_COLOR, STATUS_LABEL } from "@/lib/service/labels";
import en from "@/locales/en.json";
import fr from "@/locales/fr.json";
import nl from "@/locales/nl.json";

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

  it("zooms with the mouse wheel in small steps and keeps the place under the cursor", () => {
    expect(wheelPixels(3, 1)).toBe(48);
    expect(wheelPixels(1, 2)).toBe(GOOGLE_VIEW_H);
    expect(GOOGLE_ZOOM_STEP).toBeLessThan(1);
    expect(nextWheelZoom(8, 100)).toBeCloseTo(8 - GOOGLE_ZOOM_STEP, 6);
    expect(nextWheelZoom(8, 40)).toBeCloseTo(8 - GOOGLE_ZOOM_STEP * 0.4, 6);
    expect(nextWheelZoom(8, 40)).toBeGreaterThan(7.5);
    expect(nextWheelZoom(8, -160)).toBeCloseTo(8 + GOOGLE_ZOOM_STEP * 1.6, 6);
    expect(nextWheelZoom(GOOGLE_ZOOM_MAX, -200)).toBe(GOOGLE_ZOOM_MAX);
    expect(nextWheelZoom(GOOGLE_ZOOM_MIN, 200)).toBe(GOOGLE_ZOOM_MIN);

    const camera = { zoom: 8, lat: 51.05, lng: 4.4 };
    const spot = googleMapView([{ id: "p", lat: 50.9, lng: 4.1 }], camera);
    const pinned = spot.markers[0];
    expect(pinned).toBeDefined();
    const zoomed = cameraToward(camera, GOOGLE_VIEW_W, GOOGLE_VIEW_H, pinned?.left ?? 0, pinned?.top ?? 0, 8 + GOOGLE_ZOOM_STEP);
    expect(zoomed.zoom).toBeCloseTo(8 + GOOGLE_ZOOM_STEP, 6);
    const after = googleMapView([{ id: "p", lat: 50.9, lng: 4.1 }], zoomed);
    expect(after.markers[0]?.left).toBeCloseTo(pinned?.left ?? 0, 3);
    expect(after.markers[0]?.top).toBeCloseTo(pinned?.top ?? 0, 3);
    expect(cameraToward(camera, GOOGLE_VIEW_W, GOOGLE_VIEW_H, 200, 120, 8)).toEqual(camera);

    const fine = googleMapView([{ id: "p", lat: 51, lng: 4 }], { zoom: 8.25, lat: 51, lng: 4 });
    expect(fine.tiles.length).toBeGreaterThan(0);
    for (const tile of fine.tiles) {
      expect(tile.url).toMatch(/lyrs=m/);
      expect(tile.url).toMatch(/&z=8$/);
      expect(tile.size).toBeGreaterThan(GOOGLE_VIEW_W * 0);
      expect(tile.size).toBeCloseTo(256 * 2 ** 0.25, 4);
    }

    const dragged = panCamera(camera, 24, -10);
    expect(dragged.zoom).toBe(camera.zoom);
    const moved = googleMapView([{ id: "p", lat: 50.9, lng: 4.1 }], dragged);
    expect(moved.markers[0]?.left).toBeCloseTo((pinned?.left ?? 0) + 24, 3);
    expect(moved.markers[0]?.top).toBeCloseTo((pinned?.top ?? 0) - 10, 3);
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

    const closed = buildServiceMap([
      dossier({ id: "closed", status: "GESLOTEN", statusLabel: "Gesloten", customer: "Gesloten Klant", city: "Aalst", postalCode: "9300" }),
      dossier({ id: "done", number: "DNV-8", status: "AFGEROND", statusLabel: "Afgerond", customer: "Klaar Klant", city: "Kortrijk", postalCode: "8500" }),
    ], 4);
    expect(closed.dossiers).toEqual([]);
    expect(closed.interventions).toEqual([]);

    const gent = dossier({ id: "dnv1", number: "DNV-2026-0001", street: "Kerkstraat 12", postalCode: "9000", city: "Gent" });
    const dilbeek = dossier({ id: "dnv2", number: "DNV-2026-0002", street: "Beukenbossen 20", postalCode: "1701", city: "Dilbeek" });
    const both = buildServiceMap([gent, dilbeek], 4);
    expect(both.dossiers).toHaveLength(2);
    expect(both.dossiers.find((row) => row.number === "DNV-2026-0001")?.municipality).toBe("Gent");
    expect(both.dossiers.find((row) => row.number === "DNV-2026-0002")?.municipality).toBe("Dilbeek");
    expect(both.dossiers.find((row) => row.number === "DNV-2026-0002")?.lat).not.toBeNull();
    expect(matchMunicipality("Itterbeek")?.name).toBe("Dilbeek");
    expect(matchPostal("1701")?.name).toBe("Dilbeek");
    const bothPage = html(<ServiceKaart model={both} />);
    expect(bothPage.match(/data-testid="service-map-pin"/g)).toHaveLength(2);
    expect(bothPage).toContain("Beukenbossen 20");
    expect(bothPage).not.toContain("Alleen een Vlaamse gemeente krijgt een stip");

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

  it("shows real dossiers and a new intervention on the Google map, each status in its own colour", () => {
    const colours = SERVICE_STATUSES.map((status) => STATUS_COLOR[status]);
    expect(new Set(colours).size).toBe(SERVICE_STATUSES.length);
    expect(colours).not.toContain("#1a73e8");

    const freshVisit: MapVisitInput = {
      id: "v-new",
      title: "Glas afregelen",
      status: "WACHTLIJST",
      statusLabel: "Wachtlijst",
      street: "Markt 12",
      postalCode: "8000",
      city: "Brugge",
      country: "België",
    };
    const fresh = dossier({
      id: "new-1",
      number: "DNV-1",
      status: "TE_BEOORDELEN",
      statusLabel: "Te beoordelen",
      customer: "Nieuwe Klant",
      description: "Het raam klemt aan de scharnierzijde.",
      visits: [freshVisit, {
        id: "v-done",
        title: "Klaar",
        status: "AFGEROND",
        statusLabel: "Afgerond",
        street: "Kerkstraat 1",
        postalCode: "9000",
        city: "Gent",
        country: "België",
      }],
    });
    const running = dossier({
      id: "run-1",
      number: "DNV-2",
      status: "IN_UITVOERING",
      statusLabel: "In uitvoering",
      city: "Hasselt",
      postalCode: "3500",
      street: "Grote Markt 2",
      customer: "Andere Klant",
    });
    const model = buildServiceMap([fresh, running], 7);
    expect(model.dossiers.map((row) => row.number).sort()).toEqual(["DNV-1", "DNV-2"]);
    expect(model.interventions).toHaveLength(1);
    expect(model.interventions[0]?.id).toBe("v-new");
    expect(model.interventions[0]?.municipality).toBe("Brugge");
    expect(model.interventions[0]?.color).toBe(STATUS_COLOR.TE_BEOORDELEN);
    expect(model.dossiers.find((row) => row.id === "new-1")?.description).toBe("Het raam klemt aan de scharnierzijde.");
    expect(model.interventions[0]?.description).toBe("Het raam klemt aan de scharnierzijde.");
    expect(buildServiceMap([dossier({ description: "   " })], 1).dossiers[0]?.description).toBeNull();
    expect(model.dossiers.find((row) => row.id === "new-1")?.color).toBe(STATUS_COLOR.TE_BEOORDELEN);
    expect(model.dossiers.find((row) => row.id === "run-1")?.color).toBe(STATUS_COLOR.IN_UITVOERING);
    expect(model.dossiers.find((row) => row.id === "new-1")?.color).not.toBe(model.dossiers.find((row) => row.id === "run-1")?.color);
    const inherited = buildServiceMap([dossier({
      visits: [{
        id: "v-bare",
        title: "Net aangemaakt",
        status: "WACHTLIJST",
        statusLabel: "Wachtlijst",
        street: null,
        postalCode: null,
        city: null,
        country: null,
      }],
    })], 3);
    expect(inherited.dossiers).toHaveLength(1);
    expect(inherited.interventions[0]?.municipality).toBe("Gent");
    expect(inherited.interventions[0]?.color).toBe(STATUS_COLOR.WACHT_OP_PLANNING);

    const plotted = [...model.dossiers, ...model.interventions].filter((row) => row.lat != null);
    const scene = googleMapView([
      ...plotted.map((row) => ({ id: row.id, lat: row.lat ?? 0, lng: row.lng ?? 0 })),
      ...model.vans.map((van) => ({ id: van.id, lat: van.lat, lng: van.lng })),
    ]);
    const byId = new Map(scene.markers.map((marker) => [marker.id, marker]));
    for (const marker of scene.markers) {
      expect(marker.left).toBeGreaterThan(8);
      expect(marker.left).toBeLessThan(scene.width - 8);
      expect(marker.top).toBeGreaterThan(8);
      expect(marker.top).toBeLessThan(scene.height - 8);
    }
    for (const row of plotted) {
      const pin = byId.get(row.id);
      for (const van of model.vans) {
        const other = byId.get(van.id);
        const gap = Math.hypot((pin?.left ?? 0) - (other?.left ?? 0), (pin?.top ?? 0) - (other?.top ?? 0));
        expect(gap).toBeGreaterThan(18);
      }
    }

    const page = html(<ServiceKaart model={model} />);
    expect(page).toContain("Nieuwe Klant");
    expect(page).toContain("Glas afregelen");
    expect(page).toContain('data-testid="service-map-pin"');
    expect(page).toContain('data-testid="service-map-intervention-pin"');
    expect(page).toContain(`fill="${STATUS_COLOR.TE_BEOORDELEN}"`);
    expect(page).toContain(`fill="${STATUS_COLOR.IN_UITVOERING}"`);
    expect(page).toContain('data-status="TE_BEOORDELEN"');
    expect(page).toContain('data-status="IN_UITVOERING"');
    expect(page).toContain(`data-color="${STATUS_COLOR.TE_BEOORDELEN}"`);
    expect(page).toContain(STATUS_LABEL.TE_BEOORDELEN);
    expect(page).toContain(STATUS_LABEL.IN_UITVOERING);
    expect(page.match(/data-testid="service-map-summary-link"/g)).toHaveLength(3);
    expect(page).toContain('href="/dienst-na-verkoop/dossiers/new-1"');
    expect(page).toContain("Klant: Nieuwe Klant");
    expect(page).toContain("Omschrijving: Het raam klemt aan de scharnierzijde.");
    expect(page).toContain("Status: Te beoordelen");
    expect(page).toContain("Plaats: Gent");
    expect(page).toContain("Interventie · Wachtlijst");
    expect(page).not.toContain("Kerkstraat");
    expect(page).not.toContain("VOORBEELD-");
    expect(page).not.toContain('data-testid="service-map-example-pin"');

    const empty = html(<ServiceKaart model={buildServiceMap([], 7)} />);
    expect(empty).toContain("De koppeling met track and trace moet nog gemaakt worden.");
    expect(empty).toContain("voorbeeldwagens in willekeurige Vlaamse gemeenten");
    expect(empty).toContain("geen live posities");
    expect(empty).toContain(NO_OPEN_DOSSIERS);
    expect(empty).toContain("Voorbeeldwagen 1");
    expect(empty.match(/data-testid="service-map-van-pin"/g)).toHaveLength(EXAMPLE_VAN_COUNT);
    expect(empty).toContain('data-testid="google-map"');
    expect(empty).toContain('aria-label="Inzoomen"');
    expect(empty).toContain('aria-label="Uitzoomen"');
    expect(empty).toContain("google.com/vt");
    expect(empty).toContain("lyrs=m");
    expect(empty).toContain('data-testid="service-map-van-link"');
    expect(empty).toContain('target="_blank"');
    expect(empty).toContain('rel="noopener noreferrer"');
    expect(empty).toContain('data-layout="red"');
    expect(empty).toContain("opent in Google Maps, in een nieuw tabblad");
    expect(empty).toContain("Toon puntenwolk en wagens");
    expect(empty).not.toContain("VOORBEELD-");
    expect(empty).not.toContain("Echte Klant");
    expect(empty).not.toContain('data-testid="service-map-dossier-link"');
    expect(empty).not.toContain('data-testid="service-map-example-pin"');

    const real = html(<ServiceKaart model={buildServiceMap([dossier()], 7)} />);
    expect(real).toContain("Echte Klant");
    expect(real).toContain("Markt%201%2C%209000%20Gent%2C%20Belgi%C3%AB");
    expect(real).toContain('data-testid="service-map-dossier-link"');
    expect(real).toContain('target="_blank"');
    expect(real).toContain("De koppeling met track and trace moet nog gemaakt worden.");
    expect(real).toContain(`fill="${STATUS_COLOR.WACHT_OP_PLANNING}"`);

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

  it("uses the same service hover keys in Dutch, French and English", () => {
    const keys = ["hoverCustomer", "hoverDescription", "hoverStatus", "hoverPlace", "hoverNoTrace", "zoomIn", "zoomOut", "showAll", "mapLabel"];
    for (const key of keys) {
      expect(typeof nl.Service[key as keyof typeof nl.Service]).toBe("string");
      expect(fr.Service[key as keyof typeof fr.Service]).toEqual(expect.any(String));
      expect(en.Service[key as keyof typeof en.Service]).toEqual(expect.any(String));
      expect(Object.hasOwn(fr.Service, key)).toBe(true);
      expect(Object.hasOwn(en.Service, key)).toBe(true);
    }
    const dutch = Object.keys(nl.Service).sort();
    expect(Object.keys(fr.Service).sort()).toEqual(dutch);
    expect(Object.keys(en.Service).sort()).toEqual(dutch);
  });
});
