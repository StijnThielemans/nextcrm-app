"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { addVakantie, clockPunch, removeVakantie, saveRegeling } from "@/actions/uren/actions";
import { pickClockLocation, validLatLng } from "@/lib/uren/address";
import { parseDoelKey } from "@/lib/uren/doel";
import { formatClock, formatDayLabel } from "@/lib/uren/protocol";
import { formatUrenInput } from "@/lib/uren/prestaties";
import type { Periode, PunchKind, UrenBoard as Board, UrenPunchView } from "@/lib/uren/types";

const PERIODEN: Periode[] = ["dag", "week", "maand"];

const REGELING_DAGEN = [
  ["mon", "Maandag"],
  ["tue", "Dinsdag"],
  ["wed", "Woensdag"],
  ["thu", "Donderdag"],
  ["fri", "Vrijdag"],
  ["sat", "Zaterdag"],
  ["sun", "Zondag"],
] as const;

function nowLabel(at = new Date()): string {
  return formatClock(at);
}

function readBrowserPosition(): Promise<{ latitude: number; longitude: number } | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return Promise.resolve(null);
  return new Promise((resolve) => {
    let done = false;
    const finish = (value: { latitude: number; longitude: number } | null) => {
      if (done) return;
      done = true;
      resolve(value);
    };
    const timer = window.setTimeout(() => finish(null), 8000);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        window.clearTimeout(timer);
        finish(validLatLng(position.coords));
      },
      () => {
        window.clearTimeout(timer);
        finish(null);
      },
      { enableHighAccuracy: true, maximumAge: 60_000, timeout: 7000 },
    );
  });
}

function Address({ row }: { row: UrenPunchView }) {
  if (row.kind !== "in" || !row.address) return null;
  return (
    <span className="min-w-0 break-words" data-testid="uren-address">
      {row.address}
    </span>
  );
}

function Doel({ row }: { row: UrenPunchView }) {
  if (!row.doel) return null;
  return (
    <span className="min-w-0 break-words" data-testid="uren-punch-doel">
      {row.doel}
    </span>
  );
}

function byDay(punches: UrenPunchView[]): [string, UrenPunchView[]][] {
  const groups = new Map<string, UrenPunchView[]>();
  for (const punch of punches) {
    const rows = groups.get(punch.day) ?? [];
    rows.push(punch);
    groups.set(punch.day, rows);
  }
  return [...groups.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));
}

