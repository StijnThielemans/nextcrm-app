"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { addBroodjesNameAction, removeBroodjesNameAction, spinBroodjesAction } from "@/actions/broodjes/actions";
import { rosterOrder, wheelLandingRotation, wheelSegmentAngle } from "@/lib/broodjes/fairness";
import type { BroodjesBoard } from "@/lib/broodjes/types";
import { cn } from "@/lib/utils";

const SEGMENT_COLORS = ["#f0c36a", "#e07a5f", "#81b29a", "#f2cc8f", "#e6a07c", "#c9d4a3", "#efb8b2", "#d4a373"];
const SPIN_MS = 4200;
const CRY_MS = 3400;

function personId(name: string) {
  return `broodjes-${encodeURIComponent(name)}`;
}

type Phase = "idle" | "spinning" | "cry" | "winner";

export function BroodjesBoard({ initial }: { initial: BroodjesBoard }) {
  const [board, setBoard] = useState(initial);
  const [present, setPresent] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(initial.people.map((person) => [person.name, true])),
  );
  const [phase, setPhase] = useState<Phase>("idle");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [winner, setWinner] = useState<string | null>(initial.currentPick);
  const [frozen, setFrozen] = useState<string[] | null>(null);
  const [rotation, setRotation] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);
  const wheelRef = useRef<HTMLDivElement>(null);

  const locked = pending || phase === "spinning" || phase === "cry";
  const spinLabel = pending
    ? "Het rad telt de vrijdagen…"
    : board.currentPick || phase === "winner"
      ? "Opnieuw draaien"
      : "Draai het rad";
  const selected = board.people.filter((person) => present[person.name]).map((person) => person.name);
  const shown = frozen ?? rosterOrder(board.people.map((person) => person.name), selected);

  useEffect(() => {
    const node = wheelRef.current;
    if (!node || phase !== "spinning" || reduceMotion) return;
    let cryTimer = 0;
    const showCry = () => setPhase("cry");
    const onEnd = (event: TransitionEvent) => {
      if (event.propertyName !== "transform") return;
      window.clearTimeout(cryTimer);
      cryTimer = window.setTimeout(showCry, 350);
    };
    const backup = window.setTimeout(showCry, SPIN_MS + 700);
    node.addEventListener("transitionend", onEnd);
    return () => {
      node.removeEventListener("transitionend", onEnd);
      window.clearTimeout(cryTimer);
      window.clearTimeout(backup);
    };
  }, [phase, reduceMotion]);

  useEffect(() => {
    if (phase !== "cry") return;
    const timer = window.setTimeout(() => setPhase("winner"), reduceMotion ? 1200 : CRY_MS);
    return () => window.clearTimeout(timer);
  }, [phase, reduceMotion]);

  function absorb(next: BroodjesBoard) {
    setBoard(next);
    setPresent((prev) => {
      const kept: Record<string, boolean> = {};
      for (const person of next.people) kept[person.name] = prev[person.name] ?? true;
      return kept;
    });
  }

  function toggle(name: string, checked: boolean) {
    if (locked) return;
    setFrozen(null);
    setPhase("idle");
    setPresent((prev) => ({ ...prev, [name]: checked }));
  }

  async function onAdd(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked) return;
    const form = event.currentTarget;
    const name = String(new FormData(form).get("broodjes-naam") ?? "");
    setPending(true);
    const result = await addBroodjesNameAction(name);
    setPending(false);
    if ("error" in result) {
      setError(result.error);
      return;
    }
    setError(null);
    form.reset();
    absorb(result.board);
  }

  async function onRemove(id: string) {
    if (locked) return;
    setPending(true);
    const result = await removeBroodjesNameAction(id);
    setPending(false);
    if ("error" in result) {
      setError(result.error);
      return;
    }
    setError(null);
    setFrozen(null);
    setPhase("idle");
    absorb(result.board);
  }

  async function onSpin() {
    if (locked || selected.length === 0) return;
    setPending(true);
    setError(null);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setReduceMotion(reduce);
    const result = await spinBroodjesAction(selected);
    setPending(false);
    if ("error" in result) {
      setError(result.error);
      return;
    }
    const index = result.order.indexOf(result.name);
    if (index < 0) {
      setError("Het rad hapert. Probeer nog eens.");
      return;
    }
    setBoard(result.board);
    setFrozen(result.order);
    setWinner(result.name);
    setRotation((current) => wheelLandingRotation(current, result.order.length, index));
    setPhase(reduce ? "cry" : "spinning");
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(16rem,24rem)_minmax(0,1fr)]">
      <section className="flex flex-col gap-4" aria-labelledby="broodjes-aanwezig">
        <div>
          <h2 id="broodjes-aanwezig" className="text-lg font-semibold">
            Wie is er?
          </h2>
          <p className="text-sm text-muted-foreground">{board.fridayLabel}. Alleen de aanwezigen komen op het rad.</p>
        </div>
        <ul className="flex flex-col gap-2">
          {board.people.map((person) => (
            <li key={person.id ?? person.name} className="flex items-center gap-3 rounded-xl border bg-card px-3 py-2">
              <Checkbox
                id={personId(person.name)}
                checked={present[person.name] ?? false}
                disabled={locked}
                onCheckedChange={(checked) => toggle(person.name, checked === true)}
              />
              <label htmlFor={personId(person.name)} className="min-w-0 flex-1 truncate text-sm font-medium">
                {person.name}
              </label>
              {person.custom && person.id ? (
                <button
                  type="button"
                  className="text-xs text-muted-foreground underline-offset-2 hover:underline disabled:opacity-50"
                  disabled={locked}
                  onClick={() => onRemove(person.id as string)}
                >
                  <span className="sr-only">Verwijder {person.name}</span>
                  <span aria-hidden>Weg</span>
                </button>
              ) : null}
            </li>
          ))}
        </ul>
        <form onSubmit={onAdd} className="flex flex-col gap-2">
          <label htmlFor="broodjes-naam" className="text-sm font-medium">
            Naam toevoegen
          </label>
          <div className="flex gap-2">
            <Input
              id="broodjes-naam"
              name="broodjes-naam"
              placeholder="Naam"
              maxLength={40}
              autoComplete="off"
              disabled={locked}
              required
            />
            <Button type="submit" variant="outline" disabled={locked}>
              Toevoegen
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">Alleen de naam. Die komt op het rad en telt mee op vrijdag.</p>
        </form>
      </section>

      <section className="flex flex-col items-center gap-5" aria-live="polite">
        <div className="relative flex min-h-[22rem] w-full items-center justify-center">
          <div
            className={cn(
              "relative mx-auto w-full max-w-[22rem] pt-4",
              phase === "cry" || phase === "winner" ? "pointer-events-none absolute opacity-0" : "",
            )}
          >
            <svg viewBox="0 0 34 28" className="absolute left-1/2 top-0 z-10 h-7 w-8 -translate-x-1/2" aria-hidden>
              <path d="M17 27 L3 4 Q17 12 31 4 Z" className="fill-foreground" />
            </svg>
            <div
              ref={wheelRef}
              style={{
                transform: `rotate(${rotation}deg)`,
                transition: reduceMotion ? "none" : `transform ${SPIN_MS}ms cubic-bezier(0.12, 0.55, 0.05, 1)`,
              }}
            >
              <Wheel names={shown} />
            </div>
          </div>

          {phase === "cry" ? (
            <figure className="flex flex-col items-center gap-3">
              {/* De gif moet blijven animeren; de image-optimizer maakt er een stilstaand beeld van. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/broodjes/weenende-teckel.gif"
                alt="Een weenende teckel"
                width={320}
                height={240}
                className="w-72 max-w-full rounded-2xl border bg-[#fff3e4] shadow-sm"
              />
              <figcaption className="text-sm text-muted-foreground">Eerst nog even slikken.</figcaption>
            </figure>
          ) : null}

          {phase === "winner" && winner ? (
            <div className="px-4 text-center">
              <p className="text-sm font-medium uppercase tracking-[0.2em] text-muted-foreground">Deze vrijdag</p>
              <p className="mt-2 text-5xl font-black tracking-tight text-balance sm:text-7xl">{winner}</p>
              <p className="mt-3 text-lg">haalt de broodjes.</p>
            </div>
          ) : null}
        </div>

        <Button type="button" size="lg" onClick={onSpin} disabled={locked || shown.length === 0}>
          {spinLabel}
        </Button>
        {phase === "idle" && board.currentPick ? (
          <p className="text-center text-sm">
            Deze vrijdag haalt <span className="font-semibold">{board.currentPick}</span> de broodjes. Opnieuw draaien vervangt die keuze.
          </p>
        ) : (
          <p className="text-center text-sm text-muted-foreground">Wie de vorige vrijdagen al ging, heeft minder kans.</p>
        )}
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}

        <div className="w-full max-w-md">
          <h2 className="text-sm font-semibold">Vorige vrijdagen</h2>
          {board.history.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">Nog geen eerdere vrijdag. Het rad heeft nog geen geheugen.</p>
          ) : (
            <ul className="mt-2 divide-y text-sm">
              {board.history.map((row) => (
                <li key={row.friday} className="flex items-center justify-between gap-4 py-2">
                  <span className="text-muted-foreground">{row.label}</span>
                  <span className="font-medium">{row.name}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}

function Wheel({ names }: { names: string[] }) {
  if (names.length === 0) {
    return (
      <div className="grid aspect-square place-items-center rounded-full border-4 border-dashed border-amber-700/30 px-8 text-center text-sm text-muted-foreground">
        Duid aan wie er is
      </div>
    );
  }

  const size = 320;
  const center = size / 2;
  const radius = 148;
  const slice = 360 / names.length;
  const fontSize = names.length > 10 ? 11 : names.length > 6 ? 13 : 16;

  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="aspect-square w-full drop-shadow-sm" role="img" aria-label={names.join(", ")}>
      {names.length === 1 ? (
        <circle cx={center} cy={center} r={radius} fill={SEGMENT_COLORS[0]} />
      ) : (
        names.map((name, index) => {
          const start = index * slice;
          const end = start + slice;
          return (
            <path
              key={name}
              d={slicePath(center, radius, start, end)}
              fill={SEGMENT_COLORS[index % SEGMENT_COLORS.length]}
              stroke="#fffaf3"
              strokeWidth="2"
            />
          );
        })
      )}
      <circle cx={center} cy={center} r={radius} fill="none" stroke="#3b2718" strokeWidth="8" />
      {names.map((name, index) => {
        const mid = wheelSegmentAngle(names.length, index);
        const flip = mid > 90 && mid < 270;
        const outward = radius * 0.62;
        const y = center - outward;
        return (
          <g key={name} transform={`rotate(${mid} ${center} ${center})`}>
            <text
              x={center}
              y={y}
              textAnchor="middle"
              dominantBaseline="middle"
              fill="#3b2718"
              fontSize={fontSize}
              fontWeight={700}
              transform={flip ? `rotate(180 ${center} ${y})` : undefined}
            >
              <title>{name}</title>
              {name.length > 14 ? `${name.slice(0, 13)}…` : name}
            </text>
          </g>
        );
      })}
      <circle cx={center} cy={center} r={26} fill="#fffaf3" stroke="#3b2718" strokeWidth="4" />
    </svg>
  );
}

function slicePath(center: number, radius: number, start: number, end: number) {
  const [x1, y1] = polar(center, radius, start);
  const [x2, y2] = polar(center, radius, end);
  const large = end - start > 180 ? 1 : 0;
  return `M ${center} ${center} L ${x1} ${y1} A ${radius} ${radius} 0 ${large} 1 ${x2} ${y2} Z`;
}

function polar(center: number, radius: number, angle: number): [number, number] {
  const rad = ((angle - 90) * Math.PI) / 180;
  return [center + radius * Math.cos(rad), center + radius * Math.sin(rad)];
}
