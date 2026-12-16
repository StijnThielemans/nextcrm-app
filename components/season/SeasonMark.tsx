"use client";

import { useTranslations } from "next-intl";

import type { Season } from "@/lib/season/season";

type SeasonMarkProps = {
  season: Season;
  /** Christmas greeting sits beside the icon when there is room. Other seasons stay an icon. */
  showGreeting?: boolean;
};

/**
 * Small static season mark. It sits beside the TILO wordmark and never replaces it.
 * Nothing here animates.
 */
/** Calm strip pinned under every logged-in screen. Static, no motion. */
export function SeasonBand({ season }: { season: Season }) {
  const t = useTranslations("Season");
  const line = season === "christmas" ? t("christmasGreeting") : t(`${season}Line`);

  return (
    <div
      className="flex shrink-0 items-center justify-center gap-3 border-t border-[hsl(var(--season)/0.22)] bg-[hsl(var(--season-band))] px-4 py-2 text-[0.75rem] font-medium text-[hsl(var(--season-ink))]"
      data-season-band={season}
      data-testid="season-band"
    >
      <SeasonIcon season={season} />
      <span className="whitespace-nowrap">{line}</span>
      <SeasonIcon season={season} />
    </div>
  );
}

export function SeasonMark({ season, showGreeting = false }: SeasonMarkProps) {
  const t = useTranslations("Season");
  const greeting = season === "christmas" && showGreeting ? t("christmasGreeting") : null;
  const label = t(`${season}Label`);

  return (
    <div
      className="flex shrink-0 items-center gap-1.5 text-[hsl(var(--season))]"
      data-season-mark={season}
      data-testid="season-mark"
    >
      <SeasonIcon season={season} label={greeting ? undefined : label} />
      {greeting ? (
        <span className="whitespace-nowrap text-[0.72rem] font-medium leading-tight tracking-wide text-[hsl(var(--season-ink))]">
          {greeting}
        </span>
      ) : null}
    </div>
  );
}

function SeasonIcon({ season, label }: { season: Season; label?: string }) {
  const labelled = label
    ? { role: "img" as const, "aria-label": label }
    : { "aria-hidden": true as const };

  return (
    <svg viewBox="0 0 24 24" width="20" height="20" data-season-icon={season} {...labelled}>
      {season === "christmas" ? <Holly /> : null}
      {season === "winter" ? <Snowflake /> : null}
      {season === "spring" ? <Sprout /> : null}
      {season === "summer" ? <Sun /> : null}
      {season === "autumn" ? <Leaf /> : null}
    </svg>
  );
}

function Holly() {
  return (
    <>
      <ellipse cx="7.4" cy="10.6" rx="4.4" ry="2.5" transform="rotate(-42 7.4 10.6)" fill="currentColor" />
      <ellipse cx="16.6" cy="10.6" rx="4.4" ry="2.5" transform="rotate(42 16.6 10.6)" fill="currentColor" />
      <circle cx="12" cy="15.8" r="2.7" fill="hsl(var(--tilo))" />
    </>
  );
}

function Snowflake() {
  return (
    <path
      d="M12 3.2v17.6M4.4 7.6l15.2 8.8M19.6 7.6 4.4 16.4"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
    />
  );
}

function Sprout() {
  return (
    <>
      <path
        d="M12 20.5V11"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path
        fill="currentColor"
        d="M12 12.2c.2-3.4 2.6-5.6 6.2-6.1-2.2 2.2-2.8 4.2-1.6 6.4-1.6.6-3 .5-4.6-.3z"
      />
      <path
        fill="currentColor"
        d="M11.6 13.4c-.2-2.6-2-4.4-4.8-4.8 1.6 1.8 2 3.4.8 5.2 1.4.4 2.6.3 4-.4z"
      />
    </>
  );
}

function Sun() {
  return (
    <>
      <circle cx="12" cy="12" r="3.1" fill="currentColor" />
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      >
        <path d="M12 3.1v2.2M12 18.7v2.2M3.1 12h2.2M18.7 12h2.2M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6" />
      </g>
    </>
  );
}

function Leaf() {
  return (
    <>
      <path
        fill="currentColor"
        d="M14 3.2c3.6 2.2 6.4 6 5.6 9.6-.8 3.2-3.8 5.6-7.2 6.2C8 18.6 4.6 15.6 4 12.2 3.2 8 6.2 4.4 14 3.2z"
      />
      <path
        d="M13.2 4.6 11 19"
        fill="none"
        stroke="hsl(var(--season-ink))"
        strokeWidth="0.9"
        strokeLinecap="round"
      />
    </>
  );
}
