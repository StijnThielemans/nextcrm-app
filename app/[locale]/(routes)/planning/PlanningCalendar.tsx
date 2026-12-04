"use client";

import { createContext, useContext, useEffect, useRef, useState, useTransition, type MutableRefObject, type PointerEvent as ReactPointerEvent } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDraggable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { DayGrid, EventCalendar, Interaction, TimeGrid } from "@event-calendar/react";
import "@event-calendar/core/index.css";
import { Link, useRouter } from "@/i18n/navigation";
import { CrewPortrait } from "./crew-portraits";
import { googleMapsSearchUrl } from "@/lib/sales/maps-link";
import {
  BOARD_TITLE,
  PLANNING_CREW,
  PLANNING_DAY_END,
  PLANNING_DAY_START,
  PLANNING_GRID_END,
  PLANNING_GRID_START,
  PLANNING_FREE_TEXT_CHOICE,
  PLANNING_APPOINTMENT_CHOICES,
  addDays,
  addMonths,
  firstMondayOfMonth,
  firstOfMonth,
  formatDayLong,
  formatDayParts,
  formatMonthTitle,
  formatOutlookDayTitle,
  formatPlanningClockInput,
  formatWeekTitle,
  formatWorkWeekTitle,
  freePlacersForDay,
  isIsoDay,
  mondayOf,
  monthGridDays,
  parsePlanningClock,
  planningBlockTitle,
  planningCrewById,
  planningPlace,
  weekdayIndex,
  workWeekDays,
  type PlanningBoardView,
  type PlanningColleague,
  type PlanningJobView,
  type PlanningLinkHit,
  type PlanningView,
} from "@/lib/sales/planning";
import {
  PLANNING_CALENDAR_SLOT,
  PLANNING_SLOT_EVENT_OVERLAP,
  defaultPlanningClock,
  planningCalendarEvents,
  planningColumnMinPx,
  planningEventCalendarView,
} from "@/lib/sales/planning-calendar";
import {
  assignPlanningCrewAction,
  createPlanningItemAction,
  deletePlanningItemAction,
  placePlanningJobAction,
  removePlanningCrewAction,
  searchPlanningLinksAction,
  setPlanningItemClockAction,
  setPlanningItemColleagueAction,
} from "@/actions/crm/planning/actions";
import { cn } from "@/lib/utils";
import { PlanningGoogleStatus } from "./PlanningGoogleStatus";
import { ServiceDragPreview, ServiceQueuePanel } from "./ServiceQueuePanel";
import { returnServiceToQueueAction, scheduleServiceAction } from "@/actions/service/actions";
import styles from "./planning-calendar.module.css";

const PLUGINS = [TimeGrid, DayGrid, Interaction];

const SuppressClick = createContext<MutableRefObject<boolean>>({ current: false });

type ManualEdit = {
  colleagues: PlanningColleague[];
  onClock: (jobId: string, start: string, end: string) => void;
  onColleague: (jobId: string, assigneeId: string) => void;
};

type MovedEvent = {
  id: string | number;
  start: Date;
  end: Date;
  allDay: boolean;
  extendedProps: Record<string, unknown>;
};

function holdClick(event: ReactPointerEvent) {
  event.stopPropagation();
}

function localIso(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function clockMinutes(date: Date): number {
  return date.getHours() * 60 + date.getMinutes();
}

function dragPoint(event: DragEndEvent): { x: number; y: number } | null {
  const start = event.activatorEvent;
  if (!(start instanceof PointerEvent) && !(start instanceof MouseEvent)) return null;
  return { x: start.clientX + event.delta.x, y: start.clientY + event.delta.y };
}

function pointerIn(element: Element | null, point: { clientX?: number; clientY?: number } | null): boolean {
  if (!element || !point || typeof point.clientX !== "number" || typeof point.clientY !== "number") return false;
  const rect = element.getBoundingClientRect();
  return point.clientX >= rect.left && point.clientX <= rect.right && point.clientY >= rect.top && point.clientY <= rect.bottom;
}

function labelPlanningDays(root: HTMLElement) {
  const mark = (el: HTMLElement, date: string | null | undefined) => {
    if (!date || !isIsoDay(date)) return;
    el.dataset.planningDay = date;
    el.setAttribute("data-testid", `planning-day-${date}`);
  };
  root.querySelectorAll<HTMLElement>(".ec-day-head").forEach((head) => {
    mark(head, head.querySelector("time")?.getAttribute("datetime"));
  });
  const headDates = [...root.querySelectorAll<HTMLElement>(".ec-time-grid .ec-header .ec-day-head")]
    .map((head) => head.dataset.planningDay ?? "");
  const body = [...root.querySelectorAll<HTMLElement>(".ec-time-grid .ec-body .ec-day")];
  const allDay = [...root.querySelectorAll<HTMLElement>(".ec-time-grid .ec-all-day .ec-day")];
  headDates.forEach((date, index) => {
    if (body[index]) mark(body[index], date);
    if (allDay[index]) mark(allDay[index], date);
  });
  root.querySelectorAll<HTMLElement>(".ec-day-grid .ec-day").forEach((day) => {
    mark(day, day.querySelector("time")?.getAttribute("datetime"));
  });
}

function dayAtPoint(root: HTMLElement, x: number, y: number): string | null {
  const nodes = root.querySelectorAll<HTMLElement>("[data-planning-day]");
  for (const node of nodes) {
    const rect = node.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) return node.dataset.planningDay ?? null;
  }
  return null;
}

function syncCalendarChrome(root: HTMLElement | null, setGutterWidth: (value: number | ((current: number) => number)) => void) {
  if (!root) return;
  labelPlanningDays(root);
  const sidebar = root.querySelector(".ec-header .ec-sidebar");
  if (!sidebar) return;
  const next = Math.round(sidebar.getBoundingClientRect().width);
  setGutterWidth((current) => (current === next ? current : next));
}

