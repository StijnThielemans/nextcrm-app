import { Link } from "@/i18n/navigation";
import type { ServiceRow } from "@/lib/service/data";

export function ServiceDossierBlock({
  rows,
  openCount,
  newHref,
  bare = false,
}: {
  rows: ServiceRow[];
  openCount: number;
  newHref: string;
  /** Drop the own frame when this block sits in a shared bar. Title, table and link stay. */
  bare?: boolean;
}) {
  const Heading = bare ? "h3" : "h2";
  return (
    <section className={bare ? "min-w-0 text-sm" : "tilo-frame p-3 text-sm"} data-testid="service-dossier-block">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <Heading className={`flex items-center gap-2 font-medium ${bare ? "text-xs" : "text-sm"}`}>
          <span aria-hidden className="size-1.5 rounded-full bg-[hsl(var(--tilo))]" />
          Dienst na verkoop
          <span className="text-muted-foreground">· {openCount} open</span>
        </Heading>
        <Link href={newHref} className="text-sm underline underline-offset-4">
          + Nieuw dossier dienst na verkoop
        </Link>
      </div>
      <table className="tilo-grid tilo-stack w-full text-base md:text-sm">
        <thead>
          <tr className="border-b text-left text-xs font-medium text-muted-foreground">
            <th className="py-2 font-medium">Nummer</th>
            <th className="py-2 font-medium">Melding</th>
            <th className="py-2 font-medium">Status</th>
            <th className="py-2 font-medium">Volgende actie</th>
            <th className="py-2 font-medium">Geplande afspraak</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-b last:border-0">
              <td className="py-2.5" data-label="Nummer">
                <Link className="font-medium underline underline-offset-4" href={`/dienst-na-verkoop/dossiers/${row.id}`}>{row.number}</Link>
              </td>
              <td className="py-2.5" data-label="Melding">{row.title}</td>
              <td className="py-2.5" data-label="Status">{row.statusLabel}</td>
              <td className="py-2.5" data-label="Volgende actie">{row.nextAction || "—"}</td>
              <td className="py-2.5" data-label="Geplande afspraak">{row.appointment || "—"}</td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={5} className="py-2.5 text-muted-foreground">Nog geen servicedossier.</td>
            </tr>
          )}
        </tbody>
      </table>
    </section>
  );
}
