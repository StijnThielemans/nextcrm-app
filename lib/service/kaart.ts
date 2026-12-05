import { googleMapsSearchUrl } from "@/lib/sales/maps-link";
import { worldPixel } from "./google-map";
import { STATUS_COLOR, type ServicePlanStatus, type ServiceStatus } from "./labels";
import { isOpenStatus } from "./rules";

/** Approximate center of a Flemish municipality. A public place, not a customer address. */
export type FlemishMunicipality = {
  name: string;
  lat: number;
  lng: number;
};

export const FLEMISH_MUNICIPALITIES: FlemishMunicipality[] = [
  { name: "Antwerpen", lat: 51.221, lng: 4.4 },
  { name: "Mechelen", lat: 51.025, lng: 4.478 },
  { name: "Turnhout", lat: 51.323, lng: 4.945 },
  { name: "Lier", lat: 51.131, lng: 4.57 },
  { name: "Geel", lat: 51.161, lng: 4.99 },
  { name: "Mol", lat: 51.191, lng: 5.116 },
  { name: "Heist-op-den-Berg", lat: 51.075, lng: 4.728 },
  { name: "Herentals", lat: 51.177, lng: 4.836 },
  { name: "Hoogstraten", lat: 51.4, lng: 4.76 },
  { name: "Brasschaat", lat: 51.291, lng: 4.494 },
  { name: "Willebroek", lat: 51.06, lng: 4.36 },
  { name: "Westerlo", lat: 51.09, lng: 4.916 },
  { name: "Arendonk", lat: 51.323, lng: 5.083 },
  { name: "Essen", lat: 51.464, lng: 4.47 },
  { name: "Boom", lat: 51.086, lng: 4.371 },
  { name: "Duffel", lat: 51.096, lng: 4.508 },
  { name: "Schilde", lat: 51.241, lng: 4.583 },
  { name: "Malle", lat: 51.297, lng: 4.69 },
  { name: "Mortsel", lat: 51.17, lng: 4.451 },
  { name: "Kalmthout", lat: 51.384, lng: 4.475 },
  { name: "Zwijndrecht", lat: 51.219, lng: 4.328 },
  { name: "Leuven", lat: 50.879, lng: 4.701 },
  { name: "Vilvoorde", lat: 50.928, lng: 4.429 },
  { name: "Halle", lat: 50.734, lng: 4.235 },
  { name: "Tienen", lat: 50.807, lng: 4.937 },
  { name: "Aarschot", lat: 50.984, lng: 4.836 },
  { name: "Diest", lat: 50.989, lng: 5.05 },
  { name: "Zaventem", lat: 50.883, lng: 4.473 },
  { name: "Overijse", lat: 50.774, lng: 4.535 },
  { name: "Tervuren", lat: 50.823, lng: 4.515 },
  { name: "Asse", lat: 50.91, lng: 4.198 },
  { name: "Dilbeek", lat: 50.848, lng: 4.263 },
  { name: "Landen", lat: 50.752, lng: 5.081 },
  { name: "Scherpenheuvel-Zichem", lat: 50.979, lng: 4.978 },
  { name: "Merchtem", lat: 50.958, lng: 4.233 },
  { name: "Haacht", lat: 50.978, lng: 4.638 },
  { name: "Gent", lat: 51.054, lng: 3.717 },
  { name: "Aalst", lat: 50.938, lng: 4.04 },
  { name: "Sint-Niklaas", lat: 51.165, lng: 4.139 },
  { name: "Dendermonde", lat: 51.028, lng: 4.101 },
  { name: "Lokeren", lat: 51.104, lng: 3.993 },
  { name: "Oudenaarde", lat: 50.845, lng: 3.608 },
  { name: "Geraardsbergen", lat: 50.773, lng: 3.882 },
  { name: "Ninove", lat: 50.835, lng: 4.026 },
  { name: "Zottegem", lat: 50.869, lng: 3.81 },
  { name: "Wetteren", lat: 51.006, lng: 3.883 },
  { name: "Deinze", lat: 50.983, lng: 3.527 },
  { name: "Eeklo", lat: 51.187, lng: 3.566 },
  { name: "Ronse", lat: 50.745, lng: 3.6 },
  { name: "Temse", lat: 51.127, lng: 4.213 },
  { name: "Beveren", lat: 51.212, lng: 4.256 },
  { name: "Zele", lat: 51.066, lng: 4.04 },
  { name: "Denderleeuw", lat: 50.885, lng: 4.076 },
  { name: "Hamme", lat: 51.098, lng: 4.136 },
  { name: "Waregem", lat: 50.887, lng: 3.428 },
  { name: "Brugge", lat: 51.209, lng: 3.224 },
  { name: "Oostende", lat: 51.226, lng: 2.92 },
  { name: "Kortrijk", lat: 50.828, lng: 3.265 },
  { name: "Roeselare", lat: 50.945, lng: 3.123 },
  { name: "Knokke-Heist", lat: 51.35, lng: 3.3 },
  { name: "Ieper", lat: 50.851, lng: 2.885 },
  { name: "Veurne", lat: 51.073, lng: 2.662 },
  { name: "Diksmuide", lat: 51.033, lng: 2.865 },
  { name: "Tielt", lat: 51.0, lng: 3.327 },
  { name: "Torhout", lat: 51.065, lng: 3.102 },
  { name: "Izegem", lat: 50.92, lng: 3.213 },
  { name: "Poperinge", lat: 50.855, lng: 2.726 },
  { name: "Menen", lat: 50.797, lng: 3.122 },
  { name: "Nieuwpoort", lat: 51.13, lng: 2.752 },
  { name: "De Panne", lat: 51.101, lng: 2.589 },
  { name: "Blankenberge", lat: 51.313, lng: 3.132 },
  { name: "Harelbeke", lat: 50.856, lng: 3.31 },
  { name: "Hasselt", lat: 50.931, lng: 5.337 },
  { name: "Genk", lat: 50.965, lng: 5.5 },
  { name: "Sint-Truiden", lat: 50.815, lng: 5.186 },
  { name: "Tongeren", lat: 50.78, lng: 5.464 },
  { name: "Beringen", lat: 51.049, lng: 5.226 },
  { name: "Lommel", lat: 51.23, lng: 5.313 },
  { name: "Maaseik", lat: 51.095, lng: 5.794 },
  { name: "Maasmechelen", lat: 50.965, lng: 5.702 },
  { name: "Bree", lat: 51.141, lng: 5.597 },
  { name: "Peer", lat: 51.13, lng: 5.452 },
  { name: "Lanaken", lat: 50.893, lng: 5.649 },
  { name: "Voeren", lat: 50.748, lng: 5.86 },
  { name: "Leopoldsburg", lat: 51.116, lng: 5.25 },
  { name: "Pelt", lat: 51.214, lng: 5.422 },
  { name: "Bilzen", lat: 50.873, lng: 5.518 },
  { name: "Hoeselt", lat: 50.847, lng: 5.491 },
  { name: "Borgloon", lat: 50.806, lng: 5.343 },
  { name: "Zonhoven", lat: 50.991, lng: 5.368 },
  { name: "Hechtel-Eksel", lat: 51.128, lng: 5.367 },
  { name: "Dilsen-Stokkem", lat: 51.034, lng: 5.725 },
  { name: "Riemst", lat: 50.81, lng: 5.601 },
  { name: "Gingelom", lat: 50.749, lng: 5.133 },
];

