import type { PunchKind } from "@/lib/uren/types";

export type LatLng = {
  latitude: number;
  longitude: number;
};

export type ClockPlace = {
  latitude: number;
  longitude: number;
  address: string | null;
};

type AddressParts = {
  house_number?: string;
  road?: string;
  pedestrian?: string;
  footway?: string;
  residential?: string;
  city?: string;
  town?: string;
  village?: string;
  municipality?: string;
  city_district?: string;
  hamlet?: string;
  postcode?: string;
};

function part(value: string | undefined): string | null {
  const trimmed = value?.replace(/\s+/g, " ").trim();
  return trimmed ? trimmed : null;
}

export function validLatLng(value: { latitude?: unknown; longitude?: unknown } | null | undefined): LatLng | null {
  if (!value) return null;
  const { latitude, longitude } = value;
  if (typeof latitude !== "number" || typeof longitude !== "number") return null;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return null;
  return { latitude, longitude };
}

/** Eerst de locatie die de inklok al heeft, anders de browserlocatie. */
export function pickClockLocation(
  clockIn: { latitude?: unknown; longitude?: unknown } | null | undefined,
  browser: { latitude?: unknown; longitude?: unknown } | null | undefined,
): LatLng | null {
  return validLatLng(clockIn) ?? validLatLng(browser);
}

/** Straat en plaats uit een geocode-antwoord. Land alleen is geen adres. */
export function readableAddress(address: AddressParts | null | undefined): string | null {
  if (!address) return null;
  const street = part(address.road) ?? part(address.pedestrian) ?? part(address.footway) ?? part(address.residential);
  const number = part(address.house_number);
  const postcode = part(address.postcode);
  const place =
    part(address.city) ??
    part(address.town) ??
    part(address.village) ??
    part(address.municipality) ??
    part(address.city_district) ??
    part(address.hamlet);
  const streetLine = [street, number].filter(Boolean).join(" ");
  const placeLine = [postcode, place].filter(Boolean).join(" ");
  const line = [streetLine, placeLine].filter(Boolean).join(", ");
  return line || null;
}

export function shownAddress(kind: PunchKind, address: string | null | undefined): string | null {
  if (kind !== "in") return null;
  return part(address);
}

export async function reverseGeocode(point: LatLng, fetchImpl: typeof fetch = fetch): Promise<string | null> {
  const url = new URL("https://nominatim.openstreetmap.org/reverse");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("lat", String(point.latitude));
  url.searchParams.set("lon", String(point.longitude));
  url.searchParams.set("addressdetails", "1");
  url.searchParams.set("zoom", "18");
  url.searchParams.set("accept-language", "nl");
  try {
    const response = await fetchImpl(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": "TILO-uren/1.0 (kloklocatie)",
      },
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) return null;
    const body = (await response.json()) as { address?: AddressParts };
    return readableAddress(body.address);
  } catch {
    return null;
  }
}

export async function placeForClockIn(
  kind: PunchKind,
  clockIn: { latitude?: unknown; longitude?: unknown } | null | undefined,
  browser: { latitude?: unknown; longitude?: unknown } | null | undefined,
  lookup: (point: LatLng) => Promise<string | null> = reverseGeocode,
): Promise<ClockPlace | null> {
  if (kind !== "in") return null;
  const point = pickClockLocation(clockIn, browser);
  if (!point) return null;
  let address: string | null = null;
  try {
    address = await lookup(point);
  } catch {
    address = null;
  }
  return { latitude: point.latitude, longitude: point.longitude, address: part(address ?? undefined) };
}