function serviceSlotAtPoint(root: HTMLElement, x: number, y: number): { day: string; minutes: number } | null {
  const columns = root.querySelectorAll<HTMLElement>(".ec-time-grid .ec-body .ec-day");
  for (let index = 0; index < columns.length; index += 1) {
    const column = columns[index];
    if (!column) continue;
    const rect = column.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) continue;
    const day = column.dataset.planningDay;
    if (!day || !isIsoDay(day)) continue;
    const span = PLANNING_GRID_END - PLANNING_GRID_START;
    const ratio = Math.min(1, Math.max(0, (y - rect.top) / rect.height));
    const snapped = Math.floor((PLANNING_GRID_START + ratio * span) / 30) * 30;
    return { day, minutes: Math.min(snapped, PLANNING_GRID_END - 30) };
  }
  return null;
}

function jobAtPoint(x: number, y: number): { jobId: string; day: string } | null {
  for (const node of document.elementsFromPoint(x, y)) {
    if (!(node instanceof HTMLElement)) continue;
    const host = node.closest<HTMLElement>(".ec-event[data-planning-job]");
    const jobId = host?.dataset.planningJob;
    const day = host?.dataset.planningDay;
    if (jobId && day) return { jobId, day };
  }
  return null;
}

export function PlanningCalendar({ data }: { data: PlanningBoardView }) {
  const router = useRouter();
  const suppressClick = useRef(false);
  const calendarRoot = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragCrewId, setDragCrewId] = useState<string | null>(null);
  const [dragServiceId, setDragServiceId] = useState<string | null>(null);
  const [gutter, setGutter] = useState(52);
  const [pending, startTransition] = useTransition();
  const view = data.view;
  const [focusDay, setFocusDay] = useState(() => (data.days.includes(data.today) ? data.today : data.weekStart));
  const phoneDayChosen = useRef(false);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  const title = BOARD_TITLE[data.board];
  const unscheduled = data.jobs.filter((job) => job.days.length === 0);
  const shownDay = data.days.includes(focusDay) ? focusDay : data.days.includes(data.today) ? data.today : data.weekStart;
  const laneDays = view === "day" ? [shownDay] : view === "workweek" ? workWeekDays(data.weekStart) : data.days;
  const eventDays = view === "month" ? monthGridDays(data.weekStart) : laneDays;
  const calendarView = planningEventCalendarView(view);
  const columnMin = planningColumnMinPx(data.jobs, laneDays);
  const events = planningCalendarEvents(data.jobs, eventDays);
  const jobsById = new Map(data.jobs.map((job) => [job.id, job]));
  const range = view === "day"
    ? formatOutlookDayTitle(shownDay)
    : view === "workweek"
      ? formatWorkWeekTitle(data.weekStart)
      : view === "month"
        ? formatMonthTitle(data.weekStart)
        : formatWeekTitle(data.weekStart);
  const anchor = view === "day" ? shownDay : view === "month" ? firstOfMonth(data.weekStart) : data.weekStart;

  const basePath = data.basePath ?? `/planning/${data.board}`;

  function href(week: string, nextView: PlanningView = view) {
    const params = new URLSearchParams();
    params.set("week", week);
    if (nextView !== "week") params.set("view", nextView);
    return `${basePath}?${params.toString()}`;
  }

  function markDays() {
    syncCalendarChrome(calendarRoot.current, setGutter);
  }

  useEffect(() => {
    syncCalendarChrome(calendarRoot.current, setGutter);
  }, [view, data.weekStart, shownDay, events.length]);

  useEffect(() => {
    if (phoneDayChosen.current) return;
    const narrow = window.matchMedia?.("(max-width: 767px)")?.matches ?? false;
    if (!narrow) return;
    phoneDayChosen.current = true;
    const params = new URLSearchParams(window.location.search);
    if (params.has("view") || view === "day") return;
    const next = new URLSearchParams();
    next.set("week", data.weekStart);
    next.set("view", "day");
    router.replace(`${basePath}?${next.toString()}`);
  }, [basePath, data.weekStart, router, view]);

  function showView(next: PlanningView) {
    if (next === view) return;
    router.push(href(data.weekStart, next));
  }

  function run(work: () => Promise<{ error?: string; start?: string | null } | { error: string } | { ok: true } | void>) {
    startTransition(async () => {
      const result = await work();
      if (result && "error" in result && result.error) {
        setError(result.error);
        return;
      }
      setError(null);
      const start = result && "start" in result ? result.start : null;
      if (start && typeof start === "string") {
        const week = mondayOf(start);
        if (week !== data.weekStart) {
          router.push(href(week, view));
          return;
        }
      }
      router.refresh();
    });
  }

  function onDragStart(event: DragStartEvent) {
    suppressClick.current = true;
    const current = event.active.data.current;
    setDragCrewId(current?.type === "crew" && typeof current.resource === "string" ? current.resource : null);
    setDragServiceId(current?.type === "service" && typeof current.interventionId === "string" ? current.interventionId : null);
  }

  function onDragEnd(event: DragEndEvent) {
    const activeType = event.active.data.current?.type;
    const point = dragPoint(event);
    setDragCrewId(null);
    setDragServiceId(null);
    window.setTimeout(() => {
      suppressClick.current = false;
    }, 0);
    if (activeType === "service") {
      const technicianId = event.active.data.current?.technicianId;
      const interventionId = event.active.data.current?.interventionId;
      if (typeof technicianId !== "string" || !technicianId) {
        setError("Kies eerst een technieker. De kaart blijft op de wachtlijst.");
        return;
      }
      if (!point || !calendarRoot.current || typeof interventionId !== "string") return;
      const slot = serviceSlotAtPoint(calendarRoot.current, point.x, point.y);
      if (!slot) {
        setError("Sleep de kaart op een tijdslot. Ze blijft op de wachtlijst.");
        return;
      }
      setError(null);
      run(() => scheduleServiceAction({
        interventionId,
        technicianId,
        day: slot.day,
        startMinutes: slot.minutes,
      }));
      return;
    }
    if (!point || !calendarRoot.current) return;
    const jobId = event.active.data.current?.jobId;
    const resource = event.active.data.current?.resource;
    if (activeType === "job" && typeof jobId === "string") {
      const day = dayAtPoint(calendarRoot.current, point.x, point.y);
      if (day) run(() => placePlanningJobAction(jobId, day));
    }
    if (activeType === "crew" && typeof resource === "string") {
      const hit = jobAtPoint(point.x, point.y);
      if (hit) run(() => assignPlanningCrewAction({ resource, jobId: hit.jobId, day: hit.day }));
    }
  }

  function goToday() {
    setFocusDay(data.today);
    const week = mondayOf(data.today);
    if (week !== data.weekStart) router.push(href(week, view));
  }

  function shift(direction: -1 | 1) {
    if (view === "month") {
      const next = addMonths(firstOfMonth(data.weekStart), direction);
      router.push(href(firstMondayOfMonth(next), "month"));
      return;
    }
    if (view === "day") {
      const next = addDays(shownDay, direction);
      setFocusDay(next);
      const week = mondayOf(next);
      if (week !== data.weekStart) router.push(href(week, "day"));
      return;
    }
    router.push(href(addDays(data.weekStart, direction * 7), view));
  }

  const manual: ManualEdit = {
    colleagues: data.colleagues,
    onClock: (jobId, start, end) => {
      run(() => setPlanningItemClockAction(jobId, start, end));
    },
    onColleague: (jobId, assigneeId) => {
      run(() => setPlanningItemColleagueAction(jobId, assigneeId));
    },
  };

  function saveMove(moved: MovedEvent, previous: MovedEvent, revert: () => void, jsEvent: { clientX?: number; clientY?: number }) {
    const jobId = typeof moved.extendedProps.jobId === "string" ? moved.extendedProps.jobId : "";
    const job = jobsById.get(jobId);
    if (!job) {
      revert();
      return;
    }
    const list = document.querySelector("[data-testid=planning-unscheduled]");
    const queue = document.querySelector("[data-testid=service-queue]");
    if (job.kind === "service" && (pointerIn(list, jsEvent) || pointerIn(queue, jsEvent))) {
      revert();
      run(() => returnServiceToQueueAction(jobId));
      return;
    }
    if (pointerIn(list, jsEvent)) {
      revert();
      run(() => placePlanningJobAction(jobId, null));
      return;
    }
    const nextDay = localIso(moved.start);
    if (job.kind === "service" && !moved.allDay) {
      const technicianId = job.assigneeId;
      if (!technicianId || !isIsoDay(nextDay)) {
        revert();
        return;
      }
      const startMinutes = Math.floor(clockMinutes(moved.start) / 30) * 30;
      revert();
      run(() => scheduleServiceAction({
        interventionId: jobId.startsWith("service:") ? jobId.slice("service:".length) : jobId,
        technicianId,
        day: nextDay,
        startMinutes,
      }));
      return;
    }
    const prevDay = localIso(previous.start);
    if (!isIsoDay(nextDay)) {
      revert();
      return;
    }
    if (job.kind !== "manual" || moved.allDay) {
      revert();
      if (nextDay !== prevDay) run(() => placePlanningJobAction(jobId, nextDay));
      return;
    }
    const start = formatPlanningClockInput(clockMinutes(moved.start));
    const end = formatPlanningClockInput(clockMinutes(moved.end));
    if (!parsePlanningClock(start, end)) {
      revert();
      setError("Kies een begin en een einde. Het einde ligt na het begin.");
      return;
    }
    const stored = defaultPlanningClock(job);
    const dayChanged = nextDay !== prevDay;
    const clockChanged = clockMinutes(moved.start) !== stored.start || clockMinutes(moved.end) !== stored.end;
    if (!dayChanged && !clockChanged) return;
    if (dayChanged && localIso(moved.end) !== nextDay) {
      revert();
      setError("Een afspraak blijft op één dag. Pas het uur aan binnen die dag.");
      return;
    }
    run(async () => {
      if (dayChanged) {
        const placed = await placePlanningJobAction(jobId, nextDay);
        if (placed && "error" in placed && placed.error) {
          revert();
          return placed;
        }
      }
      if (clockChanged) {
        const saved = await setPlanningItemClockAction(jobId, start, end);
        if (saved && "error" in saved && saved.error) {
          revert();
          return saved;
        }
      }
      return { start: dayChanged ? nextDay : null };
    });
  }

  return (
    <DndContext
      id={`planning-${data.board}`}
      sensors={sensors}
      onDragStart={onDragStart}
      onDragCancel={() => {
        suppressClick.current = false;
        setDragCrewId(null);
        setDragServiceId(null);
      }}
      onDragEnd={onDragEnd}
    >
      <SuppressClick.Provider value={suppressClick}>
        <div
          className="flex h-[calc(100dvh-10rem)] max-h-[calc(100dvh-10rem)] min-h-0 flex-col gap-2"
          data-testid="planning-board"
          data-board={data.board}
          data-view={view}
          aria-busy={pending}
        >
          <header className="flex shrink-0 flex-col gap-2">
            <h1 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
              <span aria-hidden className="h-4 w-[3px] rounded-full bg-[#008080]" />
              {title}
            </h1>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={goToday}
                className="h-11 rounded border border-[hsl(214_16%_76%)] bg-white px-3 text-sm hover:bg-[hsl(210_16%_96%)] md:h-8 md:text-[13px] dark:border-[hsl(210_8%_30%)] dark:bg-[hsl(210_8%_14%)] dark:hover:bg-[hsl(210_8%_18%)]"
              >
                Vandaag
              </button>
              <button
                type="button"
                aria-label="Vorige"
                onClick={() => shift(-1)}
                className="grid size-11 place-items-center rounded border border-[hsl(214_16%_76%)] bg-white hover:bg-[hsl(210_16%_96%)] md:size-8 dark:border-[hsl(210_8%_30%)] dark:bg-[hsl(210_8%_14%)] dark:hover:bg-[hsl(210_8%_18%)]"
              >
                <ChevronLeft className="size-4" />
              </button>
              <button
                type="button"
                aria-label="Volgende"
                onClick={() => shift(1)}
                className="grid size-11 place-items-center rounded border border-[hsl(214_16%_76%)] bg-white hover:bg-[hsl(210_16%_96%)] md:size-8 dark:border-[hsl(210_8%_30%)] dark:bg-[hsl(210_8%_14%)] dark:hover:bg-[hsl(210_8%_18%)]"
              >
                <ChevronRight className="size-4" />
              </button>
              <span className="px-2 text-base font-semibold tracking-tight md:text-[18px]" data-testid="planning-week">
                {range}
              </span>
              <div className="flex w-full items-center overflow-hidden rounded border border-[hsl(214_16%_76%)] bg-white text-sm md:ml-auto md:w-auto md:text-[13px] dark:border-[hsl(210_8%_30%)] dark:bg-[hsl(210_8%_14%)]">
                <CalendarDays className="ml-2 size-4 text-muted-foreground" aria-hidden />
                <ViewButton current={view} id="day" label="Dag" onShow={showView} testId="planning-view-day" />
                <ViewButton current={view} id="workweek" label="Werkweek" onShow={showView} testId="planning-view-workweek" />
                <ViewButton current={view} id="week" label="Week" onShow={showView} testId="planning-view-week" />
                <ViewButton current={view} id="month" label="Maand" onShow={showView} testId="planning-view-month" />
              </div>
            </div>
          </header>
          {error && (
            <p className="shrink-0 rounded-md border border-destructive/40 bg-background px-3 py-2 text-[13px] text-destructive" role="alert">
              {error}
            </p>
          )}
          {data.google.ready ? <PlanningGoogleStatus google={data.google} /> : null}
          <div className="flex min-h-0 flex-1 flex-col gap-2 md:flex-row">
            <div className="flex max-h-[46%] min-h-0 w-full shrink-0 flex-col gap-2 md:max-h-none md:w-64">
              {data.serviceQueue ? (
                <ServiceQueuePanel
                  cards={data.serviceQueue}
                  technicians={data.colleagues}
                  onSchedule={(input) => run(() => scheduleServiceAction(input))}
                />
              ) : (
                <UnscheduledList board={data.board} jobs={unscheduled} manual={manual} onDelete={(jobId) => run(() => deletePlanningItemAction(jobId))} />
              )}
              {data.board === "buitendienst" && <CrewStrip />}
            </div>
            <section
              className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-sm border border-[hsl(214_16%_78%)] bg-white text-foreground dark:border-[hsl(210_8%_28%)] dark:bg-[hsl(210_8%_11%)]"
              aria-label={title}
              data-testid="planning-calendar"
            >
              <div
                ref={calendarRoot}
                className={cn(styles.shell, "min-h-0 flex-1")}
                data-testid={view === "month" ? "planning-month" : "planning-time"}
              >
                <EventCalendar
                  plugins={PLUGINS}
                  height="100%"
                  view={calendarView.view}
                  date={anchor}
                  firstDay={1}
                  locale="nl-BE"
                  hiddenDays={calendarView.hiddenDays}
                  headerToolbar={{ start: "", center: "", end: "" }}
                  slotMinTime={PLANNING_CALENDAR_SLOT.min}
                  slotMaxTime={PLANNING_CALENDAR_SLOT.max}
                  slotDuration={PLANNING_CALENDAR_SLOT.duration}
                  slotLabelInterval={PLANNING_CALENDAR_SLOT.label}
                  scrollTime={PLANNING_CALENDAR_SLOT.scroll}
                  slotHeight={24}
                  flexibleSlotTimeLimits={false}
                  slotEventOverlap={PLANNING_SLOT_EVENT_OVERLAP}
                  columnWidth={view === "month" ? undefined : `minmax(${columnMin}px, 1fr)`}
                  nowIndicator
                  allDaySlot
                  editable
                  eventStartEditable
                  eventDurationEditable={false}
                  eventResizableFromStart
                  events={events}
                  eventContent={({ event }) => {
                    const jobId = typeof event.extendedProps.jobId === "string" ? event.extendedProps.jobId : "";
                    const day = typeof event.extendedProps.day === "string" ? event.extendedProps.day : "";
                    const job = jobsById.get(jobId);
                    if (!job || !day) return null;
                    return (
                      <EventBody
                        job={job}
                        day={day}
                        assignments={data.assignments.filter((item) => item.jobId === job.id && item.day === day)}
                        manual={manual}
                        onRemoveCrew={(id) => run(() => removePlanningCrewAction(id))}
                        onDelete={(jobIdToDelete) => run(() => jobIdToDelete.startsWith("service:") ? returnServiceToQueueAction(jobIdToDelete) : deletePlanningItemAction(jobIdToDelete))}
                      />
                    );
                  }}
                  eventDidMount={({ event, el }) => {
                    const jobId = event.extendedProps.jobId;
                    const day = event.extendedProps.day;
                    const kind = event.extendedProps.kind;
                    const colorId = event.extendedProps.colorId;
                    if (typeof jobId === "string") {
                      el.setAttribute("data-testid", `planning-job-${jobId}`);
                      el.dataset.planningJob = jobId;
                    }
                    if (typeof day === "string") el.dataset.planningDay = day;
                    if (typeof kind === "string") el.setAttribute("data-kind", kind);
                    if (typeof colorId === "string") el.setAttribute("data-color", colorId);
                    markDays();
                  }}
                  eventDrop={({ event, oldEvent, revert, jsEvent }) => {
                    saveMove(event, oldEvent, revert, jsEvent);
                  }}
                  eventResize={({ event, oldEvent, revert, jsEvent }) => {
                    saveMove(event, oldEvent, revert, jsEvent);
                  }}
                  viewDidMount={markDays}
                  datesSet={markDays}
                />
              </div>
              {data.board === "buitendienst" && view !== "month" && (
                <FreeCrewRow days={laneDays} assignments={data.assignments} gutter={gutter} />
              )}
            </section>
          </div>
        </div>
        <DragOverlay dropAnimation={null}>
          {dragServiceId && data.serviceQueue?.find((card) => card.id === dragServiceId) ? (
            <ServiceDragPreview card={data.serviceQueue.find((card) => card.id === dragServiceId)!} />
          ) : dragCrewId && planningCrewById(dragCrewId) ? (
            <CrewDragPreview person={planningCrewById(dragCrewId)!} />
          ) : null}
        </DragOverlay>
      </SuppressClick.Provider>
    </DndContext>
  );
}

