import { formatDayLong, type DossierPlanningAppointment } from "@/lib/sales/planning";

function dayLabel(iso: string): string {
  const day = formatDayLong(iso);
  return `${day.weekday} ${day.day} ${day.month} ${day.year}`;
}

export function DossierPlanningAppointments({
  appointments,
  testId,
  bare = false,
}: {
  appointments: DossierPlanningAppointment[];
  testId: string;
  /** List only. The offertedossier card supplies the collapsible title. */
  bare?: boolean;
}) {
  const body = appointments.length === 0 ? (
    <p className="text-sm text-muted-foreground md:text-[13px]">Geen afspraken.</p>
  ) : (
    <ul className="space-y-3">
      {appointments.map((item) => (
        <li key={item.id} className="space-y-0.5 text-sm md:text-[13px]" data-testid={`dossier-appointment-${item.id}`}>
          <div data-testid={`dossier-appointment-date-${item.id}`}>{dayLabel(item.date)}</div>
          <div data-testid={`dossier-appointment-time-${item.id}`}>{item.start}–{item.end}</div>
          <div data-testid={`dossier-appointment-type-${item.id}`}>Type: {item.type}</div>
          <div data-testid={`dossier-appointment-colleague-${item.id}`}>Collega: {item.colleague ?? "—"}</div>
          <div className="whitespace-pre-wrap" data-testid={`dossier-appointment-text-${item.id}`}>{item.text}</div>
        </li>
      ))}
    </ul>
  );
  if (bare) return <div data-testid={testId}>{body}</div>;
  return (
    <section className="tilo-frame space-y-2 p-3" data-testid={testId} aria-label="Afspraken">
      <h3 className="flex items-center gap-2 text-sm font-medium">
        <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-[hsl(var(--tilo))]" />
        Afspraken
      </h3>
      {body}
    </section>
  );
}
