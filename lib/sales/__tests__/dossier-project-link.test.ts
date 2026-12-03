import { linkedDossierHref, linkedProjectHref } from "../dossier-project-link";

describe("links between an offertedossier and its project", () => {
  it("opens the project under Projectleiding when a project number is present", () => {
    expect(linkedProjectHref("dossier-14", "1000000326")).toBe("/projectleiding/projecten/dossier-14");
    expect(linkedProjectHref("dossier-14", " 1000000326 ")).toBe("/projectleiding/projecten/dossier-14");
  });

  it("does not link a dossier without a project number", () => {
    expect(linkedProjectHref("dossier-14", null)).toBeNull();
    expect(linkedProjectHref("dossier-14", "")).toBeNull();
    expect(linkedProjectHref("dossier-14", "   ")).toBeNull();
  });

  it("opens the offertedossier from the project when the dossier number is present", () => {
    expect(linkedDossierHref("dossier-14", "OFF-2026-0011")).toBe("/crm/dossiers/dossier-14");
  });

  it("does not link a project without a dossier number", () => {
    expect(linkedDossierHref("dossier-14", null)).toBeNull();
    expect(linkedDossierHref("dossier-14", " ")).toBeNull();
  });
});