function ViewButton({
  current,
  id,
  label,
  onShow,
  testId,
}: {
  current: PlanningView;
  id: PlanningView;
  label: string;
  onShow: (view: PlanningView) => void;
  testId?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={current === id}
      data-testid={testId}
      onClick={() => onShow(id)}
      className={cn(
        "min-h-11 flex-1 border-l border-[hsl(214_16%_76%)] px-2 py-2 first:border-l-0 md:min-h-0 md:flex-none md:px-2.5 md:py-1.5 dark:border-[hsl(210_8%_30%)]",
        current === id && "bg-[hsl(210_16%_93%)] font-semibold dark:bg-white/10",
      )}
    >
      {label}
    </button>
  );
}

function EventBody({
  job,
  day,
  assignments,
  manual,
  onRemoveCrew,
  onDelete,
}: {
  job: PlanningJobView;
  day: string;
  assignments: PlanningBoardView["assignments"];
  manual: ManualEdit;
  onRemoveCrew: (id: string) => void;
  onDelete: (jobId: string) => void;
}) {
  return (
    <div className="min-w-0" data-planning-day={day}>
      <BlockText job={job} manual={job.kind === "manual" ? manual : undefined} onDelete={job.kind === "manual" || job.kind === "service" ? onDelete : undefined} />
      <CrewInBlock assignments={assignments} onRemoveCrew={onRemoveCrew} />
    </div>
  );
}