const PLACE_ALIASES: Record<string, string> = {
  ghent: "gent",
  gand: "gent",
  antwerp: "antwerpen",
  anvers: "antwerpen",
  bruges: "brugge",
  malines: "mechelen",
  louvain: "leuven",
  ostend: "oostende",
  ostende: "oostende",
  courtrai: "kortrijk",
  termonde: "dendermonde",
  alost: "aalst",
  "saint nicolas": "sint niklaas",
  "st niklaas": "sint niklaas",
  knokke: "knokke heist",
  "tongeren borgloon": "tongeren",
  "bilzen hoeselt": "bilzen",
  itterbeek: "dilbeek",
  "groot bijgaarden": "dilbeek",
  schepdaal: "dilbeek",
  "sint ulriks kapelle": "dilbeek",
  "sint martens bodegem": "dilbeek",
};

/** Main postcode of a Flemish municipality. A Flemish postcode without a known town still snaps to the nearest one. */
const POSTAL_PLACE: Record<string, string> = {
  "1500": "Halle",
  "1700": "Dilbeek",
  "1701": "Dilbeek",
  "1702": "Dilbeek",
  "1703": "Dilbeek",
  "1730": "Asse",
  "1800": "Vilvoorde",
  "1930": "Zaventem",
  "2000": "Antwerpen",
  "2200": "Herentals",
  "2300": "Turnhout",
  "2500": "Lier",
  "2800": "Mechelen",
  "3000": "Leuven",
  "3080": "Tervuren",
  "3090": "Overijse",
  "3200": "Aarschot",
  "3290": "Diest",
  "3300": "Tienen",
  "3500": "Hasselt",
  "8000": "Brugge",
  "8300": "Knokke-Heist",
  "8400": "Oostende",
  "8500": "Kortrijk",
  "8600": "Diksmuide",
  "8800": "Roeselare",
  "8900": "Ieper",
  "9000": "Gent",
  "9100": "Sint-Niklaas",
  "9200": "Dendermonde",
  "9300": "Aalst",
  "9400": "Ninove",
  "9700": "Oudenaarde",
  "9800": "Deinze",
};

