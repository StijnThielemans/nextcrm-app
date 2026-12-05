import type { ReactNode } from "react";
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { requireAuthenticated } from "@/lib/authz";
import { sellerFilterParam, type AmountStat, type CountStat, type DashboardCopy } from "@/lib/sales/dashboard-view";
import { euro } from "@/lib/sales/labels";
import { listRecentOpens } from "@/lib/sales/recent-opens";
import { FollowUpTasks } from "@/components/sales/FollowUpTasks";
import { listMyFollowUpTasks } from "@/lib/sales/follow-up-tasks";
import { getSalesDashboardView, listSalesTasks, type SalesTaskLists } from "@/lib/sales/service";
import { DashboardFilters } from "./DashboardFilters";
import { NewCustomerButton } from "./NewCustomerButton";
import { RevenueChart } from "./SalesCharts";

export async function SalesHeaderActions() {
  const t = await getTranslations("Sales");
  return (
    <div className="flex flex-wrap gap-2">
      <Link href="/crm/aanvraag" className="inline-flex h-9 items-center rounded-full bg-primary px-4 text-sm text-primary-foreground">
        {t("newRequestPlus")}
      </Link>
      <NewCustomerButton
        label={`+ ${t("newCustomer")}`}
        title={t("newCustomer")}
        description={t("customerFieldsDescription")}
      />
      <Link href="/crm/dossiers" className="inline-flex h-9 items-center rounded-full border border-border px-4 text-sm">
        {t("dossiers")}
      </Link>
    </div>
  );
}

function one(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

type SalesText = (key: string, values?: Record<string, string | number>) => string;

function dateLocale(locale: string): string {
  if (locale === "nl") return "nl-BE";
  if (locale === "fr") return "fr-BE";
  return "en-GB";
}

function dayLabel(iso: string, locale: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat(dateLocale(locale), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(year, month - 1, day)),
  );
}

function signedPct(value: number | null, locale: string): string | null {
  if (value == null) return null;
  const text = new Intl.NumberFormat(dateLocale(locale), { maximumFractionDigits: 1, signDisplay: "exceptZero" }).format(value);
  return `${text} %`;
}

function moneyCompare(stat: AmountStat, t: SalesText, locale: string): string {
  const previous = stat.previousAmount == null ? t("dashNone") : euro(stat.previousAmount);
  const delta = signedPct(stat.delta, locale);
  return t("dashPrevious", { value: delta ? `${previous} (${delta})` : previous });
}

function countCompare(stat: CountStat, t: SalesText, locale: string): string {
  const delta = signedPct(stat.delta, locale);
  const value = delta ? `${stat.previousCount} (${delta})` : String(stat.previousCount);
  return t("dashPrevious", { value });
}

function word(t: SalesText, count: number): string {
  return count === 1 ? t("dashDossier") : t("dashDossiers");
}

function dashboardCopy(t: SalesText): DashboardCopy {
  return {
    amountLabel: t("dashAmount"),
    noSeller: t("dashNoSeller"),
    postal: (code) => t("dashPostal", { code }),
    withoutPlace: t("dashWithoutPlace"),
    rankingEmpty: t("dashRankingEmpty"),
    rankingSelf: t("dashRankingSelf"),
    barsNoOthers: t("dashBarsNoOthers"),
    barsNone: t("dashBarsNone"),
    regionNoRequests: t("dashRegionNoRequests"),
    regionNoPlace: t("dashRegionNoPlace"),
    followLong: t("dashFollowLong"),
    followMedian: (amount) => t("dashFollowMedian", { amount }),
    momentumWon: (amount, previous) => t("dashMomentumWon", { amount, previous: previous ? t("dashMomentumPrevious", { amount: previous }) : "" }),
    momentumWonUnpriced: (count) => t("dashWonUnpriced", { count, word: word(t, count) }),
    momentumWonLost: (won, lost) => t("dashWonLostLine", { won, lost, wonWord: word(t, won), lostWord: word(t, lost) }),
    momentumConversion: (percent, closed) => t("dashConversionLine", { percent, closed }),
    momentumOpen: (count, amount) => (
      amount == null
        ? t("dashOpenUnpriced", { count, word: count === 1 ? t("dashQuote") : t("dashQuotes") })
        : t("dashOpenPriced", { count, word: count === 1 ? t("dashQuote") : t("dashQuotes"), amount })
    ),
    momentumNone: t("dashMomentumNone"),
    recordEmpty: t("dashRecordEmpty"),
  };
}