const clockField = "h-7 min-w-0 rounded border border-current/30 bg-white/80 px-1 text-[12px] text-inherit";

function ManualEditor({ job, manual }: { job: PlanningJobView; manual: ManualEdit }) {
  const [start, setStart] = useState(formatPlanningClockInput(job.startMinutes ?? PLANNING_DAY_START));
  const [end, setEnd] = useState(formatPlanningClockInput(job.endMinutes ?? PLANNING_DAY_END));
  const [clockError, setClockError] = useState<string | null>(null);

  function commit() {
    const parsed = parsePlanningClock(start, end);
    if (!parsed) {
      setClockError("Het einde ligt na het begin.");
      return;
    }
    setClockError(null);
    const sameStored = job.startMinutes != null
      && parsed.startMinutes === job.startMinutes
      && parsed.endMinutes === job.endMinutes;
    const stillDefault = job.startMinutes == null
      && parsed.startMinutes === PLANNING_DAY_START
      && parsed.endMinutes === PLANNING_DAY_END;
    if (sameStored || stillDefault) return;
    manual.onClock(job.id, formatPlanningClockInput(parsed.startMinutes), formatPlanningClockInput(parsed.endMinutes));
  }

  const kept = job.assigneeId && !manual.colleagues.some((person) => person.id === job.assigneeId) && job.assigneeName
    ? [{ id: job.assigneeId, name: job.assigneeName }]
    : [];
  const chosen = manual.colleagues.find((person) => person.id === job.assigneeId);

  return (
    <div className="mt-1 space-y-1" onPointerDown={holdClick}>
      <div className="flex flex-wrap items-center gap-1">
        <label className="flex items-center gap-1">
          <span>Begin</span>
          <input
            type="time"
            aria-label="Begin"
            value={start}
            min="06:00"
            max="18:59"
            onChange={(event) => setStart(event.target.value)}
            onBlur={commit}
            className={clockField}
          />
        </label>
        <label className="flex items-center gap-1">
          <span>Einde</span>
          <input
            type="time"
            aria-label="Einde"
            value={end}
            min="06:01"
            max="19:00"
            onChange={(event) => setEnd(event.target.value)}
            onBlur={commit}
            className={clockField}
          />
        </label>
      </div>
      {clockError && <p className="text-[11px]" role="alert">{clockError}</p>}
      <label className="flex items-center gap-1">
        <span
          aria-hidden
          className="inline-block size-2.5 shrink-0 rounded-full border border-current"
          style={{ background: chosen?.color.background ?? (job.assigneeId ? job.color.background : "transparent") }}
        />
        <select
          aria-label="Collega"
          value={job.assigneeId ?? ""}
          onChange={(event) => {
            if (event.target.value) manual.onColleague(job.id, event.target.value);
          }}
          className={cn(clockField, "max-w-full flex-1")}
        >
          {!job.assigneeId && <option value="">Kies een collega</option>}
          {kept.map((person) => (
            <option key={person.id} value={person.id}>{person.name}</option>
          ))}
          {manual.colleagues.map((person) => (
            <option key={person.id} value={person.id}>{person.name}</option>
          ))}
        </select>
      </label>
    </div>
  );
}

