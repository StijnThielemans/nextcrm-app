import { getTranslations } from "next-intl/server";
import Container from "@/app/[locale]/(routes)/components/ui/Container";
import { Link } from "@/i18n/navigation";
import { requireAuthenticated } from "@/lib/authz";
import { listAssignees, listServiceDossiers } from "@/lib/service/data";
import { SERVICE_ORIGINS, SERVICE_PRIORITIES, SERVICE_STATUSES, STATUS_COLOR } from "@/lib/service/labels";

export default async function ServiceDossiersPage(props: {
  searchParams: Promise<{ q?: string; status?: string; origin?: string; assignee?: string; priority?: string; followUp?: string; followDate?: string; bucket?: string }>;
}) {
  const query = await props.searchParams;
  const t = await getTranslations("Service");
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
      title={t("allDossiers")}
      description={t("searchHint")}
      actions={
        <span className="flex flex-wrap gap-2">
          <Link href="/dienst-na-verkoop/kaart" className="inline-flex min-h-11 items-center rounded-full bg-[hsl(var(--tilo-deep))] px-4 text-sm text-white">
            {t("map")}
          </Link>
          <Link href="/dienst-na-verkoop/dossiers/nieuw" className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm">
            {t("newDossier")}
          </Link>
        </span>
      }
    >
      <form className="tilo-frame mb-3 grid gap-2 p-3 md:grid-cols-6" data-testid="service-filters">
        <input name="q" defaultValue={query.q ?? ""} placeholder={t("searchPlaceholder")} className="h-9 rounded border bg-background px-2 md:col-span-2" />
        <select name="status" defaultValue={query.status ?? ""} className="h-9 rounded border bg-background px-2">
          <option value="">{t("status")}</option>
          {SERVICE_STATUSES.map((status) => <option key={status} value={status}>{t(`status.${status}`)}</option>)}
        </select>
        <select name="origin" defaultValue={query.origin ?? ""} className="h-9 rounded border bg-background px-2">
          <option value="">{t("origin")}</option>
          {SERVICE_ORIGINS.map((origin) => <option key={origin} value={origin}>{t(`origin.${origin}`)}</option>)}
        </select>
        <select name="assignee" defaultValue={query.assignee ?? ""} className="h-9 rounded border bg-background px-2">
          <option value="">{t("assignee")}</option>
          {assignees.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
        </select>
        <select name="priority" defaultValue={query.priority ?? ""} className="h-9 rounded border bg-background px-2">
          <option value="">{t("priority")}</option>
          {SERVICE_PRIORITIES.map((priority) => <option key={priority} value={priority}>{t(`priority.${priority}`)}</option>)}
        </select>
        <input name="followDate" type="date" defaultValue={query.followDate ?? ""} className="h-9 rounded border bg-background px-2" aria-label={t("followDate")} />
        <select name="followUp" defaultValue={query.followUp === "late" || query.followUp === "today" ? query.followUp : ""} className="h-9 rounded border bg-background px-2" aria-label={t("followQuick")}>
          <option value="">{t("followDate")}</option>
          <option value="today">{t("today")}</option>
          <option value="late">{t("late")}</option>
        </select>
        <button type="submit" className="h-11 rounded bg-[hsl(var(--tilo-deep))] px-3 text-base text-white md:h-9 md:text-sm">{t("search")}</button>
      </form>
      <div className="tilo-frame overflow-x-auto p-3">
        <table className="tilo-grid tilo-stack w-full text-base md:text-sm" data-testid="service-table">
          <thead>
            <tr className="border-b text-left text-xs font-medium text-muted-foreground">
              <th className="py-2 font-medium">{t("number")}</th>
              <th className="py-2 font-medium">{t("customer")}</th>
              <th className="py-2 font-medium">{t("projectNumber")}</th>
              <th className="py-2 font-medium">{t("report")}</th>
              <th className="py-2 font-medium">{t("origin")}</th>
              <th className="py-2 font-medium">{t("status")}</th>
              <th className="py-2 font-medium">{t("assignee")}</th>
              <th className="py-2 font-medium">{t("nextAction")}</th>
              <th className="py-2 font-medium">{t("followDate")}</th>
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
                <td className="py-2.5" data-label={t("origin")}>{t(`origin.${row.origin}`)}</td>
                <td className="py-2.5" data-label="Status" data-status={row.status}>
                  <span className="inline-flex min-h-11 items-center gap-2">
                    <span className="inline-block size-3 shrink-0 rounded-full" style={{ backgroundColor: STATUS_COLOR[row.status] }} aria-hidden />
                    {t(`status.${row.status}`)}
                  </span>
                </td>
                <td className="py-2.5" data-label="Verantwoordelijke">{row.assignee || "—"}</td>
                <td className="py-2.5" data-label="Volgende actie">{row.nextAction || "—"}</td>
                <td className="py-2.5" data-label="Opvolgdatum">{row.followUpDate || "—"}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={9} className="py-2.5 text-muted-foreground">{t("noDossiers")}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Container>
  );
}