export const FLANDERS_BOUNDS = { minLng: 2.2, maxLng: 6.2, minLat: 50.5, maxLat: 51.7 };
export const MAP_W = 640;
export const MAP_H = 320;
export const EXAMPLE_VAN_COUNT = 5;

export const TRACK_AND_TRACE_NOTICE =
  "De koppeling met track and trace moet nog gemaakt worden. De wagens op de kaart zijn voorbeeldwagens in willekeurige Vlaamse gemeenten, geen live posities van collega's.";

export const NO_OPEN_DOSSIERS = "Geen openstaande dossiers.";

export const MUNICIPALITY_PIN_NOTE =
  "Een punt staat op de gemeente uit het dossier of de interventie, niet op een huisadres.";

/** Coast, Dutch border, east, then back along the south. A schematic, not a cadastral line. */
export const FLANDERS_OUTLINE: [number, number][] = [
  [2.54, 51.09],
  [2.72, 51.13],
  [2.92, 51.22],
  [3.15, 51.33],
  [3.3, 51.36],
  [3.55, 51.33],
  [3.9, 51.35],
  [4.2, 51.4],
  [4.5, 51.49],
  [4.85, 51.49],
  [5.15, 51.36],
  [5.45, 51.2],
  [5.7, 51.05],
  [5.9, 50.78],
  [5.55, 50.74],
  [5.15, 50.73],
  [4.75, 50.7],
  [4.35, 50.72],
  [4.0, 50.74],
  [3.6, 50.7],
  [3.25, 50.68],
  [2.9, 50.75],
  [2.55, 50.78],
  [2.52, 50.98],
];

export type AddressParts = {
  street: string | null;
  postalCode: string | null;
  city: string | null;
  country: string | null;
};

export type MapVisitInput = AddressParts & {
  id: string;
  title: string;
  status: ServicePlanStatus;
  statusLabel: string;
};

export type MapDossierInput = AddressParts & {
  id: string;
  number: string;
  title: string;
  description?: string | null;
  status: ServiceStatus;
  statusLabel: string;
  customer: string;
  assignee: string | null;
  visits?: MapVisitInput[];
};