function BlockText({
  job,
  manual,
  onDelete,
}: {
  job: PlanningJobView;
  manual?: ManualEdit;
  onDelete?: (jobId: string) => void;
}) {
  const place = planningPlace(job.place, job.address);
  const maps = googleMapsSearchUrl(job.address || place);
  const title = planningBlockTitle(job.kind, job.workDays, job.text);
  const suppressClick = useContext(SuppressClick);
  const full = job.kind === "manual";
  const clip = full ? "whitespace-pre-wrap break-words" : "truncate";
  return (
    <div className="min-w-0 shrink-0">
      {job.projectId && job.projectNumber ? (
        <Link
          href={`/projectleiding/projecten/${job.projectId}`}
          target="_blank"
          rel="noopener noreferrer"
          data-testid={`planning-project-${job.id}`}
          draggable={false}
          className={cn("block underline decoration-current underline-offset-2", clip)}
          onPointerDown={holdClick}
          onClick={(event) => {
            if (suppressClick.current) event.preventDefault();
          }}
        >
          <span className="font-semibold">{job.projectNumber}</span>
          {job.customer ? <span className="mt-0.5 block font-normal">{job.customer}</span> : null}
          {place ? <span className="block font-normal">{place}</span> : null}
        </Link>
      ) : (
        <>
          {job.customer && <div className={clip}>{job.customer}</div>}
          {place && <div className={clip}>{place}</div>}
        </>
      )}
      {maps && (
        <MapsAnchor href={maps} testId={`planning-address-${job.id}`} className={cn("block", clip)}>
          Google Maps
        </MapsAnchor>
      )}
      <div className={clip} data-testid={full ? `planning-text-${job.id}` : undefined}>{title}</div>
      {job.kind === "service" && job.assigneeName && <div className={clip}>{job.assigneeName}</div>}
      {job.kind === "service" && job.dossierHref && (
        <Link
          href={job.dossierHref}
          data-testid={`planning-dossier-${job.id}`}
          draggable={false}
          className={cn("block underline decoration-current underline-offset-2", clip)}
          onPointerDown={holdClick}
          onClick={(event) => {
            if (suppressClick.current) event.preventDefault();
          }}
        >
          Dossier
        </Link>
      )}
      {full && manual && (
        <ManualEditor
          key={`${job.id}:${job.startMinutes ?? ""}:${job.endMinutes ?? ""}`}
          job={job}
          manual={manual}
        />
      )}
      {(job.kind === "manual" || job.kind === "service") && onDelete && (
        <button
          type="button"
          className="mt-0.5 underline"
          onPointerDown={holdClick}
          onClick={() => onDelete(job.id)}
        >
          {job.kind === "service" ? "Terug naar wachtlijst" : "Verwijder"}
        </button>
      )}
    </div>
  );
}