export function UrenBoard({ initial }: { initial: Board }) {
  const t = useTranslations("Hours");
  const [board, setBoard] = React.useState(initial);
  const [message, setMessage] = React.useState("");
  const [clock, setClock] = React.useState("");
  const [regelingDraft, setRegelingDraft] = React.useState<Record<string, string>>({});
  const [vacationDay, setVacationDay] = React.useState("");
  const [vacationUser, setVacationUser] = React.useState("");
  const [doelKey, setDoelKey] = React.useState("");
  const [pending, startTransition] = React.useTransition();

  React.useEffect(() => {
    const tick = () => setClock(nowLabel());
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, []);

  function punch(kind: PunchKind) {
    setMessage("");
    startTransition(async () => {
      const browser = kind === "in" ? await readBrowserPosition() : null;
      const location = pickClockLocation(null, browser);
      const result = await clockPunch(
        kind,
        crypto.randomUUID(),
        board.periode,
        board.anchor,
        location,
        kind === "in" ? parseDoelKey(doelKey) : null,
      );
      if (result.board) setBoard(result.board);
      if (!result.ok) setMessage(result.message);
    });
  }

  function saveSchedule() {
    setMessage("");
    const values: Record<string, string> = {};
    for (const [key] of REGELING_DAGEN) {
      values[key] = regelingDraft[key] ?? formatUrenInput(board.regeling[key]);
    }
    startTransition(async () => {
      const result = await saveRegeling(values, board.periode, board.anchor);
      if (result.board) setBoard(result.board);
      if (result.ok) setRegelingDraft({});
      setMessage(result.ok ? "Urenregeling opgeslagen." : result.message);
    });
  }

  function addDayOff() {
    setMessage("");
    startTransition(async () => {
      const result = await addVakantie(vacationUser, vacationDay, board.periode, board.anchor);
      if (result.board) setBoard(result.board);
      if (result.ok) setVacationDay("");
      setMessage(result.ok ? "Vakantiedag opgeslagen." : result.message);
    });
  }

  function dropDayOff(id: string) {
    setMessage("");
    startTransition(async () => {
      const result = await removeVakantie(id, board.periode, board.anchor);
      if (result.board) setBoard(result.board);
      if (!result.ok) setMessage(result.message);
    });
  }

  const days = byDay(board.punches);
  const primary = board.allowed.find((kind) => kind !== "break_start") ?? board.allowed[0];
  const secondary = board.allowed.filter((kind) => kind !== primary);

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4 pb-8">
      <section className="tilo-frame flex flex-col gap-4 px-4 py-5 sm:px-5" data-testid="uren-clock">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-base font-semibold text-[hsl(var(--tilo-ink))]">{board.viewerName}</p>
            <p
              className="mt-2 inline-flex rounded-full bg-[hsl(var(--tilo-wash))] px-3 py-1 text-sm font-semibold text-[hsl(var(--tilo-ink))]"
              data-testid="uren-presence"
            >
              {t(`presence.${board.presence}`)}
            </p>
          </div>
          <p className="text-right">
            <span className="block text-xs font-medium uppercase tracking-wide text-[hsl(var(--tilo-ink))]">{t("now")}</span>
            <span className="block text-3xl font-semibold tabular-nums text-[hsl(var(--tilo))]" data-testid="uren-now">
              {clock}
            </span>
          </p>
        </div>

        {board.openDoel ? (
          <p className="text-sm font-medium text-[hsl(var(--tilo-ink))]" data-testid="uren-open-doel">
            Ingeklokt op {board.openDoel.label}
          </p>
        ) : null}
        {board.presence === "away" ? (
          <label className="flex flex-col gap-1 text-sm font-medium text-[hsl(var(--tilo-ink))]">
            Project of dienstdossier
            <select
              value={doelKey}
              onChange={(event) => setDoelKey(event.target.value)}
              data-testid="uren-doel"
              className="min-h-12 w-full rounded-xl border border-[hsl(12_14%_82%)] bg-white px-3 text-base font-normal"
            >
              <option value="">Geen</option>
              {board.doelen.some((item) => item.kind === "project") ? (
                <optgroup label="Projecten">
                  {board.doelen.filter((item) => item.kind === "project").map((item) => (
                    <option key={item.id} value={`project:${item.id}`}>{item.label}</option>
                  ))}
                </optgroup>
              ) : null}
              {board.doelen.some((item) => item.kind === "dienst") ? (
                <optgroup label="Dienst na verkoop">
                  {board.doelen.filter((item) => item.kind === "dienst").map((item) => (
                    <option key={item.id} value={`dienst:${item.id}`}>{item.label}</option>
                  ))}
                </optgroup>
              ) : null}
            </select>
          </label>
        ) : null}

        <div className="flex flex-col gap-3">
          {primary ? (
            <button
              type="button"
              disabled={pending}
              onClick={() => punch(primary)}
              data-testid={`uren-${primary}`}
              className="min-h-16 w-full rounded-xl bg-[hsl(var(--tilo))] px-4 text-lg font-semibold text-white disabled:opacity-60"
            >
              {t(`punch.${primary}`)}
            </button>
          ) : null}
          {secondary.map((kind) => (
            <button
              key={kind}
              type="button"
              disabled={pending}
              onClick={() => punch(kind)}
              data-testid={`uren-${kind}`}
              className="min-h-14 w-full rounded-xl border-2 border-[hsl(var(--tilo))] bg-white px-4 text-lg font-semibold text-[hsl(var(--tilo-ink))] disabled:opacity-60"
            >
              {t(`punch.${kind}`)}
            </button>
          ))}
        </div>
        {message ? (
          <p role="alert" className="text-sm font-medium text-[hsl(var(--tilo-ink))]">
            {message}
          </p>
        ) : null}
      </section>

      <section className="tilo-frame px-4 py-4 sm:px-5" data-testid="uren-prestaties">
        <h2 className="text-base font-semibold text-[hsl(var(--tilo-ink))]">{t("performance")}</h2>
        <div className="mt-3 flex flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            {PERIODEN.map((item) => (
              <a
                key={item}
                href={`?periode=${item}&dag=${board.anchor}`}
                data-testid={`uren-periode-${item}`}
                className={
                  item === board.periode
                    ? "inline-flex min-h-11 items-center rounded-full bg-[hsl(var(--tilo))] px-4 text-sm font-semibold text-white"
                    : "inline-flex min-h-11 items-center rounded-full border border-[hsl(var(--tilo))] bg-white px-4 text-sm font-semibold text-[hsl(var(--tilo-ink))]"
                }
              >
                {t(`period.${item}`)}
              </a>
            ))}
          </div>
          <div className="flex items-center justify-between gap-2">
            <a className="inline-flex min-h-11 items-center font-semibold text-[hsl(var(--tilo-ink))]" href={`?periode=${board.periode}&dag=${board.prevAnchor}`}>
              Vorige
            </a>
            <p className="min-w-0 text-center text-sm font-semibold capitalize text-[hsl(var(--tilo-ink))]" data-testid="uren-periode-label">
              {board.periodeLabel}
            </p>
            <a className="inline-flex min-h-11 items-center font-semibold text-[hsl(var(--tilo-ink))]" href={`?periode=${board.periode}&dag=${board.nextAnchor}`}>
              Volgende
            </a>
          </div>
        </div>
        <div className="mt-3 flex flex-col gap-4">
          {board.prestaties.map((person) => (
            <article key={person.userId}>
              <h3 className="text-sm font-semibold text-[hsl(var(--tilo-ink))]">{person.label}</h3>
              {person.totalLabel ? (
                <p className="mt-1 text-sm">Gewerkt {person.totalLabel}</p>
              ) : (
                <p className="mt-1 text-sm">{t("noWork")}</p>
              )}
              {person.openSince && !person.days.some((day) => day.openSince) ? (
                <p className="text-sm">Bezig sinds {person.openSince}</p>
              ) : null}
              {person.regelingLabel ? <p className="text-sm">Regeling {person.regelingLabel}</p> : null}
              {person.days.map((day) => (
                <div key={day.day} className="mt-2 border-t border-[hsl(12_14%_88%)] pt-2 text-sm">
                  <p className="font-medium capitalize">{day.dayLabel}</p>
                  {day.feestdag ? <p>{day.feestdag}</p> : null}
                  {day.vakantie ? <p>Vakantie</p> : null}
                  {day.minutesLabel ? <p>{day.minutesLabel}</p> : null}
                  {day.openSince ? <p>Bezig sinds {day.openSince}</p> : null}
                  {day.regelingLabel ? <p>Verwacht {day.regelingLabel}</p> : null}
                  {day.spans.map((span) => (
                    <p key={`${span.from}-${span.to}`} className="tabular-nums">
                      {span.from}–{span.to} · {span.minutesLabel}
                    </p>
                  ))}
                </div>
              ))}
            </article>
          ))}
        </div>
      </section>

      <section className="tilo-frame flex flex-col gap-4 px-4 py-4 sm:px-5" data-testid="uren-instellingen">
        <h2 className="text-base font-semibold text-[hsl(var(--tilo-ink))]">{t("settings")}</h2>
        <div>
          <h3 className="text-sm font-semibold text-[hsl(var(--tilo-ink))]">{t("schedule")}</h3>
          {board.isAdmin ? (
            <div className="mt-2 flex flex-col gap-2">
              {REGELING_DAGEN.map(([key]) => (
                <label key={key} className="flex flex-col gap-1 text-sm">
                  {t(`day.${key}`)}
                  <input
                    value={regelingDraft[key] ?? formatUrenInput(board.regeling[key])}
                    onChange={(event) => setRegelingDraft((current) => ({ ...current, [key]: event.target.value }))}
                    placeholder="7:30"
                    inputMode="decimal"
                    aria-label={t("hoursFor", { day: t(`day.${key}`) })}
                    className="w-full min-w-0 rounded-xl border border-[hsl(12_14%_82%)] bg-white px-3 text-base"
                  />
                </label>
              ))}
              <button
                type="button"
                disabled={pending}
                onClick={saveSchedule}
                className="min-h-12 w-full rounded-xl border-2 border-[hsl(var(--tilo))] bg-white text-base font-semibold text-[hsl(var(--tilo-ink))] disabled:opacity-60"
              >
                {t("saveSchedule")}
              </button>
            </div>
          ) : REGELING_DAGEN.every(([key]) => board.regeling[key] == null) ? (
            <p className="mt-2 text-sm">{t("notFilled")}</p>
          ) : (
            <ul className="mt-2 text-sm">
              {REGELING_DAGEN.filter(([key]) => board.regeling[key] != null).map(([key]) => (
                <li key={key}>
                  {t(`day.${key}`)} {formatUrenInput(board.regeling[key])}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <h3 className="text-sm font-semibold text-[hsl(var(--tilo-ink))]">{t("holidays")}</h3>
          <div className="mt-2 flex flex-col gap-2">
            {board.isAdmin ? (
              <select
                value={vacationUser}
                onChange={(event) => setVacationUser(event.target.value)}
                aria-label={t("holidayFor")}
                className="w-full min-w-0 rounded-xl border border-[hsl(12_14%_82%)] bg-white px-3 text-base"
              >
                <option value="">Kies een persoon</option>
                {board.people.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.label}
                  </option>
                ))}
              </select>
            ) : null}
            <input
              type="date"
              value={vacationDay}
              onChange={(event) => setVacationDay(event.target.value)}
              aria-label="Vakantiedag"
              className="w-full min-w-0 rounded-xl border border-[hsl(12_14%_82%)] bg-white px-3 text-base"
            />
            <button
              type="button"
              disabled={pending}
              onClick={addDayOff}
              className="min-h-12 w-full rounded-xl bg-[hsl(var(--tilo))] text-base font-semibold text-white disabled:opacity-60"
            >
              Vakantiedag toevoegen
            </button>
          </div>
          {board.vakanties.length === 0 ? (
            <p className="mt-2 text-sm">{t("noHoliday")}</p>
          ) : (
            <ul className="mt-2">
              {board.vakanties.map((item) => (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-[hsl(12_14%_88%)] py-2 text-sm">
                  <span>
                    {item.dayLabel}
                    {board.isAdmin ? ` · ${item.label}` : ""}
                  </span>
                  <button type="button" disabled={pending} onClick={() => dropDayOff(item.id)} className="min-h-11 font-semibold">
                    Wissen
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="tilo-frame px-4 py-4 sm:px-5" data-testid="uren-own">
        <h2 className="text-base font-semibold text-[hsl(var(--tilo-ink))]">Jouw stempels</h2>
        {days.length === 0 ? (
          <p className="mt-3 text-sm text-[hsl(var(--tilo-ink))]">{t("noPunch")}</p>
        ) : (
          <div className="mt-3 flex flex-col gap-4">
            {days.map(([day, rows]) => (
              <div key={day}>
                <h3 className="text-sm font-semibold capitalize text-[hsl(var(--tilo-ink))]">{formatDayLabel(day)}</h3>
                <ul className="mt-1">
                  {rows.map((row) => (
                    <li key={row.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-t border-[hsl(12_14%_88%)] py-2 text-sm">
                      <span className="font-medium tabular-nums">{row.timeLabel}</span>
                      <span>{t(`kind.${row.kind}`)}</span>
                      <Doel row={row} />
                      <Address row={row} />
                      <span className="shrink-0 text-[hsl(var(--tilo-ink))]">{t(`source.${row.source}`)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>

      {board.isAdmin ? (
        <section className="tilo-frame flex flex-col gap-4 px-4 py-4 sm:px-5" data-testid="uren-admin">
          <div>
            <h2 className="text-base font-semibold text-[hsl(var(--tilo-ink))]">{t("allPunches")}</h2>
            {board.recent.length === 0 ? (
              <p className="mt-3 text-sm">{t("noPunch")}</p>
            ) : (
              <ul className="mt-2">
                {board.recent.map((row) => (
                  <li key={row.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-t border-[hsl(12_14%_88%)] py-2 text-sm">
                    <span className="font-medium tabular-nums">{row.timeLabel}</span>
                    <span className="min-w-0 break-words font-medium">{row.label}</span>
                    <span>{t(`kind.${row.kind}`)}</span>
                    <Doel row={row} />
                    <Address row={row} />
                    <span className="text-[hsl(var(--tilo-ink))]">{t(`source.${row.source}`)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      ) : null}
    </div>
  );
}