function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="mb-2 flex items-center gap-2 text-sm font-medium">
      <span aria-hidden className="size-1.5 rounded-full bg-[hsl(var(--tilo))]" />
      {children}
    </h2>
  );
}

function Kpi({
  testId,
  label,
  value,
  detail,
  compare,
}: {
  testId: string;
  label: string;
  value: string;
  detail: string;
  compare: string;
}) {
  return (
    <div className="min-w-0 px-4 py-3.5" data-testid={testId}>
      <dt className="text-[0.72rem] text-muted-foreground">{label}</dt>
      <dd className="mt-1.5 text-[1.45rem] font-medium tabular-nums leading-none tracking-tight">{value}</dd>
      <p className="mt-2 text-xs leading-snug text-muted-foreground">{detail}</p>
      <p className="mt-1 text-xs tabular-nums text-muted-foreground">{compare}</p>
    </div>
  );
}

function amountValue(stat: AmountStat, t: SalesText): string {
  if (stat.amount != null) return euro(stat.amount);
  if (stat.count === 0) return "—";
  return t("dashNoPrice");
}

function unpricedNote(count: number, t: SalesText): string {
  if (count <= 0) return "";
  return count === 1 ? t("dashUnpricedOne") : t("dashUnpricedMany", { count });
}

const MEDALS = ["#c6a15b", "#9aa3ad", "#a97142"];

