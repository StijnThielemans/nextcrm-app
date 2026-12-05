import { buildDossierStepper, currentDossierStep, latestSentAt, statusAfterReopen, stepperForDossier } from "../dossier-step";

const now = new Date("2026-11-19T15:00:00.000Z");

function labels(input: Parameters<typeof buildDossierStepper>[0]) {
  const stepper = buildDossierStepper({ now, ...input });
  return {
    current: stepper.currentLabel,
    steps: stepper.steps.map((step) => `${step.label}:${step.state}`),
  };
}

describe("dossier status stepper", () => {
  it("starts on Nieuw when the dossier has no documents and no send", () => {
    expect(labels({ hasDocuments: false, sentAt: null, status: "NIEUW" })).toEqual({
      current: "Nieuw",
      steps: [
        "Nieuw:current",
        "In behandeling:upcoming",
        "Offerte verstuurd:upcoming",
        "Opvolging:upcoming",
        "Gewonnen / Verloren:upcoming",
      ],
    });
  });

  it("moves to In behandeling once a document is on the dossier", () => {
    expect(labels({ hasDocuments: true, sentAt: null, status: "NIEUW" }).current).toBe("In behandeling");
    expect(currentDossierStep({ hasDocuments: true, sentAt: null, status: "IN_OPMAAK", now })).toBe("IN_BEHANDELING");
  });

  it("moves to Offerte verstuurd the day after a send, even when documents exist", () => {
    const view = labels({ hasDocuments: true, sentAt: "2026-11-18T09:00:00.000Z", status: "OFFERTE_VERSTUURD" });
    expect(view.current).toBe("Offerte verstuurd");
    expect(view.steps).toEqual([
      "Nieuw:complete",
      "In behandeling:complete",
      "Offerte verstuurd:current",
      "Opvolging:upcoming",
      "Gewonnen / Verloren:upcoming",
    ]);
  });

  it("reaches Opvolging when the send date is 14 calendar days ago and the dossier is still open", () => {
    expect(labels({ hasDocuments: true, sentAt: "2026-11-05T10:00:00.000Z", status: "OFFERTE_VERSTUURD" }).current).toBe("Opvolging");
    expect(labels({ hasDocuments: false, sentAt: "2026-11-04T08:00:00.000Z", status: "OFFERTE_VERSTUURD" }).current).toBe("Opvolging");
  });

  it("stays on Offerte verstuurd on day 13", () => {
    expect(labels({ hasDocuments: true, sentAt: "2026-11-06T00:01:00.000Z", status: "OFFERTE_VERSTUURD" }).current).toBe("Offerte verstuurd");
  });

  it("counts the Brussels day, so 23:59 UTC is already the next morning", () => {
    expect(labels({ hasDocuments: true, sentAt: "2026-11-05T23:59:00.000Z", status: "OFFERTE_VERSTUURD" }).current).toBe("Offerte verstuurd");
  });

  it("follows the latest send for both the dossier step and the dashboard", () => {
    const sends = [
      { sentAt: "2026-11-01T10:00:00.000Z" },
      { sentAt: "2026-11-05T10:00:00.000Z" },
    ];
    expect(latestSentAt(sends)).toBe("2026-11-05T10:00:00.000Z");
    expect(stepperForDossier({
      documents: [{}],
      sends,
      status: "OFFERTE_VERSTUURD",
      projectCreated: false,
    }, now).currentLabel).toBe("Opvolging");
  });

  it("shows Verloren as the last step and does not add Project maken", () => {
    const view = labels({ hasDocuments: true, sentAt: "2026-11-01T00:00:00.000Z", status: "VERLOREN" });
    expect(view.current).toBe("Verloren");
    expect(view.steps.map((step) => step.split(":")[0])).toEqual([
      "Nieuw",
      "In behandeling",
      "Offerte verstuurd",
      "Opvolging",
      "Verloren",
    ]);
    expect(view.steps.at(-1)).toBe("Verloren:current");
  });

  it("shows Gewonnen as current and Project maken as the next step", () => {
    const view = labels({ hasDocuments: true, sentAt: "2026-11-01T00:00:00.000Z", status: "GEWONNEN" });
    expect(view.current).toBe("Gewonnen");
    expect(view.steps).toEqual([
      "Nieuw:complete",
      "In behandeling:complete",
      "Offerte verstuurd:complete",
      "Opvolging:complete",
      "Gewonnen:current",
      "Project maken:upcoming",
    ]);
  });

  it("shows Project as the current step once a project exists", () => {
    const input = {
      hasDocuments: true,
      sentAt: "2026-11-01T00:00:00.000Z",
      status: "GEWONNEN",
      projectCreated: true,
    };
    const view = labels(input);
    expect(view.current).toBe("Project");
    expect(view.steps.at(-2)).toBe("Gewonnen:complete");
    expect(view.steps.at(-1)).toBe("Project:current");
    expect(currentDossierStep({ ...input, now })).toBe("PROJECT");
  });

  it("keeps Gewonnen current while Project maken is still the next step", () => {
    const input = { hasDocuments: true, sentAt: "2026-11-01T00:00:00.000Z", status: "GEWONNEN" };
    expect(currentDossierStep({ ...input, now })).toBe("GEWONNEN");
    expect(currentDossierStep({ ...input, projectCreated: false, now })).toBe("GEWONNEN");
  });

  it("puts a reopened dossier back on the step of its quotes", () => {
    const sent = { hasDocuments: true, sentAt: "2026-11-18T09:00:00.000Z" };
    expect(statusAfterReopen(sent)).toBe("OFFERTE_VERSTUURD");
    expect(labels({ ...sent, status: statusAfterReopen(sent) }).current).toBe("Offerte verstuurd");
    expect(statusAfterReopen({ hasDocuments: true, sentAt: null })).toBe("IN_OPMAAK");
    expect(labels({ hasDocuments: true, sentAt: null, status: "IN_OPMAAK" }).current).toBe("In behandeling");
    expect(statusAfterReopen({ hasDocuments: false, sentAt: null })).toBe("NIEUW");
  });
});
