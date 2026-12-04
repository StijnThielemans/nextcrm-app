import type { Presence, PunchKind } from "@/lib/uren/types";

export const KIND_LABELS: Record<PunchKind, string> = {
  in: "Ingeklokt",
  out: "Uitgeklokt",
  break_start: "Pauze",
  break_end: "Pauze einde",
};

export const PRESENCE_LABELS: Record<Presence, string> = {
  away: "Afwezig",
  in: "Aanwezig",
  break: "In pauze",
};

export const SOURCE_LABELS = {
  terminal: "Datafox-klok",
  phone: "Gsm",
  desktop: "Computer",
} as const;

/**
 * Aanwezigheid uit echte stempels, op volgorde.
 * Een stap die in die toestand niet mag, verandert de toestand niet.
 */
export function statusFromPunches(kinds: readonly PunchKind[]): Presence {
  let state: Presence = "away";
  for (const kind of kinds) {
    if (kind === "in" && state === "away") state = "in";
    else if (kind === "out" && state === "in") state = "away";
    else if (kind === "break_start" && state === "in") state = "break";
    else if (kind === "break_end" && state === "break") state = "in";
  }
  return state;
}

/** Wat je nu mag stempelen. Zelfde keten als Opentakt Zeit. */
export function allowedKinds(state: Presence): PunchKind[] {
  if (state === "away") return ["in"];
  if (state === "in") return ["out", "break_start"];
  return ["break_end"];
}