function MapsAnchor({
  href,
  testId,
  className,
  children,
}: {
  href: string;
  testId: string;
  className?: string;
  children: string;
}) {
  const suppressClick = useContext(SuppressClick);
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      draggable={false}
      data-testid={testId}
      className={cn("underline decoration-current underline-offset-2", className)}
      onPointerDown={holdClick}
      onClick={(event) => {
        if (suppressClick.current) event.preventDefault();
      }}
    >
      {children}
    </a>
  );
}

function UnscheduledList({
  board,
  jobs,
  manual,
  onDelete,
}: {
  board: PlanningBoardView["board"];
  jobs: PlanningJobView[];
  manual: ManualEdit;
  onDelete: (jobId: string) => void;
}) {
  return (
    <aside
      className="tilo-frame flex min-h-0 w-full flex-1 basis-0 flex-col overflow-hidden"
      data-testid="planning-unscheduled"
    >
      <h2 className="border-b border-[hsl(215_14%_84%)] px-3 py-2 text-[13px] font-semibold dark:border-[hsl(210_8%_26%)]">Nog te plannen</h2>
      {board === "binnendienst" && <HandItemForm colleagues={manual.colleagues} />}
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2">
        {jobs.length === 0 && <p className="px-1 py-2 text-[13px] text-muted-foreground">Niets te plannen.</p>}
        {jobs.map((job) => (
          <ListJob key={job.id} job={job} manual={manual} onDelete={onDelete} />
        ))}
      </div>
    </aside>
  );
}

function ListJob({ job, manual, onDelete }: { job: PlanningJobView; manual: ManualEdit; onDelete: (jobId: string) => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `drag:${job.id}`,
    data: { type: "job", jobId: job.id },
  });
  return (
    <article
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      role="group"
      data-testid={`planning-job-${job.id}`}
      data-kind={job.kind}
      data-color={job.color.id}
      className={cn("w-full cursor-grab rounded-[2px] border border-l-[3px] px-2 py-2 text-sm leading-snug md:py-1.5 md:text-[12px]", isDragging && "opacity-40")}
      style={{ background: job.color.background, borderColor: job.color.border, color: job.color.color }}
    >
      <BlockText job={job} manual={job.kind === "manual" ? manual : undefined} />
      {job.kind === "manual" && (
        <button type="button" className="mt-1 underline" onPointerDown={holdClick} onClick={() => onDelete(job.id)}>
          Verwijder
        </button>
      )}
    </article>
  );
}

