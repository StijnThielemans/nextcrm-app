import Container from "@/app/[locale]/(routes)/components/ui/Container";
import { VoorbeeldDossiers } from "@/components/service/VoorbeeldDossiers";
import { Link } from "@/i18n/navigation";
import { requireAuthenticated } from "@/lib/authz";
import { serviceDashboard } from "@/lib/service/data";

export default async function ServiceDashboardPage(props: { searchParams: Promise<{ bucket?: string }> }) {
  const { bucket } = await props.searchParams;
  const user = await requireAuthenticated();
  const board = await serviceDashboard(user, bucket);
  return (
    <Container
      title="Dienst na verkoop"
      description="Servicemeldingen en interventies."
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
      <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {board.cards.map((card) => {
          const active = bucket === card.id;
          return (
            <Link
              key={card.id}
              href={active ? "/dienst-na-verkoop" : `/dienst-na-verkoop?bucket=${card.id}`}
              data-testid={`service-card-${card.id}`}
              className={`tilo-frame block px-3 py-3 ${active ? "outline outline-2 outline-[#008080]" : ""}`}
            >
              <div className="text-2xl font-semibold tabular-nums">{card.count}</div>
              <div className="text-sm">{card.label}</div>
            </Link>
          );
        })}
      </div>
      <section className="tilo-frame p-3" data-testid="service-worklist">
        <h2 className="mb-2 text-sm font-medium">Werklijst</h2>
        <table className="tilo-grid w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs font-medium text-muted-foreground">
              <th className="py-2 font-medium">Klant</th>
              <th className="py-2 font-medium">Project</th>
              <th className="py-2 font-medium">Verantwoordelijke</th>
              <th className="py-2 font-medium">Volgende actie</th>
              <th className="py-2 font-medium">Opvolgdatum</th>
            </tr>
          </thead>
          <tbody>
            {board.work.map((row) => (
              <tr key={row.id} className="border-b last:border-0">
                <td className="py-2.5">
                  <Link className="underline underline-offset-4" href={`/dienst-na-verkoop/dossiers/${row.id}`}>{row.customer}</Link>
                </td>
                <td className="py-2.5">{row.projectNumber || "—"}</td>
                <td className="py-2.5">{row.assignee || "—"}</td>
                <td className="py-2.5">{row.nextAction || "—"}</td>
                <td className="py-2.5">{row.followUpDate || "—"}</td>
              </tr>
            ))}
            {board.work.length === 0 && (
              <tr>
                <td colSpan={5} className="py-2.5 text-muted-foreground">Niets in deze lijst.</td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
      <VoorbeeldDossiers />
    </Container>
  );
}
