"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { addBroodjesNameAction, removeBroodjesNameAction, saveBroodjesSandwichAction, spinBroodjesAction } from "@/actions/broodjes/actions";
import { rosterOrder, wheelLandingRotation, wheelSegmentAngle } from "@/lib/broodjes/fairness";
import type { BroodjesBoard as Board, BroodjesLine } from "@/lib/broodjes/types";
import { cn } from "@/lib/utils";

const SEGMENT_COLORS = ["#f0c36a", "#e07a5f", "#81b29a", "#f2cc8f", "#e6a07c", "#c9d4a3", "#efb8b2", "#d4a373"];
const SPIN_MS = 4200;
const CRY_MS = 3400;

function personId(key: string) {
  return `broodjes-${encodeURIComponent(key)}`;
}

function presentFrom(board: Board): Record<string, boolean> {
  const chosen = new Set(board.lineup.map((line) => line.key));
  return Object.fromEntries(board.people.map((person) => [person.key, chosen.has(person.key)]));
}

type Phase = "idle" | "spinning" | "cry" | "winner";

export function BroodjesBoard({ initial }: { initial: Board }) {
  const [board, setBoard] = useState(initial);
  const [present, setPresent] = useState<Record<string, boolean>>(() => presentFrom(initial));
  const [sandwiches, setSandwiches] = useState<Record<string, string>>(() =>
    Object.fromEntries(initial.people.map((person) => [person.key, person.sandwich])),
  );
  const [phase, setPhase] = useState<Phase>("idle");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [winner, setWinner] = useState<{ key: string; name: string } | null>(initial.currentPick);
  const [orderLines, setOrderLines] = useState<BroodjesLine[]>(initial.lineup);
  const [frozen, setFrozen] = useState<string[] | null>(null);
  const [rotation, setRotation] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);
  const wheelRef = useRef<HTMLDivElement>(null);

  const locked = pending || phase === "spinning" || phase === "cry";
  const spinLabel = pending ? "Het rad telt de vrijdagen…" : board.currentPick || phase === "winner" ? "Opnieuw draaien" : "Draai het rad";
  const selected = board.people.filter((person) => present[person.key]);
  const shownKeys = frozen ?? rosterOrder(
    board.people.map((person) => person.key),
    selected.map((person) => person.key),
  );
  const shown = shownKeys.map((key) => board.people.find((person) => person.key === key)?.name ?? key);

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

  function absorb(next: Board, checkKey?: string) {
    setBoard(next);
    setOrderLines(next.lineup);
    setPresent((prev) => {
      const kept: Record<string, boolean> = {};
      for (const person of next.people) kept[person.key] = prev[person.key] ?? false;
      if (checkKey) kept[checkKey] = true;
      return kept;
    });
    setSandwiches((prev) => {
      const kept: Record<string, string> = {};
      for (const person of next.people) kept[person.key] = prev[person.key] ?? person.sandwich;
      return kept;
    });
  }

  function toggle(key: string, checked: boolean) {
    if (locked) return;
    setFrozen(null);
    setPhase("idle");
    setPresent((prev) => ({ ...prev, [key]: checked }));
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
    const added = result.board.people.find((person) => person.custom && person.name === result.name);
    absorb(result.board, added?.key);
  }

  async function onSandwichBlur(key: string) {
    if (locked) return;
    const result = await saveBroodjesSandwichAction(key, sandwiches[key] ?? "");
    if ("error" in result) {
      setError(result.error);
      return;
    }
    setError(null);
    setBoard(result.board);
    setOrderLines(result.board.lineup);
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
    const result = await spinBroodjesAction(
      selected.map((person) => ({ key: person.key, sandwich: sandwiches[person.key] ?? "" })),
    );
    setPending(false);
    if ("error" in result) {
      setError(result.error);
      return;
    }
    const index = result.order.indexOf(result.key);
    if (index < 0) {
      setError("Het rad hapert. Probeer nog eens.");
      return;
    }
    setBoard(result.board);
    setOrderLines(result.lines);
    setFrozen(result.order);
    setWinner({ key: result.key, name: result.name });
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
          <p className="text-sm text-muted-foreground">
            {board.fridayLabel}. Kies eerst de gebruikers. Alleen zij komen op het rad, en ieder vult zijn broodje in.
          </p>
        </div>
        {board.people.length === 0 ? (
          <p className="text-sm text-muted-foreground">Er zijn nog geen actieve gebruikers.</p>
        ) : null}
        <ul className="flex flex-col gap-2">
          {board.people.map((person) => (
            <li key={person.key} className="rounded-xl border bg-card px-3 py-2">
              <div className="flex items-center gap-3">
                <Checkbox
                  id={personId(person.key)}
                  checked={present[person.key] ?? false}
                  disabled={locked}
                  onCheckedChange={(checked) => toggle(person.key, checked === true)}
                />
                <label htmlFor={personId(person.key)} className="min-w-0 flex-1 truncate text-sm font-medium">
                  {person.name}
                  {person.key === board.viewerKey ? <span className="ml-2 text-xs font-normal text-muted-foreground">jij</span> : null}
                </label>
                {person.custom && person.customId ? (
                  <button
                    type="button"
                    className="text-xs text-muted-foreground underline-offset-2 hover:underline disabled:opacity-50"
                    disabled={locked}
                    onClick={() => onRemove(person.customId as string)}
                  >
                    <span className="sr-only">Verwijder {person.name}</span>
                    <span aria-hidden>Weg</span>
                  </button>
                ) : null}
              </div>
              {present[person.key] ? (
                <Input
                  className="mt-2"
                  value={sandwiches[person.key] ?? ""}
                  maxLength={80}
                  placeholder={person.key === board.viewerKey ? "Jouw broodje" : "Broodje"}
                  aria-label={`Broodje van ${person.name}`}
                  autoComplete="off"
                  disabled={locked}
                  onChange={(event) => setSandwiches((prev) => ({ ...prev, [person.key]: event.target.value }))}
                  onBlur={() => onSandwichBlur(person.key)}
                />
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
          <p className="text-xs text-muted-foreground">Alleen een naam, naast de gebruikers. Die komt op het rad en telt mee op vrijdag.</p>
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
            <div className="w-full max-w-md px-4 text-center">
              <p className="text-sm font-medium uppercase tracking-[0.2em] text-muted-foreground">Deze vrijdag</p>
              <p className="mt-2 text-5xl font-black tracking-tight text-balance sm:text-7xl">{winner.name}</p>
              <p className="mt-3 text-lg">
                {winner.key === board.viewerKey ? "Jij haalt de bestelling." : "haalt de bestelling."}
              </p>
              <OrderList lines={orderLines} />
            </div>
          ) : null}
        </div>

        <Button type="button" size="lg" onClick={onSpin} disabled={locked || shown.length === 0}>
          {spinLabel}
        </Button>
        {phase === "idle" && board.currentPick ? (
          <div className="w-full max-w-md text-center text-sm">
            <p>
              Deze vrijdag haalt <span className="font-semibold">{board.currentPick.name}</span> de bestelling. Opnieuw draaien vervangt die keuze.
            </p>
            <OrderList lines={orderLines} />
          </div>
        ) : phase === "winner" ? null : (
          <p className="text-center text-sm text-muted-foreground">
            {selected.length === 0 ? "Kies eerst wie er is." : "Wie de vorige vrijdagen al ging, heeft minder kans."}
          </p>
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
        Kies eerst wie er is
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
          return <path key={index} d={slicePath(center, radius, start, end)} fill={SEGMENT_COLORS[index % SEGMENT_COLORS.length]} stroke="#fffaf3" strokeWidth="2" />;
        })
      )}
      <circle cx={center} cy={center} r={radius} fill="none" stroke="#3b2718" strokeWidth="8" />
      {names.map((name, index) => {
        const mid = wheelSegmentAngle(names.length, index);
        const flip = mid > 90 && mid < 270;
        const outward = radius * 0.62;
        const y = center - outward;
        return (
          <g key={`${name}-${index}`} transform={`rotate(${mid} ${center} ${center})`}>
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

function OrderList({ lines }: { lines: BroodjesLine[] }) {
  if (lines.length === 0) return null;
  return (
    <ul className="mt-4 divide-y text-left text-sm">
      {lines.map((line) => (
        <li key={line.key} className="flex items-baseline justify-between gap-4 py-2">
          <span className="font-medium">{line.name}</span>
          <span className={line.sandwich ? "" : "text-muted-foreground"}>{line.sandwich || "geen broodje ingevuld"}</span>
        </li>
      ))}
    </ul>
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