export type ExampleVan = {
  id: string;
  label: string;
  municipality: string;
  lat: number;
  lng: number;
  mapsUrl: string;
  example: true;
};

export type DossierMapPoint = {
  id: string;
  dossierId: string;
  kind: "dossier" | "intervention";
  number: string;
  title: string;
  description: string | null;
  status: ServiceStatus;
  statusLabel: string;
  color: string;
  planLabel: string | null;
  customer: string;
  assignee: string | null;
  address: string | null;
  mapsUrl: string | null;
  municipality: string | null;
  lat: number | null;
  lng: number | null;
  nearestExample: string | null;
};

export type ServiceMapModel = {
  notice: string;
  vans: ExampleVan[];
  dossiers: DossierMapPoint[];
  interventions: DossierMapPoint[];
};

export function normalizePlace(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function blank(value: string | null | undefined): string | null {
  const text = value?.trim() ?? "";
  return text || null;
}

function hasAny(parts: AddressParts): boolean {
  return Boolean(blank(parts.street) || blank(parts.postalCode) || blank(parts.city));
}

function cleanAddress(parts: AddressParts): AddressParts {
  return {
    street: blank(parts.street),
    postalCode: blank(parts.postalCode),
    city: blank(parts.city),
    country: blank(parts.country),
  };
}

/** Keep one real address. A visit address is only used when the dossier itself has none. */
export function pickDossierAddress(dossier: AddressParts, visits: (AddressParts & { finished: boolean })[] = []): AddressParts {
  if (hasAny(dossier)) return cleanAddress(dossier);
  const openVisit = visits.find((visit) => !visit.finished && hasAny(visit));
  if (openVisit) return cleanAddress(openVisit);
  const anyVisit = visits.find((visit) => hasAny(visit));
  return anyVisit ? cleanAddress(anyVisit) : cleanAddress(dossier);
}

export function formatAddress(parts: AddressParts): string | null {
  const street = blank(parts.street) ?? "";
  const locality = [blank(parts.postalCode), blank(parts.city)].filter(Boolean).join(" ");
  const country = blank(parts.country) ?? "";
  const line = [street, locality, country].filter(Boolean).join(", ");
  return line || null;
}

function outsideBelgium(country: string | null): boolean {
  const name = normalizePlace(country ?? "");
  if (!name) return false;
  return !["be", "bel", "belgie", "belgium", "belgique", "belgien"].includes(name);
}

function placeByName(name: string): FlemishMunicipality | null {
  let best: FlemishMunicipality | null = null;
  let bestLength = -1;
  for (const place of FLEMISH_MUNICIPALITIES) {
    const key = normalizePlace(place.name);
    const hit = name === key || name.startsWith(`${key} `) || name.endsWith(` ${key}`) || name.includes(` ${key} `);
    if (hit && key.length > bestLength) {
      best = place;
      bestLength = key.length;
    }
  }
  return best;
}

export function matchMunicipality(city: string | null | undefined): FlemishMunicipality | null {
  const raw = normalizePlace((city ?? "").replace(/^\d{4}\s*/, ""));
  if (!raw) return null;
  return placeByName(PLACE_ALIASES[raw] ?? raw);
}

function postalNumber(value: string | null | undefined): number | null {
  const match = value?.match(/\b(\d{4})\b/);
  if (!match) return null;
  const code = Number(match[1]);
  return code >= 1000 && code <= 9999 ? code : null;
}

function flemishPostal(code: number): boolean {
  return (code >= 1500 && code <= 3999) || (code >= 8000 && code <= 9999);
}

function municipalityNamed(name: string): FlemishMunicipality | null {
  return FLEMISH_MUNICIPALITIES.find((place) => place.name === name) ?? null;
}

/** A Flemish postcode places the pin when the town name is missing or not written as the municipality. */
export function matchPostal(value: string | null | undefined): FlemishMunicipality | null {
  const code = postalNumber(value);
  if (code == null || !flemishPostal(code)) return null;
  const exact = POSTAL_PLACE[String(code)];
  if (exact) return municipalityNamed(exact);
  let bestName: string | null = null;
  let bestGap = Number.POSITIVE_INFINITY;
  for (const [postal, name] of Object.entries(POSTAL_PLACE)) {
    const gap = Math.abs(Number(postal) - code);
    if (gap < bestGap) {
      bestGap = gap;
      bestName = name;
    }
  }
  return bestName ? municipalityNamed(bestName) : null;
}

export function resolveFlemishPlace(parts: AddressParts): FlemishMunicipality | null {
  if (outsideBelgium(parts.country)) return null;
  return matchMunicipality(parts.city) ?? matchPostal(parts.postalCode) ?? matchPostal(parts.city);
}

export function projectFlanders(lat: number, lng: number): { x: number; y: number } {
  const { minLng, maxLng, minLat, maxLat } = FLANDERS_BOUNDS;
  return {
    x: ((lng - minLng) / (maxLng - minLng)) * MAP_W,
    y: ((maxLat - lat) / (maxLat - minLat)) * MAP_H,
  };
}

export function flandersPath(): string {
  return FLANDERS_OUTLINE.map(([lng, lat], index) => {
    const point = projectFlanders(lat, lng);
    const command = index === 0 ? "M" : "L";
    return `${command}${point.x.toFixed(1)} ${point.y.toFixed(1)}`;
  }).join(" ") + " Z";
}

/** Separate pins that share a municipality so the cloud stays readable. The shift is only on the drawing. */
export function pinPositions(points: { id: string; lat: number; lng: number }[]): Map<string, { x: number; y: number }> {
  const groups = new Map<string, string[]>();
  for (const point of points) {
    const key = `${point.lat.toFixed(4)},${point.lng.toFixed(4)}`;
    const group = groups.get(key) ?? [];
    group.push(point.id);
    groups.set(key, group);
  }
  const positions = new Map<string, { x: number; y: number }>();
  for (const point of points) {
    const base = projectFlanders(point.lat, point.lng);
    const group = groups.get(`${point.lat.toFixed(4)},${point.lng.toFixed(4)}`) ?? [point.id];
    const index = group.indexOf(point.id);
    const shifted = group.length < 2
      ? base
      : {
        x: base.x + Math.cos((index / group.length) * Math.PI * 2) * 28,
        y: base.y + Math.sin((index / group.length) * Math.PI * 2) * 28,
      };
    const pad = 24;
    positions.set(point.id, {
      x: Math.min(MAP_W - pad, Math.max(pad, shifted.x)),
      y: Math.min(MAP_H - pad, Math.max(pad, shifted.y)),
    });
  }
  return positions;
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function projectedDistance(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const left = worldPixel(a.lat, a.lng, 8);
  const right = worldPixel(b.lat, b.lng, 8);
  return Math.hypot(left.x - right.x, left.y - right.y);
}

/** Vans stay off the dossier points so both layers remain visible. */
export function exampleVans(
  seed: number,
  count = EXAMPLE_VAN_COUNT,
  avoid: readonly { lat: number; lng: number }[] = [],
): ExampleVan[] {
  const random = mulberry32(seed);
  const shuffled = [...FLEMISH_MUNICIPALITIES];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    const current = shuffled[index];
    shuffled[index] = shuffled[swap];
    shuffled[swap] = current;
  }
  const chosen: FlemishMunicipality[] = [];
  let gap = 110;
  while (chosen.length < count && gap >= 36) {
    for (const place of shuffled) {
      if (chosen.length >= count) break;
      if (chosen.some((van) => van.name === place.name)) continue;
      const clearOfDossiers = avoid.every((point) => projectedDistance(place, point) >= gap);
      const clearOfVans = chosen.every((van) => projectedDistance(place, van) >= gap);
      if (clearOfDossiers && clearOfVans) chosen.push(place);
    }
    gap -= 12;
  }
  for (const place of shuffled) {
    if (chosen.length >= count) break;
    if (!chosen.some((van) => van.name === place.name)) chosen.push(place);
  }
  return chosen.slice(0, Math.min(count, chosen.length)).map((place, index) => ({
    id: `voorbeeldwagen-${index + 1}`,
    label: `Voorbeeldwagen ${index + 1}`,
    municipality: place.name,
    lat: place.lat,
    lng: place.lng,
    mapsUrl: googleMapsSearchUrl(`${place.name}, Vlaanderen`) ?? "",
    example: true as const,
  }));
}

function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const radius = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * radius * Math.asin(Math.min(1, Math.sqrt(h)));
}

