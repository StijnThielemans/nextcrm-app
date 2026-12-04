import {
  PLANNING_DAY_END,
  PLANNING_DAY_START,
  PLANNING_LANE_MIN_PX,
  addDays,
  planningBlockTitle,
  planningDayColumns,
  planningDisplaySpan,
  type PlanningJobView,
  type PlanningView,
} from "@/lib/sales/planning";

/**
 * Event Calendar draws overlapping timed events in lanes when this is false.
 * A true value stacks them over each other and hides the clock.
 */
export const PLANNING_SLOT_EVENT_OVERLAP = false;

export const PLANNING_CALENDAR_SLOT = {
  min: "06:00:00",
  max: "19:00:00",
  duration: "00:30:00",
  label: "01:00:00",
  scroll: "08:00:00",
} as const;

export type PlanningCalendarEventInput = {
  id: string;
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  backgroundColor: string;
  textColor: string;
  classNames: string[];
  styles: string[];
  startEditable: boolean;
  durationEditable: boolean;
  extendedProps: {
    jobId: string;
    day: string;
    kind: PlanningJobView["kind"];
    colorId: string;
    borderColor: string;
    openText: boolean;
  };
};

/** Wall time without a zone. Event Calendar reads that as the clock on the day. */
export function planningWallTime(day: string, minutes: number): string {
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  return `${day}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00`;
}

/**
 * One event per scheduled day, on that day's own start and end.
 * A second job in the same hour stays on that hour; the calendar lanes it beside the first.
 */
export function planningCalendarEvents(
  jobs: readonly PlanningJobView[],
  days: readonly string[],
): PlanningCalendarEventInput[] {
  const visible = new Set(days);
  const events: PlanningCalendarEventInput[] = [];
  for (const job of jobs) {
    const span = planningDisplaySpan(job);
    const openText = job.kind === "manual";
    for (const day of job.days) {
      if (!visible.has(day)) continue;
      events.push({
        id: `${job.id}@${day}`,
        title: planningBlockTitle(job.kind, job.workDays, job.text),
        allDay: span.allDay,
        start: span.allDay ? planningWallTime(day, 0) : planningWallTime(day, span.start),
        end: span.allDay ? planningWallTime(addDays(day, 1), 0) : planningWallTime(day, span.end),
        backgroundColor: job.color.background,
        textColor: job.color.color,
        classNames: openText ? ["tilo-open"] : [],
        styles: [
          `border-color:${job.color.border}`,
          "border-left-width:3px",
          "border-left-style:solid",
        ],
        startEditable: true,
        durationEditable: openText && !span.allDay,
        extendedProps: {
          jobId: job.id,
          day,
          kind: job.kind,
          colorId: job.color.id,
          borderColor: job.color.border,
          openText,
        },
      });
    }
  }
  return events;
}

export function planningEventCalendarView(view: PlanningView): {
  view: "timeGridDay" | "timeGridWeek" | "dayGridMonth";
  hiddenDays: number[];
} {
  if (view === "day") return { view: "timeGridDay", hiddenDays: [] };
  if (view === "workweek") return { view: "timeGridWeek", hiddenDays: [0, 6] };
  if (view === "month") return { view: "dayGridMonth", hiddenDays: [] };
  return { view: "timeGridWeek", hiddenDays: [] };
}

/** Widest overlap on the shown days. Each lane keeps PLANNING_LANE_MIN_PX. */
export function planningColumnMinPx(
  jobs: readonly PlanningJobView[],
  days: readonly string[],
): number {
  const columns = days.reduce((max, day) => {
    const spans = jobs.flatMap((job) => {
      if (!job.days.includes(day)) return [];
      const span = planningDisplaySpan(job);
      if (span.allDay) return [];
      return [{ id: job.id, start: span.start, end: span.end }];
    });
    return Math.max(max, planningDayColumns(spans));
  }, 1);
  return columns * PLANNING_LANE_MIN_PX;
}

export function defaultPlanningClock(job: Pick<PlanningJobView, "startMinutes" | "endMinutes">): {
  start: number;
  end: number;
} {
  return {
    start: job.startMinutes ?? PLANNING_DAY_START,
    end: job.endMinutes ?? PLANNING_DAY_END,
  };
}
