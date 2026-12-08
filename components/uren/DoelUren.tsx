import * as React from "react";
import type { DoelUren as Uren } from "@/lib/uren/types";

export function DoelUrenBlok({ uren, testId }: { uren: Uren; testId: string }) {
  const empty = uren.spans.length === 0 && uren.open.length === 0;
  return (
    <section className="tilo-frame p-3 text-sm" data-testid={testId} data-empty={empty ? "true" : "false"}>
      <h2 className="mb-2 flex items-center gap-2 text-xs font-medium">
        <span aria-hidden className="size-1.5 rounded-full bg-[hsl(var(--tilo))]" />
        Uren
      </h2>
      {empty ? <p>Nog geen uren.</p> : null}
      {uren.totalLabel ? (
        <p data-testid={`${testId}-totaal`}>Gewerkt {uren.totalLabel}</p>
      ) : null}
      {uren.open.map((row) => (
        <p key={`${row.userId}-${row.since}`} data-testid={`${testId}-open`}>
          {row.label} · Bezig sinds {row.dayLabel} {row.since}
        </p>
      ))}
      {uren.spans.map((span) => (
        <p
          key={`${span.userId}-${span.day}-${span.from}-${span.to}`}
          className="tabular-nums"
          data-testid={`${testId}-span`}
        >
          {span.label} · <span className="capitalize">{span.dayLabel}</span> · {span.from}–{span.to} · {span.minutesLabel}
        </p>
      ))}
    </section>
  );
}
