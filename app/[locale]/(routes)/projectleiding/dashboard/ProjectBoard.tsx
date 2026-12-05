import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { requireAuthenticated } from "@/lib/authz";
import { listProjectbox } from "@/lib/sales/projectbox-data";
import { summarizeProjectbox } from "@/lib/sales/projectbox";
import { getProjectDashboard, type ProjectBoardRow } from "@/lib/sales/projects";

function show(value: string | null | undefined) {
  const text = value?.trim() ?? "";
  return text || "—";
}

type SalesText = Awaited<ReturnType<typeof getTranslations>>;

function ProjectRow({ project, t }: { project: ProjectBoardRow; t: SalesText }) {
  const status = t.has(`steps.${project.status}`) ? t(`steps.${project.status}`) : project.status;
  return (
    <li data-testid="project-board-card" data-project-number={project.projectNumber} data-dossier-number={project.dossierNumber ?? ""}>
      <Link
        className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 py-2 hover:text-[hsl(var(--tilo-ink))]"
        href={`/projectleiding/projecten/${project.id}`}
      >
        <span className="tabular-nums" data-testid="project-number">{project.projectNumber}</span>
        <span className="min-w-0 flex-1">{show(project.name)}</span>
        <span className="min-w-0 text-muted-foreground">{show(project.customer)}</span>
        <span className="text-muted-foreground" data-testid="project-seller">{show(project.seller)}</span>
        <span className="inline-flex items-center rounded-full bg-[hsl(var(--tilo-wash))] px-2.5 py-0.5 text-xs font-medium text-[hsl(var(--tilo-ink))]" data-testid="project-status">
          {status}
        </span>
      </Link>
      {project.dossierNumber && (
        <Link className="pb-2 text-xs text-muted-foreground underline-offset-4 hover:underline" href={`/crm/dossiers/${project.id}`} data-testid="project-dossier-number">
          {project.dossierNumber}
        </Link>
      )}
    </li>
  );
}

export async function ProjectBoard() {
  const user = await requireAuthenticated();
  const t = await getTranslations("Sales");
  const board = await getProjectDashboard(user);
  const box = summarizeProjectbox(await listProjectbox(user));
  const cards = [
    [t("projectCount"), String(board.projectCount)],
    [t("projectsThisMonth"), String(board.newThisMonth)],
    [t("wonWithoutProject"), String(board.wonWithoutProjectCount)],
  ];
  return (
    <div className="space-y-4" data-testid="project-dashboard">
      <dl className="tilo-frame tilo-cells grid-cols-1 sm:grid-cols-3">
        {cards.map(([label, value]) => (
          <div key={label} className="min-w-0 px-5 py-4">
            <dt className="text-[0.75rem] text-muted-foreground">{label}</dt>
            <dd className="mt-1.5 text-[1.65rem] font-medium tabular-nums leading-none tracking-tight">{value}</dd>
          </div>
        ))}
      </dl>
      <section className="tilo-frame px-5 py-4" data-testid="projectbox-summary">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="flex items-center gap-2 text-sm font-medium">
            <span aria-hidden className="size-1.5 rounded-full bg-[hsl(var(--tilo))]" />
            {t("projectboxCount")}
          </h2>
          <Link href="/projectleiding/projectbox" className="text-sm underline-offset-4 hover:underline" data-testid="projectbox-count">
            {box.count}
          </Link>
        </div>
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm" data-testid="projectbox-assignment">
          {box.leaders.map((leader) => (
            <li key={leader.name} data-leader={leader.name}>
              <span>{leader.name}</span>{" "}
              <span className="tabular-nums">{leader.count}</span>
            </li>
          ))}
          <li data-leader="unassigned">
            <span>{t("projectboxUnassigned")}</span>{" "}
            <span className="tabular-nums">{box.unassigned}</span>
          </li>
        </ul>
      </section>
      <section className="tilo-frame px-5 py-4" aria-label={t("recentProjects")}>
        <h2 className="mb-1 flex items-center gap-2 text-sm font-medium">
          <span aria-hidden className="size-1.5 rounded-full bg-[hsl(var(--tilo))]" />
          {t("recentProjects")}
        </h2>
        {board.projects.length === 0 ? (
          <p className="py-3 text-sm text-muted-foreground">{t("noProjects")}</p>
        ) : (
          <ul className="tilo-rows text-sm">
            {board.projects.map((project) => <ProjectRow key={project.id} project={project} t={t} />)}
          </ul>
        )}
      </section>
      <section className="tilo-frame p-4">
        <h2 className="mb-1 flex items-center gap-2 text-sm font-medium">
          <span aria-hidden className="size-1.5 rounded-full bg-[hsl(var(--tilo))]" />
          {t("wonWithoutProject")}
        </h2>
        {board.wonWithoutProject.length === 0 ? (
          <p className="py-3 text-sm text-muted-foreground">{t("wonWaitingEmpty")}</p>
        ) : (
          <ul className="tilo-rows text-sm">
            {board.wonWithoutProject.map((dossier) => (
              <li key={dossier.id}>
                <Link className="flex min-h-12 items-center gap-3 hover:text-[hsl(var(--tilo-ink))]" href={`/crm/dossiers/${dossier.id}`}>
                  <span className="tabular-nums">{dossier.number}</span>
                  <span className="min-w-0 flex-1">{dossier.name || dossier.customer}</span>
                  <span className="text-muted-foreground">{dossier.seller}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
