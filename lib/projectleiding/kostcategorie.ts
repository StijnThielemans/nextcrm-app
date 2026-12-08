/** Kostcategorieën die Stijn op 8 december 2026 vastlegde. De spelling blijft exact zo. */
export const KOSTCATEGORIEEN = [
  "profielen",
  "beslag",
  "toebehoren",
  "rubbers",
  "glas",
  "zonder winst",
] as const;

export type Kostcategorie = (typeof KOSTCATEGORIEEN)[number];

const CATEGORIE_SET = new Set<string>(KOSTCATEGORIEEN);

export function isKostcategorie(value: string | null | undefined): value is Kostcategorie {
  return !!value && CATEGORIE_SET.has(value);
}

/**
 * Maps a calculatie-regelnaam onto one of the six categories.
 * A name that is not one of those lines stays unmapped, so no amount is invented.
 */
export function kostcategorieVanNaam(naam: string): Kostcategorie | null {
  const n = naam.trim().toLowerCase().replace(/\s+/g, " ");
  if (n.includes("zonder winst")) return "zonder winst";
  if (n.includes("profiel")) return "profielen";
  if (n.includes("beslag")) return "beslag";
  if (n.includes("toebehoren")) return "toebehoren";
  if (n.includes("rubber")) return "rubbers";
  if (/\bglas\b/.test(n)) return "glas";
  return null;
}
