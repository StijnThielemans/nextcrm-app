"use client";

import { useState } from "react";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import { Link } from "@/i18n/navigation";
import { formatDuration, formatWaitingSince } from "@/lib/service/rules";
import type { PlanningColleague, ServiceQueueCard } from "@/lib/sales/planning";
import { brusselsToday } from "@/lib/service/rules";

export function ServiceQueuePanel({
  cards,
  technicians,
  onSchedule,
}: {
  cards: ServiceQueueCard[];
  technicians: PlanningColleague[];
  onSchedule: (input: { interventionId: string; technicianId: string; day: string; startMinutes: number }) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: "service-queue", data: { type: "list" } });
  return (
    <aside
      ref={setNodeRef}
      className={`tilo-frame flex min-h-0 w-full flex-1 basis-0 flex-col overflow-hidden ${isOver ? "ring-2 ring-[#008080]" : ""}`}
      data-testid="service-queue"
    >
      <div className="flex items-center justify-between gap-2 border-b border-[hsl(215_14%_84%)] px-3 py-2 dark:border-[hsl(210_8%_26%)]">
        <h2 className="text-[13px] font-semibold">Wachtlijst</h2>
        <Link href="/dienst-na-verkoop/kaart" className="inline-flex min-h-11 items-center text-[13px] text-[hsl(var(--tilo-deep))] underline">
          Kaart
        </Link>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2">
        {cards.length === 0 && <p className="px-1 py-2 text-[13px] text-muted-foreground">Niets in de wachtlijst.</p>}
        {cards.map((card) => (
          <QueueCard key={card.id} card={card} technicians={technicians} onSchedule={onSchedule} />
        ))}
      </div>
    </aside>
  );
}

function QueueCard({
  card,
  technicians,
  onSchedule,
}: {
  card: ServiceQueueCard;
  technicians: PlanningColleague[];
  onSchedule: (input: { interventionId: string; technicianId: string; day: string; startMinutes: number }) => void;
}) {
  const [technicianId, setTechnicianId] = useState("");
  const [open, setOpen] = useState(false);
  const [day, setDay] = useState(brusselsToday());
  const [start, setStart] = useState("08:00");
  const drag = useDraggable({
    id: `service-queue:${card.id}`,
    data: { type: "service", interventionId: card.id, technicianId, durationMinutes: card.durationMinutes },
  });
  return (
    <article
      ref={drag.setNodeRef}
      className="rounded-[2px] border border-l-[3px] border-[#008080] bg-white px-2 py-2 text-[12px] leading-snug dark:bg-[hsl(210_8%_14%)]"
      data-testid={`service-queue-${card.id}`}
      style={{ opacity: drag.isDragging ? 0.4 : 1 }}
    >
      <div {...drag.listeners} {...drag.attributes} className="cursor-grab">
        <div className="font-semibold">{card.customer}</div>
        <div>{[card.projectNumber, card.city].filter(Boolean).join(" · ") || "Geen project"}</div>
        <div>{card.assignment}</div>
        <div>{formatDuration(card.durationMinutes)} · {card.priority}</div>
        {card.region ? <div>Regio {card.region}</div> : null}
        {card.reserveOn ? <div>Onder voorbehoud {card.reserveOn}. Niet afgesproken.</div> : null}
        <div className="text-muted-foreground">Wacht sinds {formatWaitingSince(card.waitingSince)}</div>
      </div>
      <Link href={`/dienst-na-verkoop/dossiers/${card.dossierId}`} className="mt-1 inline-block underline">
        Dossier
      </Link>
      <label className="mt-2 block">
        <span className="text-muted-foreground">Technieker</span>
        <select
          className="mt-1 h-8 w-full rounded border bg-background px-1"
          value={technicianId}
          onChange={(event) => setTechnicianId(event.target.value)}
          data-testid={`service-technician-${card.id}`}
        >
          <option value="">Kies</option>
          {technicians.map((person) => (
            <option key={person.id} value={person.id}>{person.name}</option>
          ))}
        </select>
      </label>
      <button type="button" className="mt-1 underline" onClick={() => setOpen((value) => !value)}>
        Inplannen
      </button>
      {open && (
        <form
          className="mt-2 space-y-1"
          onSubmit={(event) => {
            event.preventDefault();
            const [hour, minute] = start.split(":").map(Number);
            if (!technicianId || !day || Number.isNaN(hour) || Number.isNaN(minute)) return;
            onSchedule({ interventionId: card.id, technicianId, day, startMinutes: hour * 60 + minute });
          }}
        >
          <input type="date" className="h-8 w-full rounded border bg-background px-1" value={day} onChange={(event) => setDay(event.target.value)} required />
          <input type="time" className="h-8 w-full rounded border bg-background px-1" value={start} onChange={(event) => setStart(event.target.value)} required />
          <button type="submit" className="h-8 rounded bg-[#008080] px-2 text-white">Bewaar afspraak</button>
        </form>
      )}
    </article>
  );
}

export function ServiceDragPreview({ card }: { card: ServiceQueueCard }) {
  return (
    <div className="rounded border border-[#008080] bg-white px-2 py-1 text-[12px] shadow">
      {card.customer} · {card.assignment}
    </div>
  );
}