function nearestExample(lat: number, lng: number, vans: ExampleVan[]): string | null {
  if (vans.length === 0) return null;
  let best = vans[0];
  let bestKm = haversineKm({ lat, lng }, best);
  for (const van of vans.slice(1)) {
    const km = haversineKm({ lat, lng }, van);
    if (km < bestKm) {
      best = van;
      bestKm = km;
    }
  }
  const rounded = Math.round(bestKm);
  const where = rounded <= 2
    ? `${best.label} in ${best.municipality}, dezelfde gemeente op deze kaart`
    : `${best.label} in ${best.municipality}, ongeveer ${rounded} km`;
  return `Dichtstbijzijnde voorbeeldwagen: ${where}. Geen live positie.`;
}

function locate(parts: AddressParts): Pick<DossierMapPoint, "address" | "mapsUrl" | "municipality" | "lat" | "lng"> {
  const address = formatAddress(parts);
  const place = resolveFlemishPlace(parts);
  return {
    address,
    mapsUrl: googleMapsSearchUrl(address),
    municipality: place?.name ?? null,
    lat: place?.lat ?? null,
    lng: place?.lng ?? null,
  };
}

/** A visit without its own address stays on the dossier address, so a new intervention still has a point. */
function visitParts(dossier: AddressParts, visit: AddressParts): AddressParts {
  if (hasAny(visit)) return cleanAddress(visit);
  return cleanAddress(dossier);
}