function HandItemForm({ colleagues }: { colleagues: PlanningColleague[] }) {
  const router = useRouter();
  const [appointment, setAppointment] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const [start, setStart] = useState(formatPlanningClockInput(PLANNING_DAY_START));
  const [end, setEnd] = useState(formatPlanningClockInput(PLANNING_DAY_END));
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<PlanningLinkHit[]>([]);
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<PlanningLinkHit | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!open) return;
    let cancel = false;
    const timer = window.setTimeout(() => {
      searchPlanningLinksAction(query).then((next) => {
        if (!cancel) setHits(next);
      }).catch(() => {
        if (!cancel) setHits([]);
      });
    }, 200);
    return () => {
      cancel = true;
      window.clearTimeout(timer);
    };
  }, [open, query]);

  function add() {
    if (!appointment) {
      setError("Kies wat de afspraak is.");
      return;
    }
    if (appointment === PLANNING_FREE_TEXT_CHOICE && !text.trim()) {
      setError("Vul de vrije tekst in.");
      return;
    }
    if (!assigneeId) {
      setError("Kies een collega.");
      return;
    }
    if (!parsePlanningClock(start, end)) {
      setError("Kies een begin en een einde. Het einde ligt na het begin.");
      return;
    }
    startTransition(async () => {
      const result = await createPlanningItemAction({
        appointment,
        text: appointment === PLANNING_FREE_TEXT_CHOICE ? text : "",
        projectId: picked?.kind === "project" ? picked.id : null,
        quoteId: picked?.kind === "quote" ? picked.id : null,
        assigneeId,
        start,
        end,
      });
      if ("error" in result && result.error) {
        setError(result.error);
        return;
      }
      setError(null);
      setAppointment("");
      setAssigneeId("");
      setStart(formatPlanningClockInput(PLANNING_DAY_START));
      setEnd(formatPlanningClockInput(PLANNING_DAY_END));
      setText("");
      setPicked(null);
      setQuery("");
      setHits([]);
      router.refresh();
    });
  }

  return (
    <form
      className="space-y-2 border-b border-[hsl(215_14%_84%)] px-3 py-2 dark:border-[hsl(210_8%_26%)]"
      data-testid="planning-add"
      onSubmit={(event) => {
        event.preventDefault();
        add();
      }}
    >
      <p className="text-[11px] text-muted-foreground">Zelf toevoegen</p>
      <div className="relative">
        <input
          value={query}
          placeholder="Offerte of project"
          aria-label="Offerte of project"
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          className="h-11 w-full rounded-md border border-[hsl(215_16%_76%)] bg-background px-2 text-base outline-none focus:border-[#008080] md:h-8 md:text-[13px] dark:border-[hsl(210_8%_30%)]"
        />
        {open && hits.length > 0 && (
          <ul className="absolute z-10 mt-1 max-h-52 w-full overflow-auto rounded-md border border-[hsl(215_16%_76%)] bg-popover py-1 text-popover-foreground shadow-sm">
            {hits.map((hit) => (
              <li key={`${hit.kind}:${hit.id}`}>
                <button
                  type="button"
                  className="block w-full px-2 py-1 text-left text-[12px] hover:bg-[hsl(183_42%_96%)] dark:hover:bg-white/10"
                  onClick={() => {
                    setPicked(hit);
                    setQuery("");
                    setOpen(false);
                  }}
                >
                  <span className="font-medium">{hit.title}</span>
                  {hit.subtitle && <span className="mt-0.5 block text-muted-foreground">{hit.subtitle}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {picked && (
        <p className="flex items-center justify-between gap-2 text-[12px]">
          <span>{picked.kind === "project" ? "Project" : "Offerte"} {picked.title}</span>
          <button type="button" className="text-muted-foreground underline" onClick={() => setPicked(null)}>
            Weg
          </button>
        </p>
      )}
      <p className="text-[11px] text-muted-foreground">Een project is aangewezen, niet verplicht.</p>
      <select
        id="planning-appointment"
        aria-label="Wat is de afspraak"
        required
        value={appointment}
        onChange={(event) => {
          const next = event.target.value;
          setAppointment(next);
          if (next !== PLANNING_FREE_TEXT_CHOICE) setText("");
        }}
        className="h-11 w-full rounded-md border border-[hsl(215_16%_76%)] bg-background px-2 text-base outline-none focus:border-[#008080] md:h-8 md:text-[13px] dark:border-[hsl(210_8%_30%)]"
      >
        <option value="">Kies de afspraak</option>
        {PLANNING_APPOINTMENT_CHOICES.map((choice) => (
          <option key={choice} value={choice}>{choice}</option>
        ))}
        <option value={PLANNING_FREE_TEXT_CHOICE}>{PLANNING_FREE_TEXT_CHOICE}</option>
      </select>
      {appointment === PLANNING_FREE_TEXT_CHOICE && (
        <textarea
          id="planning-hand-text"
          value={text}
          rows={3}
          onChange={(event) => setText(event.target.value)}
          placeholder="Vrije tekst"
          aria-label="Vrije tekst"
          className="w-full resize-y rounded-md border border-[hsl(215_16%_76%)] bg-background px-2 py-1 text-base outline-none focus:border-[#008080] md:text-[13px] dark:border-[hsl(210_8%_30%)]"
        />
      )}
      <label className="block text-[11px] text-muted-foreground" htmlFor="planning-colleague">
        Collega
      </label>
      <select
        id="planning-colleague"
        aria-label="Collega"
        required
        value={assigneeId}
        onChange={(event) => setAssigneeId(event.target.value)}
        className="h-11 w-full rounded-md border border-[hsl(215_16%_76%)] bg-background px-2 text-base outline-none focus:border-[#008080] md:h-8 md:text-[13px] dark:border-[hsl(210_8%_30%)]"
      >
        <option value="">Kies een collega</option>
        {colleagues.map((person) => (
          <option key={person.id} value={person.id}>{person.name}</option>
        ))}
      </select>
      {colleagues.length === 0 && (
        <p className="text-[11px] text-muted-foreground">Er zijn geen gebruikers om te kiezen.</p>
      )}
      <div className="flex gap-2">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-[11px] text-muted-foreground">
          Begin
          <input
            type="time"
            aria-label="Begin"
            required
            value={start}
            min="06:00"
            max="18:59"
            onChange={(event) => setStart(event.target.value)}
            className="h-11 w-full rounded-md border border-[hsl(215_16%_76%)] bg-background px-2 text-base text-foreground outline-none focus:border-[#008080] md:h-8 md:text-[13px] dark:border-[hsl(210_8%_30%)]"
          />
        </label>
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-[11px] text-muted-foreground">
          Einde
          <input
            type="time"
            aria-label="Einde"
            required
            value={end}
            min="06:01"
            max="19:00"
            onChange={(event) => setEnd(event.target.value)}
            className="h-11 w-full rounded-md border border-[hsl(215_16%_76%)] bg-background px-2 text-base text-foreground outline-none focus:border-[#008080] md:h-8 md:text-[13px] dark:border-[hsl(210_8%_30%)]"
          />
        </label>
      </div>
      {error && <p className="text-[12px] text-destructive" role="alert">{error}</p>}
      <button
        type="submit"
        disabled={pending}
        className="h-11 rounded-md bg-[#008080] px-3 text-base font-medium text-white disabled:opacity-60 md:h-8 md:text-[13px]"
      >
        Toevoegen
      </button>
    </form>
  );
}

function CrewInBlock({
  assignments,
  onRemoveCrew,
}: {
  assignments: PlanningBoardView["assignments"];
  onRemoveCrew: (id: string) => void;
}) {
  const people = assignments.flatMap((item) => {
    const person = planningCrewById(item.resource);
    return person ? [{ item, person }] : [];
  });
  if (people.length === 0) return null;
  return (
    <div className="mt-0.5 flex shrink-0 flex-wrap gap-x-1 gap-y-0.5" data-testid="planning-heads">
      {people.map(({ item, person }) => {
        const fromProject = item.id.startsWith("project-truck:");
        const className = "flex w-9 flex-col items-center text-center";
        const body = (
          <>
            <CrewPortrait person={person} size={20} />
            <span className="line-clamp-2 w-full text-[9px] font-semibold leading-none">{person.name}</span>
          </>
        );
        if (fromProject) {
          return (
            <div key={item.id} data-testid={`planning-assignment-${item.id}`} title={person.name} className={className}>
              {body}
            </div>
          );
        }
        return (
          <button
            key={item.id}
            type="button"
            data-testid={`planning-assignment-${item.id}`}
            title={person.name}
            aria-label={`Haal ${person.name} van deze dag`}
            className={className}
            onPointerDown={holdClick}
            onClick={() => onRemoveCrew(item.id)}
          >
            {body}
          </button>
        );
      })}
    </div>
  );
}

function FreeCrewRow({
  days,
  assignments,
  gutter,
}: {
  days: string[];
  assignments: PlanningBoardView["assignments"];
  gutter: number;
}) {
  return (
    <div
      className="grid max-h-36 shrink-0 overflow-y-auto border-t border-[hsl(214_16%_78%)] bg-[hsl(210_20%_98%)] dark:border-[hsl(210_8%_28%)] dark:bg-[hsl(210_8%_13%)]"
      style={{ gridTemplateColumns: `${gutter}px repeat(${days.length}, minmax(0, 1fr))` }}
      data-testid="planning-free"
    >
      <div className="px-1 py-1 text-[10px] leading-tight text-muted-foreground">Vrij</div>
      {days.map((day) => {
        const free = freePlacersForDay(day, assignments);
        const parts = formatDayParts(day);
        return (
          <div key={day} className="min-w-0 border-l border-[hsl(214_18%_90%)] px-1 py-1 dark:border-[hsl(210_8%_22%)]" data-testid={`planning-free-${day}`}>
            <div className="text-[10px] leading-none text-muted-foreground">{parts.weekday} {parts.day}</div>
            {free.length === 0 ? (
              <p className="mt-1 text-[10px] text-muted-foreground">Niemand vrij</p>
            ) : (
              <div className="mt-1 flex flex-wrap gap-1">
                {free.map((person) => (
                  <CrewToken key={`${day}:${person.id}`} person={person} day={day} />
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function CrewStrip() {
  return (
    <section className="tilo-frame flex min-h-[4.75rem] shrink-0 flex-col gap-1 overflow-hidden px-1.5 py-1.5 md:min-h-0 md:flex-1 md:basis-0" data-testid="planning-crew">
      <p className="shrink-0 text-[11px] leading-snug text-muted-foreground md:text-[10px]">
        Ploeg. Iemand op één dag zetten, zet hem op alle dagen van die werf. Weghalen kan per dag.
      </p>
      <div className="flex min-h-0 flex-1 gap-1 overflow-x-auto md:grid md:grid-cols-4 md:content-start md:gap-x-0.5 md:gap-y-1 md:overflow-y-auto">
        {PLANNING_CREW.map((person) => (
          <CrewToken key={person.id} person={person} />
        ))}
      </div>
    </section>
  );
}

function CrewToken({ person, day }: { person: (typeof PLANNING_CREW)[number]; day?: string }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: day ? `crew:${person.id}:${day}` : `crew:${person.id}`,
    data: { type: "crew", resource: person.id },
  });
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      role="group"
      data-testid={`planning-crew-${person.id}`}
      className={cn("flex w-11 shrink-0 cursor-grab flex-col items-center text-center md:w-auto md:min-w-0", isDragging && "opacity-40")}
    >
      <CrewPortrait person={person} size={26} />
      <div className="line-clamp-2 w-full text-[10px] leading-tight">{person.name}</div>
    </div>
  );
}

function CrewDragPreview({ person }: { person: NonNullable<ReturnType<typeof planningCrewById>> }) {
  return (
    <div className="flex w-12 cursor-grabbing flex-col items-center text-center">
      <CrewPortrait person={person} size={36} />
      <div className="line-clamp-2 w-full rounded bg-white/95 px-0.5 text-[9px] leading-tight text-foreground">{person.name}</div>
    </div>
  );
}
