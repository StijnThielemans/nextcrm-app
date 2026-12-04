import Container from "@/app/[locale]/(routes)/components/ui/Container";
import { Link } from "@/i18n/navigation";
import { requireAuthenticated } from "@/lib/authz";
import { listAssignees, listServiceDossiers } from "@/lib/service/data";
import { ORIGIN_LABEL, PRIORITY_LABEL, SERVICE_ORIGINS, SERVICE_PRIORITIES, SERVICE_STATUSES, STATUS_COLOR, STATUS_LABEL } from "@/lib/service/labels";

export default async function ServiceDossiersPage(props: {
  searchParams: Promise<{ q?: string; status?: string; origin?: string; assignee?: string; priority?: string; followUp?: string; followDate?: string; bucket?: string }>;
}) {
  const query = await props.searchParams;
  const user = await requireAuthenticated();
  const [rows, assignees] = await Promise.all([
    listServiceDossiers(user, {
      q: query.q,
      status: query.status,
      origin: query.origin,
      assigneeId: query.assignee,
      priority: query.priority,
      followUp: query.followDate || query.followUp,
      bucket: query.bucket,
    }),
    listAssignees(user),
  ]);
  return (
    <Container
      title="Alle dossiers"
      description="Zoek op nummer, klant, projectnummer of adres."
      actions={
        <span className="flex flex-wrap gap-2">
          <Link href="/dienst-na-verkoop/kaart" className="inline-flex min-h-11 items-center rounded-full bg-[hsl(var(--tilo-deep))] px-4 text-sm text-white">
            Kaart
          </Link>
          <Link href="/dienst-na-verkoop/dossiers/nieuw" className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm">
            + Nieuw dossier
          </Link>
        </span>
      }
    >
      <form className="tilo-frame mb-3 grid gap-2 p-3 md:grid-cols-6" data-testid="service-filters">
        <input name="q" defaultValue={query.q ?? ""} placeholder="Nummer, klant, project, adres" className="h-9 rounded border bg-background px-2 md:col-span-2" />
        <select name="status" defaultValue={query.status ?? ""} className="h-9 rounded border bg-background px-2">
          <option value="">Status</option>
          {SERVICE_STATUSES.map((status) => <option key={status} value={status}>{STATUS_LABEL[status]}</option>)}
        </select>
        <select name="origin" defaultValue={query.origin ?? ""} className="h-9 rounded border bg-background px-2">
          <option value="">Herkomst</option>
          {SERVICE_ORIGINS.map((origin) => <option key={origin} value={origin}>{ORIGIN_LABEL[origin]}</option>)}
        </select>
        <select name="assignee" defaultValue={query.assignee ?? ""} className="h-9 rounded border bg-background px-2">
          <option value="">Verantwoordelijke</option>
          {assignees.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
        </select>
        <select name="priority" defaultValue={query.priority ?? ""} className="h-9 rounded border bg-background px-2">
          <option value="">Prioriteit</option>
          {SERVICE_PRIORITIES.map((priority) => <option key={priority} value={priority}>{PRIORITY_LABEL[priority]}</option>)}
        </select>
        <input name="followDate" type="date" defaultValue={query.followDate ?? ""} className="h-9 rounded border bg-background px-2" aria-label="Opvolgdatum" />
        <select name="followUp" defaultValue={query.followUp === "late" || query.followUp === "today" ? query.followUp : ""} className="h-9 rounded border bg-background px-2" aria-label="Opvolgdatum snel">
          <option value="">Opvolgdatum</option>
          <option value="today">Vandaag</option>
          <option value="late">Te laat</option>
        </select>
        <button type="submit" className="h-11 rounded bg-[hsl(var(--tilo-deep))] px-3 text-base text-white md:h-9 md:text-sm">Zoeken</button>
      </form>
      <div className="tilo-frame overflow-x-auto p-3">
        <table className="tilo-grid tilo-stack w-full text-base md:text-sm" data-testid="service-table">
          <thead>
            <tr className="border-b text-left text-xs font-medium text-muted-foreground">
              <th className="py-2 font-medium">Nummer</th>
              <th className="py-2 font-medium">Klant</th>
              <th className="py-2 font-medium">Projectnummer</th>
              <th className="py-2 font-medium">Melding</th>
              <th className="py-2 font-medium">Herkomst</th>
              <th className="py-2 font-medium">Status</th>
              <th className="py-2 font-medium">Verantwoordelijke</th>
              <th className="py-2 font-medium">Volgende actie</th>
              <th className="py-2 font-medium">Opvolgdatum</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b last:border-0">
                <td className="py-2.5" data-label="Nummer">
                  <Link className="font-medium underline underline-offset-4" href={`/dienst-na-verkoop/dossiers/${row.id}`}>{row.number}</Link>
                </td>
                <td className="py-2.5" data-label="Klant">{row.customer}</td>
                <td className="py-2.5" data-label="Projectnummer">{row.projectNumber || "—"}</td>
                <td className="py-2.5" data-label="Melding">{row.title}</td>
                <td className="py-2.5" data-label="Herkomst">{row.originLabel}</td>
                <td className="py-2.5" data-label="Status" data-status={row.status}>
                  <span className="inline-flex min-h-11 items-center gap-2">
                    <span className="inline-block size-3 shrink-0 rounded-full" style={{ backgroundColor: STATUS_COLOR[row.status] }} aria-hidden />
                    {row.statusLabel}
                  </span>
                </td>
                <td className="py-2.5" data-label="Verantwoordelijke">{row.assignee || "—"}</td>
                <td className="py-2.5" data-label="Volgende actie">{row.nextAction || "—"}</td>
                <td className="py-2.5" data-label="Opvolgdatum">{row.followUpDate || "—"}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={9} className="py-2.5 text-muted-foreground">Geen dossiers.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Container>
  );
}
