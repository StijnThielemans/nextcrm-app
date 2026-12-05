/** Current dossier step from facts already stored. Opvolging starts on calendar day 14 after the latest send. */

import { calendarDate } from "./dashboard-period";

export const DOSSIER_FOLLOW_UP_AFTER_DAYS = 14;

export type DossierStepId =
  | "NIEUW"
  | "IN_BEHANDELING"
  | "OFFERTE_VERSTUURD"
  | "OPVOLGING"
  | "AFSLUITING"
  | "GEWONNEN"
  | "VERLOREN"
  | "PROJECT_MAKEN"
  | "PROJECT";

export type DossierStepState = "complete" | "current" | "upcoming";

export type DossierStep = {
  id: DossierStepId;
  label: string;
  state: DossierStepState;
};

export type DossierStepperInput = {
  hasDocuments: boolean;
  sentAt: string | null;
  status: string | null;
  projectCreated?: boolean;
  now?: Date;
};

const LABELS = {
  NIEUW: "Nieuw",
  IN_BEHANDELING: "In behandeling",
  OFFERTE_VERSTUURD: "Offerte verstuurd",
  OPVOLGING: "Opvolging",
  GEWONNEN: "Gewonnen",
  VERLOREN: "Verloren",
  PROJECT_MAKEN: "Project maken",
  PROJECT: "Project",
  AFSLUITING: "Gewonnen / Verloren",
} as const;

/** Calendar day in Europe/Brussels. A date-only string stays that day. */
export function brusselsCalendarDay(value: string | Date): string {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "";
  return calendarDate(date);
}

export function calendarDaysSince(sentAt: string, now: Date): number {
  const sentDay = brusselsCalendarDay(sentAt);
  const today = brusselsCalendarDay(now);
  if (!sentDay || !today) return 0;
  const [ys, ms, ds] = sentDay.split("-").map(Number);
  const [yt, mt, dt] = today.split("-").map(Number);
  return Math.floor((Date.UTC(yt, mt - 1, dt) - Date.UTC(ys, ms - 1, ds)) / 86_400_000);
}

/** The send Opvolging counts from. A later send replaces the earlier one. */
export function latestSentAt(sends: readonly { sentAt: string }[]): string | null {
  let latest: string | null = null;
  for (const send of sends) {
    if (!latest || send.sentAt > latest) latest = send.sentAt;
  }
  return latest;
}

export function buildDossierStepper(input: DossierStepperInput): { steps: DossierStep[]; currentLabel: string } {
  const now = input.now ?? new Date();
  const won = input.status === "GEWONNEN";
  const lost = input.status === "VERLOREN";
  const closed = won || lost;
  const sent = Boolean(input.sentAt);
  const followUp = sent && !closed && input.sentAt != null && calendarDaysSince(input.sentAt, now) >= DOSSIER_FOLLOW_UP_AFTER_DAYS;
  const projectCreated = won && Boolean(input.projectCreated);

  const reached = new Set<DossierStepId>(["NIEUW"]);
  if (input.hasDocuments) reached.add("IN_BEHANDELING");
  if (sent) reached.add("OFFERTE_VERSTUURD");
  if (followUp) reached.add("OPVOLGING");
  if (won) reached.add("GEWONNEN");
  if (lost) reached.add("VERLOREN");
  if (projectCreated) reached.add("PROJECT");

  const steps: { id: DossierStepId; label: string }[] = [
    { id: "NIEUW", label: LABELS.NIEUW },
    { id: "IN_BEHANDELING", label: LABELS.IN_BEHANDELING },
    { id: "OFFERTE_VERSTUURD", label: LABELS.OFFERTE_VERSTUURD },
    { id: "OPVOLGING", label: LABELS.OPVOLGING },
    won
      ? { id: "GEWONNEN", label: LABELS.GEWONNEN }
      : lost
        ? { id: "VERLOREN", label: LABELS.VERLOREN }
        : { id: "AFSLUITING", label: LABELS.AFSLUITING },
  ];
  if (won) {
    steps.push(
      projectCreated
        ? { id: "PROJECT", label: LABELS.PROJECT }
        : { id: "PROJECT_MAKEN", label: LABELS.PROJECT_MAKEN },
    );
  }

  let currentIndex = 0;
  steps.forEach((step, index) => {
    if (reached.has(step.id)) currentIndex = index;
  });

  return {
    steps: steps.map((step, index) => ({
      ...step,
      state: index < currentIndex ? "complete" : index === currentIndex ? "current" : "upcoming",
    })),
    currentLabel: steps[currentIndex]?.label ?? LABELS.NIEUW,
  };
}

/** Statussen die een dossier nu kan hebben. Dit is de lijst op het verkoopdashboard. */
export const DASHBOARD_STEPS = [
  "NIEUW",
  "IN_BEHANDELING",
  "OFFERTE_VERSTUURD",
  "OPVOLGING",
  "GEWONNEN",
  "VERLOREN",
  "PROJECT_MAKEN",
  "PROJECT",
] as const satisfies readonly DossierStepId[];

export type DashboardStep = (typeof DASHBOARD_STEPS)[number];

const DASHBOARD_STEP_IDS = new Set<string>(DASHBOARD_STEPS);

/** De stap waar het dossier nu op staat, gelijk aan de statusbalk. */
export function currentDossierStep(input: DossierStepperInput): DashboardStep {
  const current = buildDossierStepper(input).steps.find((step) => step.state === "current");
  if (current && DASHBOARD_STEP_IDS.has(current.id)) return current.id as DashboardStep;
  return "NIEUW";
}

/** Stored status after Verloren is cleared. Sends win, then documents, otherwise Nieuw. */
export function statusAfterReopen(input: { hasDocuments: boolean; sentAt: string | null }): "NIEUW" | "IN_OPMAAK" | "OFFERTE_VERSTUURD" {
  if (input.sentAt) return "OFFERTE_VERSTUURD";
  if (input.hasDocuments) return "IN_OPMAAK";
  return "NIEUW";
}

export function stepperForDossier(
  dossier: {
    documents: readonly unknown[];
    sends: readonly { sentAt: string }[];
    status: string | null;
    projectCreated?: boolean;
  },
  now?: Date,
) {
  return buildDossierStepper({
    hasDocuments: dossier.documents.length > 0,
    sentAt: latestSentAt(dossier.sends),
    status: dossier.status,
    projectCreated: dossier.projectCreated,
    now,
  });
}
