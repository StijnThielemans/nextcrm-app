import { dossierMatchesSearch } from "@/app/[locale]/(routes)/crm/dossiers/dossier-search";
import type { ProjectListRow } from "@/lib/sales/projects";

function compact(value: string) {
  return value.replace(/[\s.\-/]/g, "");
}

/** Offertedossier search, plus the project leader stored on the project. */
export function projectListMatchesSearch(row: ProjectListRow, query: string): boolean {
  if (dossierMatchesSearch(row, query)) return true;
  const needle = query.trim().toLocaleLowerCase("nl");
  const leader = row.projectLeader?.trim().toLocaleLowerCase("nl") ?? "";
  if (!needle || !leader) return false;
  if (leader.includes(needle)) return true;
  const compactNeedle = compact(needle);
  return compactNeedle.length > 0 && compact(leader).includes(compactNeedle);
}
