"use client";

import * as React from "react";
import { clockPunch, saveBadge } from "@/actions/uren/actions";
import { formatClock, formatDayLabel } from "@/lib/uren/protocol";
import { KIND_LABELS, PRESENCE_LABELS, SOURCE_LABELS } from "@/lib/uren/state";
import type { PunchKind, UrenBoard as Board, UrenPunchView } from "@/lib/uren/types";

const BUTTON_LABELS: Record<PunchKind, string> = {
  in: "Inklokken",
  out: "Uitklokken",
  break_start: "Pauze",
  break_end: "Pauze einde",
};

function nowLabel(at = new Date()): string {
  return formatClock(at);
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
  const [board, setBoard] = React.useState(initial);
  const [message, setMessage] = React.useState("");
  const [clock, setClock] = React.useState("");
  const [drafts, setDrafts] = React.useState<Record<string, string>>({});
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
      const result = await clockPunch(kind, crypto.randomUUID());
      if (result.board) setBoard(result.board);
      if (!result.ok) setMessage(result.message);
    });
  }

  function save(userId: string) {
    setMessage("");
    startTransition(async () => {
      const typed = drafts[userId] ?? board.people.find((person) => person.id === userId)?.transponder ?? "";
      const result = await saveBadge(userId, typed);
      if (result.board) setBoard(result.board);
      if (result.ok) {
        setDrafts((current) => {
          const next = { ...current };
          delete next[userId];
          return next;
        });
      }
      setMessage(result.ok ? "Badge opgeslagen." : result.message);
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
              {PRESENCE_LABELS[board.presence]}
            </p>
          </div>
          <p className="text-right">
            <span className="block text-xs font-medium uppercase tracking-wide text-[hsl(var(--tilo-ink))]">Nu</span>
            <span className="block text-3xl font-semibold tabular-nums text-[hsl(var(--tilo))]" data-testid="uren-now">
              {clock}
            </span>
          </p>
        </div>

        <div className="flex flex-col gap-3">
          {primary ? (
            <button
              type="button"
              disabled={pending}
              onClick={() => punch(primary)}
              data-testid={`uren-${primary}`}
              className="min-h-16 w-full rounded-xl bg-[hsl(var(--tilo))] px-4 text-lg font-semibold text-white disabled:opacity-60"
            >
              {BUTTON_LABELS[primary]}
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
              {BUTTON_LABELS[kind]}
            </button>
          ))}
        </div>
        {message ? (
          <p role="alert" className="text-sm font-medium text-[hsl(var(--tilo-ink))]">
            {message}
          </p>
        ) : null}
      </section>

      <section className="tilo-frame px-4 py-4 sm:px-5" data-testid="uren-own">
        <h2 className="text-base font-semibold text-[hsl(var(--tilo-ink))]">Jouw stempels</h2>
        {days.length === 0 ? (
          <p className="mt-3 text-sm text-[hsl(var(--tilo-ink))]">Nog geen stempel.</p>
        ) : (
          <div className="mt-3 flex flex-col gap-4">
            {days.map(([day, rows]) => (
              <div key={day}>
                <h3 className="text-sm font-semibold capitalize text-[hsl(var(--tilo-ink))]">{formatDayLabel(day)}</h3>
                <ul className="mt-1">
                  {rows.map((row) => (
                    <li key={row.id} className="flex items-baseline justify-between gap-3 border-t border-[hsl(12_14%_88%)] py-2 text-sm">
                      <span className="font-medium tabular-nums">{row.timeLabel}</span>
                      <span className="min-w-0 flex-1">{KIND_LABELS[row.kind]}</span>
                      <span className="shrink-0 text-[hsl(var(--tilo-ink))]">{SOURCE_LABELS[row.source]}</span>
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
            <h2 className="text-base font-semibold text-[hsl(var(--tilo-ink))]">Datafox op de werf</h2>
            {board.terminalReady ? (
              <p className="mt-2 text-sm leading-6 text-[hsl(var(--tilo-ink))]">
                De klok stuurt naar <span className="font-medium">/api/terminals/datafox</span>. In Datafox Studio:
                HTTP API level 1, tabel Booking, velden badge, fn en timestamp. fn is 1 inklokken, 2 uitklokken, 3
                pauze en 4 pauze einde. Het geheim staat in DATAFOX_SECRET, achter <span className="font-medium">?k=</span>{" "}
                in de Send-URL.
              </p>
            ) : (
              <p className="mt-2 text-sm leading-6 text-[hsl(var(--tilo-ink))]">
                De klok is nog niet gekoppeld. Zet DATAFOX_SECRET op de server en datzelfde geheim in de Send-URL:{" "}
                <span className="font-medium">/api/terminals/datafox?k=</span>
              </p>
            )}
          </div>

          <div>
            <h2 className="text-base font-semibold text-[hsl(var(--tilo-ink))]">Badges</h2>
            <p className="mt-1 text-sm text-[hsl(var(--tilo-ink))]">
              Het nummer zoals de klok het stuurt, bij een bestaande gebruiker. Leeg laten wist de koppeling.
            </p>
            {board.people.length === 0 ? (
              <p className="mt-3 text-sm">Geen gebruikers.</p>
            ) : (
              <ul className="mt-3 flex flex-col gap-3">
                {board.people.map((person) => (
                  <li key={person.id} className="flex flex-col gap-2 border-t border-[hsl(12_14%_88%)] pt-3">
                    <span className="break-words text-sm font-semibold">{person.label}</span>
                    <input
                      value={drafts[person.id] ?? person.transponder}
                      onChange={(event) => setDrafts((current) => ({ ...current, [person.id]: event.target.value }))}
                      aria-label={`Badge van ${person.label}`}
                      autoComplete="off"
                      className="w-full min-w-0 rounded-xl border border-[hsl(12_14%_82%)] bg-white px-3 text-base"
                    />
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => save(person.id)}
                      className="min-h-12 w-full rounded-xl border-2 border-[hsl(var(--tilo))] bg-white text-base font-semibold text-[hsl(var(--tilo-ink))] disabled:opacity-60 sm:w-auto sm:px-4"
                    >
                      Opslaan
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <h2 className="text-base font-semibold text-[hsl(var(--tilo-ink))]">Alle stempels</h2>
            {board.recent.length === 0 ? (
              <p className="mt-3 text-sm">Nog geen stempel.</p>
            ) : (
              <ul className="mt-2">
                {board.recent.map((row) => (
                  <li key={row.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-t border-[hsl(12_14%_88%)] py-2 text-sm">
                    <span className="font-medium tabular-nums">{row.timeLabel}</span>
                    <span className="min-w-0 break-words font-medium">{row.label}</span>
                    <span>{KIND_LABELS[row.kind]}</span>
                    <span className="text-[hsl(var(--tilo-ink))]">{SOURCE_LABELS[row.source]}</span>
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
