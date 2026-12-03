/** Project page for an offertedossier that already has a project number. */
export function linkedProjectHref(dossierId: string, projectNumber: string | null | undefined) {
  if (!projectNumber?.trim()) return null;
  return `/projectleiding/projecten/${dossierId}`;
}

/** Offertedossier page for a project that still shows its dossier number. */
export function linkedDossierHref(projectId: string, dossierNumber: string | null | undefined) {
  if (!dossierNumber?.trim()) return null;
  return `/crm/dossiers/${projectId}`;
}