export function buildServiceMap(rows: MapDossierInput[], seed: number): ServiceMapModel {
  const open = rows.filter((row) => isOpenStatus(row.status));
  const dossiers = open.map((row): DossierMapPoint => ({
    id: row.id,
    dossierId: row.id,
    kind: "dossier",
    number: row.number,
    title: row.title,
    description: row.description?.trim() || null,
    status: row.status,
    statusLabel: row.statusLabel,
    color: STATUS_COLOR[row.status],
    planLabel: null,
    customer: row.customer,
    assignee: row.assignee,
    nearestExample: null,
    ...locate(row),
  }));
  const interventions = open.flatMap((row) => (row.visits ?? [])
    .filter((visit) => visit.status !== "AFGEROND")
    .map((visit): DossierMapPoint => ({
      id: visit.id,
      dossierId: row.id,
      kind: "intervention",
      number: row.number,
      title: visit.title,
      description: row.description?.trim() || null,
      status: row.status,
      statusLabel: row.statusLabel,
      color: STATUS_COLOR[row.status],
      planLabel: visit.statusLabel,
      customer: row.customer,
      assignee: row.assignee,
      nearestExample: null,
      ...locate(visitParts(row, visit)),
    })));
  const occupied = [...dossiers, ...interventions].flatMap((point) => (
    point.lat != null && point.lng != null ? [{ lat: point.lat, lng: point.lng }] : []
  ));
  const vans = exampleVans(seed, EXAMPLE_VAN_COUNT, occupied);
  const withNearest = (point: DossierMapPoint): DossierMapPoint => (
    point.lat != null && point.lng != null
      ? { ...point, nearestExample: nearestExample(point.lat, point.lng, vans) }
      : point
  );
  return {
    notice: TRACK_AND_TRACE_NOTICE,
    vans,
    dossiers: dossiers.map(withNearest),
    interventions: interventions.map(withNearest),
  };
}
