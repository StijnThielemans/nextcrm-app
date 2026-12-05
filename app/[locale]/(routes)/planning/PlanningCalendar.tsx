"use client";

import { createContext, useContext, useEffect, useRef, useState, useTransition, type MutableRefObject, type PointerEvent as ReactPointerEvent } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { useLocale, useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { holidayLabel, holidayName, holidaysOnDays } from "@/lib/feestdagen/belgie";
import { CrewPortrait } from "./crew-portraits";
import { googleMapsSearchUrl } from "@/lib/sales/maps-link";
import {
  BOARD_TITLE,
  PLANNING_CREW,
  PLANNING_GRID_END,
  PLANNING_GRID_START,
  addDays,
  addMonths,
  firstMondayOfMonth,
  firstOfMonth,
  formatDayLong,
  formatDayParts,
  freePlacersForDay,
  formatMonthTitle,
  formatOutlookDayTitle,
  formatWeekTitle,
  formatWorkWeekTitle,
  layoutPlanningBlocks,
  mondayOf,
  monthGridDays,
  PLANNING_APPOINTMENT_CHOICES,
  PLANNING_DAY_END,
  PLANNING_DAY_START,
  PLANNING_FREE_TEXT_CHOICE,
  PLANNING_LANE_MIN_PX,
  formatPlanningClockInput,
  parsePlanningClock,
  planningBlockTitle,
  planningCrewById,
  planningDayColumns,
  planningClockFromDrop,
  planningDisplaySpan,
  planningDropMinutes,
  planningGridPx,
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

const SuppressClick = createContext<MutableRefObject<boolean>>({ current: false });

type ManualEdit = {
  colleagues: PlanningColleague[];
  onClock: (jobId: string, start: string, end: string) => void;
  onColleague: (jobId: string, assigneeId: string) => void;
};

const HEADER_PX = 52;
const ALLDAY_PX = 32;
const CHROME_PX = HEADER_PX + ALLDAY_PX;
const GRID_MINUTES = PLANNING_GRID_END - PLANNING_GRID_START;

function minutesTopPercent(minutes: number): string {
  return `${((minutes - PLANNING_GRID_START) / GRID_MINUTES) * 100}%`;
}

const preferTarget: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  const type = args.active.data.current?.type;
  if (type === "crew") {
    return hits.filter((hit) => hit.data?.droppableContainer.data.current?.type === "slot");
  }
  if (type === "job" || type === "service") {
    return hits.filter((hit) => {
      const target = hit.data?.droppableContainer.data.current?.type;
      return target === "day" || target === "list";
    });
  }
  return hits;
}

function dragPoint(event: DragEndEvent): { x: number; y: number } | null {
  const start = event.activatorEvent;
  if (!(start instanceof PointerEvent) && !(start instanceof MouseEvent)) return null;
  return { x: start.clientX + event.delta.x, y: start.clientY + event.delta.y };
}

function minutesOnDay(day: string, clientY: number): number | null {
  const grid = document.querySelector<HTMLElement>(`[data-planning-grid="${day}"]`);
  if (!grid) return null;
  const rect = grid.getBoundingClientRect();
  if (rect.height <= 0 || clientY < rect.top || clientY > rect.bottom) return null;
  return planningDropMinutes((clientY - rect.top) / rect.height);
}

function FeestdagStrip({ days }: { days: string[] }) {
  const items = holidaysOnDays(days);
  if (items.length === 0) return null;
  return (
    <div
      data-testid="planning-feestdagen"
      className="shrink-0 border-b border-[hsl(var(--tilo))] bg-[hsl(var(--tilo-wash))] px-2 py-1.5 text-sm font-semibold text-[hsl(var(--tilo-ink))]"
    >
      {items.map((item) => (
        <p key={item.day}>
          {holidayLabel(item.day)} · {item.name}
        </p>
      ))}
    </div>
  );
}

function holdClick(event: ReactPointerEvent) {
  event.stopPropagation();
}

export function PlanningCalendar({ data }: { data: PlanningBoardView }) {
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations("Planning");
  const suppressClick = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [dragCrewId, setDragCrewId] = useState<string | null>(null);
  const [dragJobId, setDragJobId] = useState<string | null>(null);
  const [dragServiceId, setDragServiceId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const view = data.view;
  const [focusDay, setFocusDay] = useState(() => (data.days.includes(data.today) ? data.today : data.weekStart));
  const phoneDayChosen = useRef(false);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  const title = t.has(`board.${data.board}`) ? t(`board.${data.board}`) : BOARD_TITLE[data.board];
  const unscheduled = data.jobs.filter((job) => job.days.length === 0);
  const shownDay = data.days.includes(focusDay) ? focusDay : data.days.includes(data.today) ? data.today : data.weekStart;
  const shownDays = view === "day" ? [shownDay] : view === "workweek" ? workWeekDays(data.weekStart) : data.days;
  const timedSpans = shownDays.map((day) =>
    data.jobs.flatMap((job) => {
      if (!job.days.includes(day)) return [];
      const span = planningDisplaySpan(job);
      if (span.allDay) return [];
      return [{ id: job.id, start: span.start, end: span.end }];
    }),
  );
  const maxColumns = timedSpans.reduce((max, day) => Math.max(max, planningDayColumns(day)), 1);
  const dayTrack = `max(var(--planning-day, 0px), ${maxColumns * PLANNING_LANE_MIN_PX}px)`;
  const columnTemplate = `3.25rem repeat(${shownDays.length}, minmax(${dayTrack}, 1fr))`;
  const gridPx = planningGridPx();
  const range = view === "day"
    ? formatOutlookDayTitle(shownDay, locale)
    : view === "workweek"
      ? formatWorkWeekTitle(data.weekStart, locale)
      : view === "month"
        ? formatMonthTitle(data.weekStart, locale)
        : formatWeekTitle(data.weekStart, locale);

  const basePath = data.basePath ?? `/planning/${data.board}`;

  function href(week: string, nextView: PlanningView = view) {
    const params = new URLSearchParams();
    params.set("week", week);
    if (nextView !== "week") params.set("view", nextView);
    return `${basePath}?${params.toString()}`;
  }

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
    setDragJobId(current?.type === "job" && typeof current.jobId === "string" ? current.jobId : null);
    setDragServiceId(current?.type === "service" && typeof current.interventionId === "string" ? current.interventionId : null);
  }

  function onDragEnd(event: DragEndEvent) {
    const activeType = event.active.data.current?.type;
    const over = event.over?.data.current;
    const point = dragPoint(event);
    const jobsById = new Map(data.jobs.map((job) => [job.id, job]));
    setDragCrewId(null);
    setDragJobId(null);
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
      if (over?.type !== "day" || typeof over.day !== "string" || !point || typeof interventionId !== "string") {
        setError("Sleep de kaart op een uur. Ze blijft op de wachtlijst.");
        return;
      }
      const startMinutes = minutesOnDay(over.day, point.y);
      if (startMinutes == null) {
        setError("Sleep de kaart op een uur. Ze blijft op de wachtlijst.");
        return;
      }
      setError(null);
      run(() => scheduleServiceAction({ interventionId, technicianId, day: over.day, startMinutes }));
      return;
    }
    if (!over) return;
    if (activeType === "job" && typeof event.active.data.current?.jobId === "string") {
      const jobId = event.active.data.current.jobId;
      const job = jobsById.get(jobId);
      if (over.type === "list") {
        run(() => job?.kind === "service" ? returnServiceToQueueAction(jobId) : placePlanningJobAction(jobId, null));
        return;
      }
      if (over.type === "day" && typeof over.day === "string") {
        const startMinutes = point ? minutesOnDay(over.day, point.y) : null;
        if (job?.kind === "service") {
          const technicianId = job.assigneeId;
          if (!technicianId || startMinutes == null) {
            setError("Sleep de afspraak op een uur.");
            return;
          }
          const interventionId = jobId.startsWith("service:") ? jobId.slice("service:".length) : jobId;
          run(() => scheduleServiceAction({
            interventionId,
            technicianId,
            day: over.day,
            startMinutes,
          }));
          return;
        }
        if ((job?.kind === "manual") && startMinutes != null) {
          const clock = planningClockFromDrop(startMinutes, job.startMinutes, job.endMinutes);
          if (!clock) {
            run(() => placePlanningJobAction(jobId, over.day));
            return;
          }
          run(async () => {
            const placed = await placePlanningJobAction(jobId, over.day);
            if (placed && "error" in placed && placed.error) return placed;
            const saved = await setPlanningItemClockAction(
              jobId,
              formatPlanningClockInput(clock.startMinutes),
              formatPlanningClockInput(clock.endMinutes),
            );
            if (saved && "error" in saved && saved.error) return saved;
            return placed;
          });
          return;
        }
        run(() => placePlanningJobAction(jobId, over.day));
      }
    }
    if (activeType === "crew" && over.type === "slot" && typeof over.day === "string" && typeof over.jobId === "string") {
      const resource = event.active.data.current?.resource;
      if (typeof resource === "string") {
        run(() => assignPlanningCrewAction({ resource, jobId: over.jobId, day: over.day }));
      }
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

  return (
    <DndContext
      id={`planning-${data.board}`}
      sensors={sensors}
      collisionDetection={preferTarget}
      onDragStart={onDragStart}
      onDragCancel={() => {
        suppressClick.current = false;
        setDragCrewId(null);
        setDragJobId(null);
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
                {t("today")}
              </button>
              <button
                type="button"
                aria-label={t("previous")}
                onClick={() => shift(-1)}
                className="grid size-11 place-items-center rounded border border-[hsl(214_16%_76%)] bg-white hover:bg-[hsl(210_16%_96%)] md:size-8 dark:border-[hsl(210_8%_30%)] dark:bg-[hsl(210_8%_14%)] dark:hover:bg-[hsl(210_8%_18%)]"
              >
                <ChevronLeft className="size-4" />
              </button>
              <button
                type="button"
                aria-label={t("next")}
                onClick={() => shift(1)}
                className="grid size-11 place-items-center rounded border border-[hsl(214_16%_76%)] bg-white hover:bg-[hsl(210_16%_96%)] md:size-8 dark:border-[hsl(210_8%_30%)] dark:bg-[hsl(210_8%_14%)] dark:hover:bg-[hsl(210_8%_18%)]"
              >
                <ChevronRight className="size-4" />
              </button>
              <span className="px-2 text-base font-semibold tracking-tight md:text-[18px]" data-testid="planning-week">
                {range}
              </span>
              <div className="flex w-full flex-wrap items-center rounded border border-[hsl(214_16%_76%)] bg-white text-sm md:ml-auto md:w-auto md:flex-nowrap md:text-[13px] dark:border-[hsl(210_8%_30%)] dark:bg-[hsl(210_8%_14%)]">
                <CalendarDays className="ml-2 size-4 text-muted-foreground" aria-hidden />
                <ViewButton current={view} id="day" label={t("day")} onShow={showView} />
                <ViewButton current={view} id="workweek" label={t("workWeek")} onShow={showView} testId="planning-view-workweek" />
                <ViewButton current={view} id="week" label={t("week")} onShow={showView} testId="planning-view-week" />
                <ViewButton current={view} id="month" label={t("month")} onShow={showView} testId="planning-view-month" />
              </div>
            </div>
          </header>
          {error && (
            <p className="shrink-0 rounded-md border border-destructive/40 bg-background px-3 py-2 text-[13px] text-destructive" role="alert">
              {error}
            </p>
          )}
          {data.google.ready ? <PlanningGoogleStatus google={data.google} /> : null}
          <FeestdagStrip days={view === "month" ? monthGridDays(data.weekStart) : shownDays} />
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
              {view === "month" ? (
                <div className="min-w-0 max-w-full overflow-x-auto">
                <MonthGrid
                  anchor={data.weekStart}
                  today={data.today}
                  jobs={data.jobs}
                  assignments={data.assignments}
                  manual={manual}
                  onDelete={(jobId) => run(() => jobId.startsWith("service:") ? returnServiceToQueueAction(jobId) : deletePlanningItemAction(jobId))}
                />
                </div>
              ) : (
                <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-auto overflow-y-hidden" data-testid="planning-scroll">
                  <div
                    className="flex h-full min-h-0 flex-col"
                    style={{
                      width: shownDays.length > 1
                        ? `max(100%, calc(3.25rem + ${dayTrack} * ${shownDays.length}))`
                        : "100%",
                    }}
                  >
                    <div className="min-h-0 flex-1 overflow-y-auto">
                      <div
                        className="grid w-full shrink-0"
                        style={{
                          height: CHROME_PX + gridPx,
                          gridTemplateColumns: columnTemplate,
                        }}
                      >
                        <TimeGutter gridPx={gridPx} />
                        {shownDays.map((day, index) => (
                          <DayColumn
                            key={day}
                            day={day}
                            today={data.today}
                            jobs={data.jobs.filter((job) => job.days.includes(day))}
                            spans={timedSpans[index] ?? []}
                            gridPx={gridPx}
                            assignments={data.assignments}
                            manual={manual}
                            onRemoveCrew={(id) => run(() => removePlanningCrewAction(id))}
                            onDelete={(jobId) => run(() => jobId.startsWith("service:") ? returnServiceToQueueAction(jobId) : deletePlanningItemAction(jobId))}
                          />
                        ))}
                      </div>
                    </div>
                    {data.board === "buitendienst" && (
                      <FreeCrewRow days={shownDays} assignments={data.assignments} columns={columnTemplate} />
                    )}
                  </div>
                </div>
              )}
            </section>
          </div>
        </div>
        <DragOverlay dropAnimation={null}>
          {dragServiceId && data.serviceQueue?.find((card) => card.id === dragServiceId) ? (
            <ServiceDragPreview card={data.serviceQueue.find((card) => card.id === dragServiceId)!} />
          ) : dragJobId && data.jobs.find((job) => job.id === dragJobId) ? (
            <JobDragPreview job={data.jobs.find((job) => job.id === dragJobId)!} />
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

function MonthGrid({
  anchor,
  today,
  jobs,
  assignments,
  manual,
  onDelete,
}: {
  anchor: string;
  today: string;
  jobs: PlanningJobView[];
  assignments: PlanningBoardView["assignments"];
  manual: ManualEdit;
  onDelete: (jobId: string) => void;
}) {
  const locale = useLocale();
  const days = monthGridDays(anchor);
  const month = anchor.slice(0, 7);
  const weeks = days.length / 7;
  const headers = weekHeader(days, locale);
  return (
    <div className="flex h-full min-h-0 flex-1 flex-col" data-testid="planning-month">
      <div className="grid shrink-0 grid-cols-7 border-b border-[hsl(214_18%_84%)] dark:border-[hsl(210_8%_28%)]">
        {headers.map((label) => (
          <div key={label} className="truncate px-0.5 py-1 text-center text-xs text-muted-foreground">
            {label}
          </div>
        ))}
      </div>
      <div
        className="grid min-h-0 flex-1 grid-cols-7"
        style={{ gridTemplateRows: `repeat(${weeks}, minmax(0, 1fr))` }}
      >
        {days.map((day) => (
          <MonthCell
            key={day}
            day={day}
            today={today}
            outside={day.slice(0, 7) !== month}
            jobs={jobs.filter((job) => job.days.includes(day))}
            assignments={assignments}
            manual={manual}
            onDelete={onDelete}
          />
        ))}
      </div>
    </div>
  );
}

function weekHeader(days: string[], locale?: string): string[] {
  return days.slice(0, 7).map((day) => formatDayParts(day, locale).weekday);
}

function MonthCell({
  day,
  today,
  outside,
  jobs,
  assignments,
  manual,
  onDelete,
}: {
  day: string;
  today: string;
  outside: boolean;
  jobs: PlanningJobView[];
  assignments: PlanningBoardView["assignments"];
  manual: ManualEdit;
  onDelete: (jobId: string) => void;
}) {
  const locale = useLocale();
  const { setNodeRef, isOver } = useDroppable({ id: `day:${day}`, data: { type: "day", day } });
  const weekend = weekdayIndex(day) === 0 || weekdayIndex(day) === 6;
  const isToday = day === today;
  const feestdag = holidayName(day);
  return (
    <div
      ref={setNodeRef}
      data-testid={`planning-day-${day}`}
      data-today={isToday ? "true" : "false"}
      data-outside={outside ? "true" : "false"}
      className={cn(
        "flex min-h-0 flex-col gap-0.5 overflow-hidden border-b border-l border-[hsl(214_18%_84%)] p-0.5 dark:border-[hsl(210_8%_28%)]",
        weekend || outside ? "bg-[hsl(210_16%_94%)] dark:bg-[hsl(210_8%_15%)]" : "bg-white dark:bg-[hsl(210_8%_11%)]",
        isOver && "bg-[hsl(var(--tilo-wash))]",
      )}
    >
      <div
        className={cn(
          "flex size-6 shrink-0 items-center justify-center text-sm leading-none md:size-5 md:text-[11px]",
          isToday && "rounded-full bg-[#107c10] font-semibold text-white",
          !isToday && outside && "text-muted-foreground",
        )}
      >
        {formatDayLong(day, locale).day}
      </div>
      {feestdag ? (
        <p data-testid={`planning-feestdag-${day}`} className="truncate text-[10px] font-semibold leading-tight text-[hsl(var(--tilo-ink))]">
          {feestdag}
        </p>
      ) : null}
      <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto">
        {jobs.map((job) => (
          <MonthChip
            key={job.id}
            job={job}
            day={day}
            assignments={assignments.filter((item) => item.jobId === job.id && item.day === day)}
            manual={manual}
            onDelete={onDelete}
          />
        ))}
      </div>
    </div>
  );
}

function MonthChip({
  job,
  day,
  assignments,
  manual,
  onDelete,
}: {
  job: PlanningJobView;
  day: string;
  assignments: PlanningBoardView["assignments"];
  manual: ManualEdit;
  onDelete: (jobId: string) => void;
}) {
  const drag = useDraggable({
    id: `drag:${job.id}:${day}`,
    data: { type: "job", jobId: job.id },
  });
  const drop = useDroppable({
    id: `slot:${job.id}:${day}`,
    data: { type: "slot", jobId: job.id, day },
  });
  const suppressClick = useContext(SuppressClick);
  const label = job.projectNumber ?? planningBlockTitle(job.kind, job.workDays, job.text);
  const names = assignments.flatMap((item) => {
    const person = planningCrewById(item.resource);
    return person ? [person.name] : [];
  });
  const caption = [planningBlockTitle(job.kind, job.workDays, job.text), ...names].filter(Boolean).join(" · ");
  return (
    <article
      ref={(node) => {
        drag.setNodeRef(node);
        drop.setNodeRef(node);
      }}
      {...drag.listeners}
      {...drag.attributes}
      title={caption}
      data-testid={`planning-job-${job.id}`}
      data-kind={job.kind}
      data-color={job.color.id}
      className={cn(
        job.kind === "manual" ? "whitespace-pre-wrap break-words" : "truncate",
        "rounded-[2px] border border-l-[3px] px-1 text-[13px] leading-5 md:text-[10px] md:leading-4",
        drag.isDragging && "opacity-40",
        drop.isOver && "ring-2 ring-[#008080]",
      )}
      style={{ background: job.color.background, borderColor: job.color.border, color: job.color.color }}
    >
      {job.projectId && job.projectNumber ? (
        <Link
          href={`/projectleiding/projecten/${job.projectId}`}
          draggable={false}
          className="font-semibold underline decoration-current underline-offset-2"
          onClick={(event) => {
            if (suppressClick.current) event.preventDefault();
          }}
        >
          {label}
        </Link>
      ) : (
        <span>{label}</span>
      )}
      {job.kind === "manual" && (
        <ManualEditor
          key={`${job.id}:${job.startMinutes ?? ""}:${job.endMinutes ?? ""}`}
          job={job}
          manual={manual}
        />
      )}
      {(job.kind === "manual" || job.kind === "service") && (
        <button type="button" className="ml-1 underline" onPointerDown={holdClick} onClick={() => onDelete(job.id)}>
          {job.kind === "service" ? "Terug" : "Verwijder"}
        </button>
      )}
    </article>
  );
}

function TimeGutter({ gridPx }: { gridPx: number }) {
  const hours: number[] = [];
  for (let hour = PLANNING_GRID_START / 60; hour <= PLANNING_GRID_END / 60; hour += 1) hours.push(hour);
  return (
    <div className="sticky left-0 z-20 flex h-full min-h-0 flex-col bg-white dark:bg-[hsl(210_8%_11%)]" data-testid="planning-time">
      <div
        className="shrink-0 border-b border-[hsl(214_18%_84%)] bg-white dark:border-[hsl(210_8%_28%)] dark:bg-[hsl(210_8%_11%)]"
        style={{ height: CHROME_PX }}
      />
      <div className="relative shrink-0 border-b border-[hsl(214_18%_84%)] dark:border-[hsl(210_8%_28%)]" style={{ height: gridPx }}>
        {hours.map((hour) => {
          const atEnd = hour === PLANNING_GRID_END / 60;
          return (
            <div
              key={hour}
              className="absolute right-1 text-[13px] leading-none text-muted-foreground"
              style={{
                top: minutesTopPercent(hour * 60),
                transform: atEnd ? "translateY(-100%)" : "translateY(-50%)",
              }}
            >
              {formatPlanningClockInput(hour * 60)}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function DayColumn({
  day,
  today,
  jobs,
  spans,
  gridPx,
  assignments,
  manual,
  onRemoveCrew,
  onDelete,
}: {
  day: string;
  today: string;
  jobs: PlanningJobView[];
  spans: { id: string; start: number; end: number }[];
  gridPx: number;
  assignments: PlanningBoardView["assignments"];
  manual: ManualEdit;
  onRemoveCrew: (id: string) => void;
  onDelete: (jobId: string) => void;
}) {
  const locale = useLocale();
  const { setNodeRef, isOver } = useDroppable({ id: `day:${day}`, data: { type: "day", day } });
  const parts = formatDayLong(day, locale);
  const weekend = weekdayIndex(day) === 0 || weekdayIndex(day) === 6;
  const isToday = day === today;
  const allDay = jobs.filter((job) => planningDisplaySpan(job).allDay);
  const feestdag = holidayName(day);
  const timed = jobs.filter((job) => !planningDisplaySpan(job).allDay);
  const boxes = new Map(layoutPlanningBlocks(spans).map((box) => [box.id, box]));
  const paper = weekend
    ? "bg-[hsl(210_16%_94%)] dark:bg-[hsl(210_8%_15%)]"
    : "bg-white dark:bg-[hsl(210_8%_11%)]";

  return (
    <div
      ref={setNodeRef}
      data-testid={`planning-day-${day}`}
      data-today={isToday ? "true" : "false"}
      className={cn(
        "relative flex h-full min-h-0 flex-col border-l border-[hsl(214_18%_84%)] dark:border-[hsl(210_8%_28%)]",
        paper,
        isOver && "bg-[hsl(var(--tilo-wash))]",
      )}
    >
      {isToday && <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 z-30 w-[3px] bg-[#107c10]" />}
      <div className={cn("shrink-0 border-b border-[hsl(214_18%_84%)] dark:border-[hsl(210_8%_28%)]", paper)}>
        <div className="flex flex-col justify-center px-2" style={{ height: HEADER_PX }}>
          <div className={cn("text-sm leading-none", isToday ? "font-semibold text-[#107c10]" : "text-muted-foreground")}>
            {parts.weekday}
          </div>
          <div
            className={cn(
              "mt-1 flex size-7 items-center justify-center self-start text-[18px] leading-none",
              isToday ? "rounded-full bg-[#107c10] font-semibold text-white" : "font-medium",
            )}
          >
            {parts.day}
          </div>
        </div>
        <div
          className="flex items-center gap-1 overflow-hidden border-t border-[hsl(214_18%_90%)] px-1 dark:border-[hsl(210_8%_22%)]"
          style={{ height: ALLDAY_PX }}
          data-testid={`planning-allday-${day}`}
        >
          {feestdag ? (
            <span data-testid={`planning-feestdag-${day}`} className="truncate text-xs font-semibold text-[hsl(var(--tilo-ink))]">
              {feestdag}
            </span>
          ) : null}
          {allDay.map((job) => (
            <span
              key={job.id}
              className={cn(
                "max-w-full rounded-[2px] border px-1 text-[13px] leading-5",
                job.kind === "manual" ? "whitespace-pre-wrap break-words" : "truncate",
              )}
              style={{ background: job.color.background, borderColor: job.color.border, color: job.color.color }}
            >
              {planningBlockTitle(job.kind, job.workDays, job.text)}
            </span>
          ))}
        </div>
      </div>
      <div
        className="relative shrink-0 overflow-visible border-b border-[hsl(214_18%_84%)] dark:border-[hsl(210_8%_28%)]"
        style={{ height: gridPx }}
        data-planning-grid={day}
      >
        <HourLines />
        {timed.map((job) => (
          <TimeBlock
            key={job.id}
            job={job}
            day={day}
            box={boxes.get(job.id) ?? { top: (8 * 60 - PLANNING_GRID_START) / (PLANNING_GRID_END - PLANNING_GRID_START), height: (8 * 60) / (PLANNING_GRID_END - PLANNING_GRID_START), left: 0, width: 1 }}
            assignments={assignments.filter((item) => item.jobId === job.id && item.day === day)}
            manual={manual}
            onRemoveCrew={onRemoveCrew}
            onDelete={onDelete}
          />
        ))}
      </div>
    </div>
  );
}

function HourLines() {
  const lines = [];
  const first = PLANNING_GRID_START / 60;
  const last = PLANNING_GRID_END / 60;
  for (let hour = first; hour < last; hour += 1) {
    const hourTop = minutesTopPercent(hour * 60);
    if (hour > first) {
      lines.push(
        <div
          key={`h-${hour}`}
          className="pointer-events-none absolute inset-x-0 border-t border-[hsl(214_18%_84%)] dark:border-[hsl(210_8%_28%)]"
          style={{ top: hourTop }}
        />,
      );
    }
    lines.push(
      <div
        key={`m-${hour}`}
        className="pointer-events-none absolute inset-x-0 border-t border-[hsl(214_20%_92%)] dark:border-[hsl(210_8%_18%)]"
        style={{ top: minutesTopPercent(hour * 60 + 30) }}
      />,
    );
  }
  return <>{lines}</>;
}

function TimeBlock({
  job,
  day,
  box,
  assignments,
  manual,
  onRemoveCrew,
  onDelete,
}: {
  job: PlanningJobView;
  day: string;
  box: { top: number; height: number; left: number; width: number };
  assignments: PlanningBoardView["assignments"];
  manual: ManualEdit;
  onRemoveCrew: (id: string) => void;
  onDelete: (jobId: string) => void;
}) {
  const drag = useDraggable({
    id: `drag:${job.id}:${day}`,
    data: { type: "job", jobId: job.id },
  });
  const drop = useDroppable({
    id: `slot:${job.id}:${day}`,
    data: { type: "slot", jobId: job.id, day },
  });
  const place = planningPlace(job.place, job.address);
  const caption = [job.projectNumber, job.customer, place, planningBlockTitle(job.kind, job.workDays, job.text)]
    .filter((line): line is string => Boolean(line))
    .join("\n");
  const openText = job.kind === "manual";
  return (
    <article
      ref={(node) => {
        drag.setNodeRef(node);
        drop.setNodeRef(node);
      }}
      {...drag.listeners}
      {...drag.attributes}
      role="group"
      title={caption}
      data-testid={`planning-job-${job.id}`}
      data-kind={job.kind}
      data-color={job.color.id}
      className={cn(
        "absolute flex cursor-grab flex-col rounded-[2px] border border-l-[3px] px-1 py-0.5 text-[11px] leading-[13px]",
        openText ? "z-20 overflow-visible" : "z-10 overflow-hidden",
        drag.isDragging && "opacity-40",
        drop.isOver && "ring-2 ring-[#008080]",
      )}
      style={{
        top: `${box.top * 100}%`,
        height: openText ? "auto" : `${box.height * 100}%`,
        minHeight: openText ? `${box.height * 100}%` : undefined,
        left: `calc(${box.left * 100}% + 1px)`,
        width: `calc(${box.width * 100}% - 3px)`,
        background: job.color.background,
        borderColor: job.color.border,
        color: job.color.color,
      }}
    >
      <div className="font-semibold tabular-nums" data-testid={`planning-clock-${job.id}`}>
        {formatPlanningClockInput(planningDisplaySpan(job).start)}–{formatPlanningClockInput(planningDisplaySpan(job).end)}
      </div>
      <BlockText job={job} manual={manual} onDelete={onDelete} />
      <CrewInBlock assignments={assignments} onRemoveCrew={onRemoveCrew} />
    </article>
  );
}

const clockField = "h-7 min-w-0 rounded border border-current/30 bg-white/80 px-1 text-[12px] text-inherit";

function ManualEditor({ job, manual }: { job: PlanningJobView; manual: ManualEdit }) {
  const t = useTranslations("Planning");
  const [start, setStart] = useState(formatPlanningClockInput(job.startMinutes ?? PLANNING_DAY_START));
  const [end, setEnd] = useState(formatPlanningClockInput(job.endMinutes ?? PLANNING_DAY_END));
  const [clockError, setClockError] = useState<string | null>(null);

  function commit() {
    const parsed = parsePlanningClock(start, end);
    if (!parsed) {
      setClockError(t("endAfterStart"));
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
    <div className="mt-1 space-y-1">
      <div className="flex flex-wrap items-center gap-1">
        <label className="flex items-center gap-1">
          <span>{t("start")}</span>
          <input
            type="time"
            aria-label={t("start")}
            value={start}
            min="06:00"
            max="18:59"
            onChange={(event) => setStart(event.target.value)}
            onBlur={commit}
            onPointerDown={holdClick}
            className={clockField}
          />
        </label>
        <label className="flex items-center gap-1">
          <span>{t("end")}</span>
          <input
            type="time"
            aria-label={t("end")}
            value={end}
            min="06:01"
            max="19:00"
            onChange={(event) => setEnd(event.target.value)}
            onBlur={commit}
            onPointerDown={holdClick}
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
          aria-label={t("colleague")}
          value={job.assigneeId ?? ""}
          onChange={(event) => {
            if (event.target.value) manual.onColleague(job.id, event.target.value);
          }}
          onPointerDown={holdClick}
          className={cn(clockField, "max-w-full flex-1")}
        >
          {!job.assigneeId && <option value="">{t("pickColleague")}</option>}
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
  wrap = false,
  manual,
  onDelete,
}: {
  job: PlanningJobView;
  wrap?: boolean;
  manual?: ManualEdit;
  onDelete?: (jobId: string) => void;
}) {
  const place = planningPlace(job.place, job.address);
  const maps = googleMapsSearchUrl(job.address || place);
  const title = planningBlockTitle(job.kind, job.workDays, job.text);
  const suppressClick = useContext(SuppressClick);
  const full = job.kind === "manual";
  const clip = full ? "whitespace-pre-wrap break-words" : (wrap ? "whitespace-normal break-normal" : "truncate");
  return (
    <div className="min-w-0 shrink-0">
      {job.projectId && job.projectNumber && (
        <Link
          href={`/projectleiding/projecten/${job.projectId}`}
          target="_blank"
          rel="noopener noreferrer"
          data-testid={`planning-project-${job.id}`}
          draggable={false}
          className={cn("block font-semibold underline decoration-current underline-offset-2", clip)}
          onClick={(event) => {
            if (suppressClick.current) event.preventDefault();
          }}
        >
          {job.projectNumber}
        </Link>
      )}
      {job.customer && <div className={clip}>{job.customer}</div>}
      {place && <div className={clip}>{place}</div>}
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
  const t = useTranslations("Planning");
  const { setNodeRef, isOver } = useDroppable({ id: "unscheduled", data: { type: "list" } });
  return (
    <aside
      ref={setNodeRef}
      className={cn(
        "tilo-frame flex min-h-0 w-full flex-1 basis-0 flex-col overflow-hidden",
        isOver && "outline outline-2 outline-[#008080]",
      )}
      data-testid="planning-unscheduled"
    >
      <h2 className="border-b border-[hsl(215_14%_84%)] px-3 py-2 text-[13px] font-semibold dark:border-[hsl(210_8%_26%)]">{t("unscheduled")}</h2>
      {board === "binnendienst" && <HandItemForm colleagues={manual.colleagues} />}
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2">
        {jobs.length === 0 && <p className="px-1 py-2 text-[13px] text-muted-foreground">{t("nothingToPlan")}</p>}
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
  const t = useTranslations("Planning");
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
      <p className="text-[11px] text-muted-foreground">{t("addOwn")}</p>
      <div className="relative">
        <input
          value={query}
          placeholder="Offerte of project"
          aria-label={t("quoteOrProject")}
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
                  className="block w-full px-2 py-1 text-left text-[12px] hover:bg-[hsl(var(--tilo-wash))] dark:hover:bg-white/10"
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
      <p className="text-[11px] text-muted-foreground">{t("projectOptional")}</p>
      <select
        id="planning-appointment"
        aria-label={t("whatAppointment")}
        required
        value={appointment}
        onChange={(event) => {
          const next = event.target.value;
          setAppointment(next);
          if (next !== PLANNING_FREE_TEXT_CHOICE) setText("");
        }}
        className="h-11 w-full rounded-md border border-[hsl(215_16%_76%)] bg-background px-2 text-base outline-none focus:border-[#008080] md:h-8 md:text-[13px] dark:border-[hsl(210_8%_30%)]"
      >
        <option value="">{t("pickAppointment")}</option>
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
          aria-label={t("freeText")}
          className="w-full resize-y rounded-md border border-[hsl(215_16%_76%)] bg-background px-2 py-1 text-base outline-none focus:border-[#008080] md:text-[13px] dark:border-[hsl(210_8%_30%)]"
        />
      )}
      <label className="block text-[11px] text-muted-foreground" htmlFor="planning-colleague">
        Collega
      </label>
      <select
        id="planning-colleague"
        aria-label={t("colleague")}
        required
        value={assigneeId}
        onChange={(event) => setAssigneeId(event.target.value)}
        className="h-11 w-full rounded-md border border-[hsl(215_16%_76%)] bg-background px-2 text-base outline-none focus:border-[#008080] md:h-8 md:text-[13px] dark:border-[hsl(210_8%_30%)]"
      >
        <option value="">{t("pickColleague")}</option>
        {colleagues.map((person) => (
          <option key={person.id} value={person.id}>{person.name}</option>
        ))}
      </select>
      {colleagues.length === 0 && (
        <p className="text-[11px] text-muted-foreground">{t("noUsers")}</p>
      )}
      <div className="flex gap-2">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-[11px] text-muted-foreground">
          Begin
          <input
            type="time"
            aria-label={t("start")}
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
            aria-label={t("end")}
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
  columns,
}: {
  days: string[];
  assignments: PlanningBoardView["assignments"];
  columns: string;
}) {
  const locale = useLocale();
  const t = useTranslations("Planning");
  return (
    <div
      className="grid max-h-36 shrink-0 overflow-y-auto border-t border-[hsl(214_16%_78%)] bg-[hsl(210_20%_98%)] dark:border-[hsl(210_8%_28%)] dark:bg-[hsl(210_8%_13%)]"
      style={{ gridTemplateColumns: columns }}
      data-testid="planning-free"
    >
      <div className="px-1 py-1 text-[10px] leading-tight text-muted-foreground">{t("free")}</div>
      {days.map((day) => {
        const free = freePlacersForDay(day, assignments);
        const parts = formatDayParts(day, locale);
        return (
          <div key={day} className="min-w-0 border-l border-[hsl(214_18%_90%)] px-1 py-1 dark:border-[hsl(210_8%_22%)]" data-testid={`planning-free-${day}`}>
            <div className="text-[10px] leading-none text-muted-foreground">{parts.weekday} {parts.day}</div>
            {free.length === 0 ? (
              <p className="mt-1 text-[10px] text-muted-foreground">{t("nobodyFree")}</p>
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

function JobDragPreview({ job }: { job: PlanningJobView }) {
  const span = planningDisplaySpan(job);
  const place = planningPlace(job.place, job.address);
  return (
    <div
      className="w-44 rounded-[2px] border border-l-[3px] px-2 py-1 text-[12px] leading-snug shadow-md"
      style={{ background: job.color.background, borderColor: job.color.border, color: job.color.color }}
    >
      <div className="font-semibold tabular-nums">
        {formatPlanningClockInput(span.start)}–{formatPlanningClockInput(span.end)}
      </div>
      <div className="truncate font-semibold">{job.projectNumber ?? planningBlockTitle(job.kind, job.workDays, job.text)}</div>
      {job.customer && <div className="truncate">{job.customer}</div>}
      {place && <div className="truncate">{place}</div>}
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

