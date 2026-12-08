import { checklistForWindows, postInstallRows, withPostInstallChecklist } from "../post-install-checklist";

describe("checklist na plaatsing", () => {
  const payload = {
    format: "thielemans-raamstudio-project",
    window_markers: [{ number: "0.1" }, { number: "0.2" }],
    placement_bundle: {
      post_install_checklist: [
        { number: "0.2", ok: true, notes: "geplaatst" },
        { number: "0.9", ok: false, notes: "oude regel" },
      ],
    },
  };

  it("reads saved rows and lines them up with the windows on the project", () => {
    const saved = postInstallRows(payload);
    expect(saved).toEqual([
      { number: "0.2", ok: true, notes: "geplaatst" },
      { number: "0.9", ok: false, notes: "oude regel" },
    ]);
    expect(checklistForWindows(["0.1", "0.2"], saved)).toEqual([
      { number: "0.1", ok: false, notes: "" },
      { number: "0.2", ok: true, notes: "geplaatst" },
      { number: "0.9", ok: false, notes: "oude regel" },
    ]);
  });

  it("stores OK and the remark without dropping the rest of the project", () => {
    const next = withPostInstallChecklist(payload, [
      { number: "0.1", ok: true, notes: "klaar" },
      { number: "0.2", ok: false, notes: "" },
    ]);
    expect(next?.window_markers).toEqual(payload.window_markers);
    expect(next?.placement_bundle).toMatchObject({
      post_install_checklist: [
        { number: "0.1", ok: true, notes: "klaar" },
        { number: "0.2", ok: false, notes: "" },
      ],
    });
    expect(withPostInstallChecklist(payload, [{ number: "9.9", ok: true, notes: "" }])).toBeNull();
    const fromQuote = withPostInstallChecklist(payload, [
      { number: "11", ok: true, notes: "dorpel" },
      { number: "ROL.12", ok: false, notes: "" },
    ], ["11", "12", "ROL.12"]);
    expect(fromQuote?.placement_bundle).toMatchObject({
      post_install_checklist: [
        { number: "11", ok: true, notes: "dorpel" },
        { number: "ROL.12", ok: false, notes: "" },
      ],
    });
    expect(fromQuote?.window_markers).toEqual(payload.window_markers);
  });

  it("laat de foto's van een renovatieproject staan", () => {
    const photos = [{ name: "calc.jpg", annotations: [{ number: "0.1" }] }];
    const photoProject = { photos, renovation_measurements: [{ number: "0.1" }] };
    const next = withPostInstallChecklist(photoProject, [
      { number: "0.1", ok: true, notes: "geplaatst" },
    ], ["0.1"]);
    expect(next?.photos).toBe(photos);
    expect(next?.renovation_measurements).toEqual(photoProject.renovation_measurements);
    expect(next?.placement_bundle).toMatchObject({
      post_install_checklist: [{ number: "0.1", ok: true, notes: "geplaatst" }],
    });
  });
});
