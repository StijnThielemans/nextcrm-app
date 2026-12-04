"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { CollapsibleBlock } from "@/components/sales/CollapsibleBlock";
import { setProjectOverviewAction } from "@/actions/crm/sales/actions";
import {
  CHECK_IN_MAX,
  PROJECT_NOTE_MAX,
  GLASS_DELIVERIES,
  GLASS_TYPES,
  NOTE_MAX,
  WINDOW_SERIES,
  type GlassDeliveryId,
  type GlassTypeId,
  type WindowSeriesId,
} from "@/lib/sales/project-overview";

const fieldLabel = "text-sm text-muted-foreground md:text-[11px]";
const control =
  "h-11 w-full rounded-md border border-[hsl(215_16%_76%)] bg-transparent px-2 text-base outline-none focus:border-[hsl(var(--tilo))] disabled:opacity-60 md:h-7 md:text-[13px]";
const line = "grid grid-cols-1 gap-0.5 md:grid-cols-[6.75rem_minmax(0,1fr)] md:items-baseline md:gap-2";

function sameSeries(left: readonly WindowSeriesId[], right: readonly WindowSeriesId[]) {
  return left.join("\0") === right.join("\0");
}

export function ProjectSpecFields({
  projectId,
  series,
  glass,
  glassNote,
  glassDelivery,
  measurementDate,
  frameColor,
}: {
  projectId: string;
  series: WindowSeriesId[];
  glass: GlassTypeId | null;
  glassNote: string | null;
  glassDelivery: GlassDeliveryId | null;
  measurementDate: string | null;
  frameColor: string | null;
}) {
  const p = useTranslations("Sales.projectScreen");
  const router = useRouter();
  const [picked, setPicked] = useState(series);
  const [glassType, setGlassType] = useState<GlassTypeId | "">(glass ?? "");
  const [noteText, setNoteText] = useState(glassNote ?? "");
  const [delivery, setDelivery] = useState<GlassDeliveryId | "">(glassDelivery ?? "");
  const [date, setDate] = useState(measurementDate ?? "");
  const [color, setColor] = useState(frameColor ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const initial = { series, glass: glass ?? "", note: glassNote ?? "", delivery: glassDelivery ?? "", date: measurementDate ?? "", color: frameColor ?? "" };
  const latest = useRef(initial);
  const saved = useRef(initial);
  const queue = useRef(Promise.resolve());

  function schedule() {
    const run = queue.current.then(() => persist());
    queue.current = run.then(
      () => undefined,
      () => undefined,
    );
  }

  async function persist() {
    const snapshot = {
      series: [...latest.current.series],
      glass: latest.current.glass,
      note: latest.current.glass === "ANDERE" ? latest.current.note : "",
      delivery: latest.current.delivery,
      date: latest.current.date,
      color: latest.current.color,
    };
    if (
      sameSeries(snapshot.series, saved.current.series) &&
      snapshot.glass === saved.current.glass &&
      snapshot.note === saved.current.note &&
      snapshot.delivery === saved.current.delivery &&
      snapshot.date === saved.current.date &&
      snapshot.color === saved.current.color
    ) {
      return;
    }
    setPending(true);
    const result = await setProjectOverviewAction(projectId, {
      series: snapshot.series,
      glass: snapshot.glass,
      glassNote: snapshot.note,
      glassDelivery: snapshot.delivery,
      measurementDate: snapshot.date,
      frameColor: snapshot.color,
    });
    setPending(false);
    if ("error" in result && result.error) {
      setError(result.error);
      return;
    }
    saved.current = snapshot;
    setError(null);
    router.refresh();
  }

  function toggleSeries(id: WindowSeriesId, on: boolean) {
    const next = on ? [...latest.current.series, id] : latest.current.series.filter((item) => item !== id);
    const ordered = WINDOW_SERIES.map((row) => row.id).filter((item) => next.includes(item));
    latest.current = { ...latest.current, series: ordered };
    setPicked(ordered);
    setError(null);
    schedule();
  }

  return (
    <CollapsibleBlock
      title={p("groupJoinery")}
      testId="project-joinery"
      heading="h3"
      titleClassName="text-xs font-medium"
      className="space-y-2"
    >
      <div className="space-y-1">
      <div className={line} data-field="measurement-date" data-empty={date ? "false" : "true"}>
        <label className={fieldLabel} htmlFor="project-measurement-date">
          {p("measurementDate")}
        </label>
        <input
          id="project-measurement-date"
          data-testid="project-measurement-date"
          type="date"
          value={date}
          disabled={pending}
          onChange={(event) => {
            latest.current = { ...latest.current, date: event.target.value };
            setDate(event.target.value);
            setError(null);
            schedule();
          }}
          className={`${control} max-w-[12rem] tabular-nums`}
        />
      </div>
      <div className={`${line} md:items-start`} data-field="series" data-empty={picked.length === 0 ? "true" : "false"}>
        <div className={fieldLabel} id="project-series-label">
          {p("series")}
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-2" role="group" aria-labelledby="project-series-label" data-testid="project-series">
          {WINDOW_SERIES.map((option) => {
            const checked = picked.includes(option.id);
            return (
              <label key={option.id} className="flex items-center gap-2 text-base md:text-[13px]">
                <input
                  type="checkbox"
                  className="size-5 md:size-3.5"
                  checked={checked}
                  disabled={pending}
                  data-series={option.id}
                  onChange={(event) => toggleSeries(option.id, event.target.checked)}
                />
                {option.label}
              </label>
            );
          })}
        </div>
      </div>
      <div className={line} data-field="frame-color" data-empty={color.trim() ? "false" : "true"}>
        <label className={fieldLabel} htmlFor="project-frame-color">{p("frameColor")}</label>
        <input
          id="project-frame-color"
          data-testid="project-frame-color"
          type="text"
          value={color}
          maxLength={NOTE_MAX}
          disabled={pending}
          onChange={(event) => {
            latest.current = { ...latest.current, color: event.target.value };
            setColor(event.target.value);
            setError(null);
          }}
          onBlur={schedule}
          className={`${control} max-w-sm`}
        />
      </div>
      <div className={line} data-field="glass" data-empty={glassType ? "false" : "true"}>
        <label className={fieldLabel} htmlFor="project-glass">
          {p("glass")}
        </label>
        <select
          id="project-glass"
          data-testid="project-glass"
          value={glassType}
          disabled={pending}
          onChange={(event) => {
            const next = event.target.value as GlassTypeId | "";
            const note = next === "ANDERE" ? latest.current.note : "";
            latest.current = { ...latest.current, glass: next, note };
            setGlassType(next);
            if (next !== "ANDERE") setNoteText("");
            setError(null);
            schedule();
          }}
          className={`${control} max-w-xs`}
        >
          <option value="">—</option>
          {GLASS_TYPES.map((id) => (
            <option key={id} value={id}>
              {p(`glassTypes.${id}`)}
            </option>
          ))}
        </select>
        {glassType === "ANDERE" && (
          <input
            data-testid="project-glass-note"
            type="text"
            value={noteText}
            maxLength={NOTE_MAX}
            disabled={pending}
            aria-label={p("glassNote")}
            onChange={(event) => {
              latest.current = { ...latest.current, note: event.target.value };
              setNoteText(event.target.value);
              setError(null);
            }}
            onBlur={schedule}
            className={`${control} mt-1`}
          />
        )}
      </div>
      <div className={line} data-field="glass-delivery" data-empty={delivery ? "false" : "true"}>
        <label className={fieldLabel} htmlFor="project-glass-delivery">
          {p("glassDelivery")}
        </label>
        <select
          id="project-glass-delivery"
          data-testid="project-glass-delivery"
          value={delivery}
          disabled={pending}
          onChange={(event) => {
            const next = event.target.value as GlassDeliveryId | "";
            latest.current = { ...latest.current, delivery: next };
            setDelivery(next);
            setError(null);
            schedule();
          }}
          className={`${control} max-w-xs`}
        >
          <option value="">—</option>
          {GLASS_DELIVERIES.map((id) => (
            <option key={id} value={id}>
              {id === "WERF" ? p("glassDeliveryWerf") : p("glassDeliveryThielemans")}
            </option>
          ))}
        </select>
      </div>
      {error && (
        <p className="pt-1 text-[12px] text-destructive" role="alert">
          {error}
        </p>
      )}
      </div>
    </CollapsibleBlock>
  );
}

export function ProjectNotesField({ projectId, value }: { projectId: string; value: string | null }) {
  const p = useTranslations("Sales.projectScreen");
  const router = useRouter();
  const [text, setText] = useState(value ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const latest = useRef(value ?? "");
  const saved = useRef(value ?? "");

  async function persist() {
    const next = latest.current;
    if (next.trim() === saved.current.trim()) {
      setText(saved.current);
      latest.current = saved.current;
      setError(null);
      return;
    }
    setPending(true);
    const result = await setProjectOverviewAction(projectId, { projectNotes: next });
    setPending(false);
    if ("error" in result && result.error) {
      setError(result.error);
      return;
    }
    const shown = next.trim();
    saved.current = shown;
    latest.current = shown;
    setText(shown);
    setError(null);
    router.refresh();
  }

  return (
    <CollapsibleBlock
      title={p("remarkProject")}
      heading="h3"
      titleClassName="text-xs font-medium"
      className="space-y-2"
    >
      <div data-field="remark-project" data-empty={text.trim() ? "false" : "true"}>
        <textarea
          id="project-notes"
          data-testid="project-notes"
          value={text}
          maxLength={PROJECT_NOTE_MAX}
          rows={4}
          disabled={pending}
          aria-label={p("remarkProject")}
          onChange={(event) => {
            latest.current = event.target.value;
            setText(event.target.value);
            setError(null);
          }}
          onBlur={() => {
            void persist();
          }}
          className={`${control} h-auto py-1`}
        />
        {error && <p className="mt-1 text-[12px] text-destructive" role="alert">{error}</p>}
      </div>
    </CollapsibleBlock>
  );
}

export function CheckInField({ projectId, value }: { projectId: string; value: string | null }) {
  const p = useTranslations("Sales.projectScreen");
  const router = useRouter();
  const [text, setText] = useState(value ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const latest = useRef(value ?? "");
  const saved = useRef(value ?? "");

  async function persist() {
    const next = latest.current;
    if (next.trim() === saved.current.trim()) {
      setText(saved.current);
      latest.current = saved.current;
      setError(null);
      return;
    }
    setPending(true);
    const result = await setProjectOverviewAction(projectId, { checkIn: next });
    setPending(false);
    if ("error" in result && result.error) {
      setError(result.error);
      return;
    }
    const shown = next.trim();
    saved.current = shown;
    latest.current = shown;
    setText(shown);
    setError(null);
    router.refresh();
  }

  return (
    <div className="grid grid-cols-1 gap-0.5 border-t border-[hsl(215_14%_90%)] py-2 md:grid-cols-[11rem_minmax(0,1fr)] md:items-baseline md:gap-4" data-field="check-in" data-empty={text.trim() ? "false" : "true"}>
      <label className={fieldLabel} htmlFor="project-check-in">
        {p("checkIn")}
      </label>
      <div className="min-w-0">
      <input
        id="project-check-in"
        data-testid="project-check-in"
        type="text"
        value={text}
        maxLength={CHECK_IN_MAX}
        disabled={pending}
        autoComplete="off"
        aria-invalid={error != null}
        onChange={(event) => {
          latest.current = event.target.value;
          setText(event.target.value);
          setError(null);
        }}
        onBlur={() => {
          void persist();
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
        }}
        className={control}
      />
      {error && (
        <p className="mt-1 text-[12px] text-destructive" role="alert">
          {error}
        </p>
      )}
      </div>
    </div>
  );
}
