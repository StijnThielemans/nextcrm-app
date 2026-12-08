import { calculationWindowNumbers } from "./werffoto-numbering";

export const POST_INSTALL_NOTE_MAX = 2000;

export type PostInstallRow = {
  number: string;
  ok: boolean;
  notes: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** Rows stored on placement_bundle.post_install_checklist. Empty when the project has none. */
export function postInstallRows(payload: unknown): PostInstallRow[] {
  if (!isRecord(payload)) return [];
  const bundle = isRecord(payload.placement_bundle) ? payload.placement_bundle : null;
  const stored = bundle && Array.isArray(bundle.post_install_checklist) ? bundle.post_install_checklist : [];
  const rows: PostInstallRow[] = [];
  const seen = new Set<string>();
  for (const item of stored) {
    if (!isRecord(item)) continue;
    const number = text(item.number);
    if (!number || seen.has(number)) continue;
    seen.add(number);
    rows.push({
      number,
      ok: item.ok === true,
      notes: text(item.notes).slice(0, POST_INSTALL_NOTE_MAX),
    });
  }
  return rows;
}

/**
 * One row per window already on the project, then any saved row whose window is still listed.
 * OK and the remark come from the saved checklist. Nothing is invented.
 */
export function checklistForWindows(
  numbers: readonly string[],
  saved: readonly PostInstallRow[],
): PostInstallRow[] {
  const byNumber = new Map(saved.map((row) => [row.number, row]));
  const rows: PostInstallRow[] = [];
  const seen = new Set<string>();
  for (const raw of numbers) {
    const number = raw.trim();
    if (!number || seen.has(number)) continue;
    seen.add(number);
    const found = byNumber.get(number);
    rows.push({ number, ok: found?.ok === true, notes: found?.notes ?? "" });
  }
  for (const row of saved) {
    if (seen.has(row.number)) continue;
    seen.add(row.number);
    rows.push(row);
  }
  return rows;
}

/**
 * Write the checklist into the .tc-raam.
 * A number must already be a window, a saved checklist row, or a position on the won quote.
 */
export function withPostInstallChecklist(
  payload: Record<string, unknown>,
  rows: readonly PostInstallRow[],
  quoteNumbers: readonly string[] = [],
): Record<string, unknown> | null {
  const known = new Set([
    ...calculationWindowNumbers(payload),
    ...postInstallRows(payload).map((row) => row.number),
    ...quoteNumbers.map((number) => number.trim()).filter(Boolean),
  ]);
  const next: PostInstallRow[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    const number = row.number.trim();
    if (!number || number.length > 40 || seen.has(number) || !known.has(number)) return null;
    seen.add(number);
    next.push({
      number,
      ok: row.ok === true,
      notes: row.notes.replace(/\r\n/g, "\n").trim().slice(0, POST_INSTALL_NOTE_MAX),
    });
  }
  const bundle = isRecord(payload.placement_bundle) ? { ...payload.placement_bundle } : {};
  bundle.post_install_checklist = next;
  return { ...payload, placement_bundle: bundle };
}