export async function SalesDashboard({
  query = {},
}: {
  query?: Record<string, string | string[] | undefined>;
}) {
  const user = await requireAuthenticated();
  const t = await getTranslations("Sales");
  const locale = await getLocale();
  const text = t as unknown as SalesText;
  const periode = one(query.periode);
  const van = one(query.van);
  const tot = one(query.tot);
  const verkoper = one(query.verkoper);
  const [model, recent, tasks, mine] = await Promise.all([
    getSalesDashboardView(user, { periode, van, tot, verkoper }, new Date(), dashboardCopy(text)),
    listRecentOpens(user),
    listSalesTasks(user),
    listMyFollowUpTasks(user),
  ]);
  const selectedSeller = sellerFilterParam(user, verkoper);
  const taskColumns: { kind: keyof SalesTaskLists; title: string }[] = [
    { kind: "toMake", title: t("tasksToMake") },
    { kind: "inProgress", title: t("tasksInProgress") },
    { kind: "followUp", title: t("tasksFollowUp") },
  ];
  const maxOutcome = Math.max(model.wonLost.wonCount, model.wonLost.lostCount, 1);

  return (
    <div className="space-y-4" data-testid="sales-dashboard">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <DashboardFilters
          preset={model.preset}
          from={model.preset === "aangepast" ? model.start : (van ?? model.start)}
          to={model.preset === "aangepast" ? model.end : (tot ?? model.end)}
          seller={selectedSeller === "none" ? "geen" : (selectedSeller ?? "")}
          canFilter={model.canSeeOthers}
        />
        <p className="text-xs text-muted-foreground" data-testid="dashboard-range">
          {dayLabel(model.start, locale)} – {dayLabel(model.end, locale)}
          <span className="mx-1.5">·</span>
          {model.amountLabel}
        </p>
      </div>

      <dl className="tilo-frame tilo-cells grid-cols-1 sm:grid-cols-2 xl:grid-cols-3" data-testid="dashboard-kpis">
        <Kpi
          testId="kpi-sold"
          label={t("dashSold")}
          value={amountValue(model.sold, text)}
          detail={
            model.sold.count === 0
              ? t("dashNoWon")
              : t("dashWonCount", { count: model.sold.count, word: word(text, model.sold.count), note: unpricedNote(model.sold.unpriced, text) })
          }
          compare={moneyCompare(model.sold, text, locale)}
        />
        <Kpi
          testId="kpi-open"
          label={t("dashOpen")}
          value={amountValue(model.open, text)}
          detail={
            model.open.count === 0
              ? t("dashNoOpen")
              : t("dashOpenCount", { count: model.open.count, note: unpricedNote(model.open.unpriced, text) })
          }
          compare={moneyCompare(model.open, text, locale)}
        />
        <Kpi
          testId="kpi-won"
          label={t("dashWonDossiers")}
          value={String(model.won.count)}
          detail={t("dashWonDetail")}
          compare={countCompare(model.won, text, locale)}
        />
        <Kpi
          testId="kpi-conversion"
          label={t("dashConversion")}
          value={model.conversion.percent == null ? "—" : `${new Intl.NumberFormat(dateLocale(locale), { maximumFractionDigits: 1 }).format(model.conversion.percent)} %`}
          detail={
            model.conversion.closed === 0
              ? t("dashNoClosed")
              : t("dashClosedOf", { won: model.conversion.won, closed: model.conversion.closed })
          }
          compare={
            model.conversion.previousClosed === 0 || model.conversion.previousPercent == null
              ? t("dashPreviousNoneClosed")
              : t("dashPrevious", { value: `${new Intl.NumberFormat(dateLocale(locale), { maximumFractionDigits: 1 }).format(model.conversion.previousPercent)} %` })
          }
        />
        <Kpi
          testId="kpi-average"
          label={t("dashAverage")}
          value={model.average.amount == null ? "—" : euro(model.average.amount)}
          detail={
            model.average.priced === 0
              ? t("dashNoAverage")
              : t("dashAverageOf", { count: model.average.priced, word: word(text, model.average.priced) })
          }
          compare={
            model.average.previousAmount == null
              ? t("dashPrevious", { value: t("dashNone") })
              : t("dashPrevious", { value: `${euro(model.average.previousAmount)}${signedPct(model.average.delta, locale) ? ` (${signedPct(model.average.delta, locale)})` : ""}` })
          }
        />
        <Kpi
          testId="kpi-new"
          label={t("dashNew")}
          value={amountValue(model.fresh, text)}
          detail={
            model.fresh.count === 0
              ? t("dashNoNew")
              : t("dashNewCount", { count: model.fresh.count, word: model.fresh.count === 1 ? t("dashFreshOne") : t("dashFreshMany"), note: unpricedNote(model.fresh.unpriced, text) })
          }
          compare={moneyCompare(model.fresh, text, locale)}
        />
      </dl>

      <section className="tilo-frame px-4 py-3" data-testid="dashboard-momentum">
        <SectionTitle>{t("dashMomentumTitle")}</SectionTitle>
        <ul className="space-y-1 text-sm">
          {model.momentum.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </section>

      <section className="tilo-frame p-4" data-testid="revenue-chart">
        <SectionTitle>{t("dashSold")}</SectionTitle>
        <p className="mb-3 text-xs text-muted-foreground">{t("dashChartHint")}</p>
        {model.chart.empty ? (
          <p className="py-8 text-sm text-muted-foreground">{t("dashChartEmpty")}</p>
        ) : (
          <RevenueChart points={model.chart.points} />
        )}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="tilo-frame p-4" data-testid="dashboard-ranking">
          <SectionTitle>{t("dashTopSellers")}</SectionTitle>
          {model.ranking.empty ? (
            <p className="py-3 text-sm text-muted-foreground">{model.ranking.empty}</p>
          ) : (
            <ol className="space-y-2">
              {model.ranking.rows.map((row, index) => (
                <li key={row.seller} className="flex items-center gap-3 text-sm" data-testid={`rank-${index + 1}`}>
                  <span
                    aria-hidden
                    className="inline-flex size-6 items-center justify-center rounded-full text-xs font-medium text-white"
                    style={{ background: MEDALS[index] ?? MEDALS[2] }}
                  >
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{row.seller}</span>
                  <span className="tabular-nums">{euro(row.amount)}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
        <section className="tilo-frame p-4" data-testid="dashboard-won-lost">
          <SectionTitle>{t("dashWonAndLost")}</SectionTitle>
          {model.wonLost.wonCount === 0 && model.wonLost.lostCount === 0 ? (
            <p className="py-3 text-sm text-muted-foreground">{t("dashNoClosedPeriod")}</p>
          ) : (
            <div className="space-y-3 text-sm">
              <Outcome label={t("dashWonWord")} count={model.wonLost.wonCount} amount={model.wonLost.wonAmount} unpriced={model.wonLost.wonUnpriced} width={(model.wonLost.wonCount / maxOutcome) * 100} dossier={text} />
              <Outcome label={t("dashLostWord")} count={model.wonLost.lostCount} amount={model.wonLost.lostAmount} unpriced={model.wonLost.lostUnpriced} width={(model.wonLost.lostCount / maxOutcome) * 100} dossier={text} />
            </div>
          )}
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="tilo-frame p-4" data-testid="dashboard-record">
          <SectionTitle>{t("dashRecord")}</SectionTitle>
          {model.record ? (
            <p className="text-sm">
              {t("dashRecordHighest")} <span className="tabular-nums font-medium">{euro(model.record.amount)}</span>
              {model.record.number ? ` · ${model.record.number}` : ""}
              {model.record.customer ? ` · ${model.record.customer}` : ""}
              {model.record.date ? ` · ${dayLabel(model.record.date, locale)}` : ""}
            </p>
          ) : (
            <p className="py-3 text-sm text-muted-foreground">{model.recordEmpty}</p>
          )}
        </section>
        <section className="tilo-frame p-4" data-testid="dashboard-region">
          <SectionTitle>{t("dashPlace")}</SectionTitle>
          <p className="mb-2 text-xs text-muted-foreground">{t("dashPlaceHint")}</p>
          {model.region.empty ? (
            <p className="py-3 text-sm text-muted-foreground">{model.region.empty}</p>
          ) : (
            <ul className="tilo-rows text-sm">
              {model.region.rows.map((row) => (
                <li key={row.label} className="flex items-center justify-between gap-3 py-2" data-testid={`region-${row.label}`}>
                  <span>{row.label}</span>
                  <span className="tabular-nums text-muted-foreground">
                    {row.count} {word(text, row.count)}
                    {row.wonAmount != null ? ` · ${euro(row.wonAmount)}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="tilo-frame p-4" data-testid="dashboard-seller-bars">
        <SectionTitle>{t("dashBySeller")}</SectionTitle>
        {model.bars.empty ? (
          <p className="py-3 text-sm text-muted-foreground">{model.bars.empty}</p>
        ) : (
          <>
            {model.bars.mode === "self" && (
              <p className="mb-2 text-xs text-muted-foreground">{t("dashSelfOnly")}</p>
            )}
            <SellerBarList rows={model.bars.rows} />
          </>
        )}
      </section>

      <section className="tilo-frame p-4" data-testid="dashboard-follow-up">
        <SectionTitle>{t("dashFollowTitle")}</SectionTitle>
        <p className="mb-2 text-xs text-muted-foreground">{t("dashFollowHint")}</p>
        {model.followUp.length === 0 ? (
          <p className="py-3 text-sm text-muted-foreground">{t("dashFollowEmpty")}</p>
        ) : (
          <ul className="tilo-rows text-sm">
            {model.followUp.map((row) => (
              <li key={row.id}>
                <Link
                  href={`/crm/dossiers/${row.id}`}
                  className="grid gap-1 px-1 py-2.5 hover:text-[hsl(var(--tilo-ink))] sm:grid-cols-[1.1fr_1.4fr_auto_auto_auto_auto] sm:items-center sm:gap-3"
                  data-testid="follow-up-row"
                >
                  <span className="truncate">{row.customer}</span>
                  <span className="truncate">{row.number}</span>
                  <span className="tabular-nums">{row.amount == null ? t("dashNoPrice") : euro(row.amount)}</span>
                  <span className="tabular-nums text-muted-foreground">{dayLabel(row.date, locale)}</span>
                  <span className="tabular-nums text-muted-foreground">{row.daysOpen} d</span>
                  <span className="truncate text-muted-foreground">{row.seller?.trim() || "—"}</span>
                  {row.notes.length > 0 && <span className="text-xs text-muted-foreground sm:col-span-6">{row.notes.join(" ")}</span>}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <FollowUpTasks tasks={mine} assignees={[]} quotes={[]} currentUserId={user.id} canWrite={false} mine />

      <div className="grid gap-4 lg:grid-cols-3" data-testid="sales-tasks">
        {taskColumns.map((column) => (
          <section key={column.kind} className="tilo-frame min-w-0 p-4" data-testid={`sales-task-${column.kind}`}>
            <SectionTitle>{column.title}</SectionTitle>
            {tasks[column.kind].length === 0 ? (
              <p className="py-3 text-sm text-muted-foreground">{t("tasksEmpty")}</p>
            ) : (
              <ul className="tilo-rows max-h-72 overflow-y-auto text-sm">
                {tasks[column.kind].map((task) => (
                  <li key={task.id}>
                    <Link
                      className="flex min-h-11 items-center hover:text-[hsl(var(--tilo-ink))]"
                      href={task.href}
                      data-testid={task.request ? "sales-task-request" : "sales-task-row"}
                    >
                      {task.request
                        ? t("tasksDistributed", { sender: task.request.sender, subject: task.request.subject })
                        : task.label}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="tilo-frame p-4">
          <SectionTitle>{t("recentCustomers")}</SectionTitle>
          {recent.customers.length === 0 ? (
            <p className="py-3 text-sm text-muted-foreground">{t("nothingOpened")}</p>
          ) : (
            <ul className="tilo-rows text-sm">
              {recent.customers.map((customer) => (
                <li key={customer.id}>
                  <Link className="flex h-12 items-center hover:text-[hsl(var(--tilo-ink))]" href={`/crm/accounts/${customer.id}`}>{customer.name}</Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="tilo-frame p-4">
          <SectionTitle>{t("recentDossiers")}</SectionTitle>
          {recent.dossiers.length === 0 ? (
            <p className="py-3 text-sm text-muted-foreground">{t("nothingOpened")}</p>
          ) : (
            <ul className="tilo-rows text-sm">
              {recent.dossiers.map((dossier) => (
                <li key={dossier.id}>
                  <Link className="flex h-12 items-center hover:text-[hsl(var(--tilo-ink))]" href={`/crm/dossiers/${dossier.id}`}>{dossier.label}</Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

function SellerBarList({ rows }: { rows: { seller: string; amount: number }[] }) {
  const list = Array.isArray(rows) ? rows.filter((row) => row != null && Number.isFinite(row.amount)) : [];
  let max = 1;
  for (const row of list) if (row.amount > max) max = row.amount;
  return (
    <ul className="space-y-2.5">
      {list.map((row) => (
        <li key={row.seller} className="grid grid-cols-[9.5rem_1fr_auto] items-center gap-3 text-sm" data-testid="seller-bar">
          <span className="truncate">{row.seller}</span>
          <span className="h-2 overflow-hidden rounded-full bg-[hsl(215_16%_90%)] dark:bg-[hsl(210_8%_24%)]">
            <span
              className="block h-full rounded-full bg-[hsl(var(--tilo-deep))]"
              style={{ width: `${Math.max(4, (row.amount / max) * 100)}%` }}
            />
          </span>
          <span className="tabular-nums">{euro(row.amount)}</span>
        </li>
      ))}
    </ul>
  );
}

function Outcome({
  label,
  count,
  amount,
  unpriced,
  width,
  dossier,
}: {
  label: string;
  count: number;
  amount: number | null;
  unpriced: number;
  width: number;
  dossier: SalesText;
}) {
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-3">
        <span>{label}</span>
        <span className="tabular-nums">
          {count} {word(dossier, count)}
          {amount != null ? ` · ${euro(amount)}` : ""}
          {unpriced > 0 ? (amount == null ? dossier("dashNoGross") : dossier("dashUnpricedMany", { count: unpriced })) : ""}
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-[hsl(215_16%_90%)] dark:bg-[hsl(210_8%_24%)]">
        <div className="h-full rounded-full bg-[hsl(var(--tilo))]" style={{ width: `${width}%` }} />
      </div>
    </div>
  );
}
