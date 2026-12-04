"use client";

import { useState, type DragEventHandler, type ReactNode } from "react";

export function CollapsibleBlock({
  title,
  titleId,
  children,
  actions,
  leading,
  testId,
  panelTestId,
  className,
  titleClassName,
  bodyClassName,
  heading = "h2",
  quotePositions = false,
  onDragOver,
  onDragLeave,
  onDrop,
}: {
  title: ReactNode;
  titleId?: string;
  children: ReactNode;
  actions?: ReactNode;
  leading?: ReactNode;
  testId?: string;
  panelTestId?: string;
  className?: string;
  titleClassName?: string;
  bodyClassName?: string;
  heading?: "h2" | "h3";
  quotePositions?: boolean;
  onDragOver?: DragEventHandler<HTMLElement>;
  onDragLeave?: DragEventHandler<HTMLElement>;
  onDrop?: DragEventHandler<HTMLElement>;
}) {
  const [open, setOpen] = useState(true);
  const Heading = heading;
  const panelId = titleId ? `${titleId}-panel` : undefined;

  return (
    <section
      className={className}
      data-testid={testId}
      data-collapsed={open ? "false" : "true"}
      data-quote-positions={quotePositions ? "" : undefined}
      aria-labelledby={titleId}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        {leading}
        <Heading id={titleId} className="min-w-0 flex-1">
          <button
            type="button"
            className={`flex w-full cursor-pointer items-center gap-2 bg-transparent p-0 text-left ${titleClassName ?? ""}`}
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen((value) => !value)}
          >
            <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-[hsl(var(--tilo))]" />
            <span className="min-w-0">{title}</span>
            <span
              aria-hidden
              className={`inline-block size-2 shrink-0 border-b border-r border-current ${open ? "translate-y-[-1px] rotate-45" : "-translate-y-px -rotate-45"}`}
            />
          </button>
        </Heading>
        {open ? actions : null}
      </div>
      <div id={panelId} hidden={!open} data-testid={panelTestId} className={bodyClassName}>
        {children}
      </div>
    </section>
  );
}
