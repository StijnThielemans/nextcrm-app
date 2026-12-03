"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { setProjectOverviewAction } from "@/actions/crm/sales/actions";
import {
  CHECK_IN_MAX,
  GLASS_TYPES,
  WINDOW_SERIES,
  type GlassTypeId,
  type WindowSeriesId,
} from "@/lib/sales/project-overview";

const fieldLabel = "text-sm leading-snug text-muted-foreground md:text-[11px] md:leading-tight";
const control =
  "mt-1 h-11 w-full rounded-md border border-[hsl(215_16%_76%)] bg-transparent px-2 text-base outline-none focus:border-[hsl(var(--tilo))] disabled:opacity-60 md:h-7 md:text-[13px]";

function sameSeries(left: readonly WindowSeriesId[], right: readonly WindowSeriesId[]) {
  return left.join("\0") === right.join("\0");
}

export function ProjectSpecFields({
  projectId,
  series,
  glass,
  measurementDate,
}: {
  projectId: string;
  series: WindowSeriesId[];
  glass: GlassTypeId | null;
  measurementDate: string | null;
}) {
  const p = useTranslations("Sales.projectScreen");
  const router = useRouter();
  const [picked, setPicked] = useState(series);
  const [glassType, setGlassType] = useState<GlassTypeId | "">(glass ?? "");
  const [date, setDate] = useState(measurementDate ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const latest = useRef({ series, glass: glass ?? "", date: measurementDate ?? "" });
  const saved = useRef({ series, glass: glass ?? "", date: measurementDate ?? "" });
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
      date: latest.current.date,
    };
    if (
      sameSeries(snapshot.series, saved.current.series) &&
      snapshot.glass === saved.current.glass &&
      snapshot.date === saved.current.date
    ) {
      return;
    }
    setPending(true);
    const result = await setProjectOverviewAction(projectId, {
      series: snapshot.series,
      glass: snapshot.glass,
      measurementDate: snapshot.date,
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
    <>
      <div className="min-w-0 px-3 py-2" data-field="measurement-date" data-empty={date ? "false" : "true"}>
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
      <div className="col-span-full min-w-0 px-3 py-2" data-field="series" data-empty={picked.length === 0 ? "true" : "false"}>
        <div className={fieldLabel} id="project-series-label">
          {p("series")}
        </div>
        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-2" role="group" aria-labelledby="project-series-label" data-testid="project-series">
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
      <div className="min-w-0 px-3 py-2" data-field="glass" data-empty={glassType ? "false" : "true"}>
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
            latest.current = { ...latest.current, glass: next };
            setGlassType(next);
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
      </div>
      {error && (
        <p className="col-span-full px-3 pb-2 text-[12px] text-destructive" role="alert">
          {error}
        </p>
      )}
    </>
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
    <div className="min-w-[14rem] max-w-sm" data-field="check-in" data-empty={text.trim() ? "false" : "true"}>
      <label className={fieldLabel} htmlFor="project-check-in">
        {p("checkIn")}
      </label>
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
  );
}
