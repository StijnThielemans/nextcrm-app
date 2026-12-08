import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { OpenStoredFile } from "@/components/files/OpenStoredFile";
import { linkedDossierHref } from "@/lib/sales/dossier-project-link";
import { euro } from "@/lib/sales/labels";
import { googleMapsSearchUrl } from "@/lib/sales/maps-link";
import { DossierPlanningAppointments } from "@/components/sales/DossierPlanningAppointments";
import { FollowUpTasks } from "@/components/sales/FollowUpTasks";
import type { FollowUpAssignee, FollowUpTaskRow } from "@/lib/sales/follow-up-tasks";
import type { DossierPlanningAppointment } from "@/lib/sales/planning";
import type { ProjectFollowUpLine, ProjectScreenAddress, ProjectScreenData } from "@/lib/sales/projects";
import type { RaamficheBoard } from "@/lib/projectleiding/raamfiches";
import { positieoverzichtFiles } from "@/lib/projectleiding/positieoverzicht";
import { DossierFiles } from "../../../crm/dossiers/[dossierId]/DossierFiles";
import { ProjectDossierFields } from "./ProjectDossierFields";
import { CheckInField, ProjectNotesField, ProjectSpecFields } from "./ProjectOverviewFields";
import { PlanningWorkDays } from "./PlanningWorkDays";
import { CollapsibleBlock } from "@/components/sales/CollapsibleBlock";
import { ServiceDossierBlock } from "@/components/service/ServiceDossierBlock";
import { DoelUrenBlok } from "@/components/uren/DoelUren";
import { EMPTY_DOEL_UREN } from "@/lib/uren/doel";
import type { DoelUren } from "@/lib/uren/types";
import type { ServiceBlock } from "@/lib/service/data";
import { OrderFollow } from "./OrderFollow";
import { Positieoverzicht } from "./Positieoverzicht";
import { Materiaallijst } from "./Materiaallijst";
import { Raamfiches } from "./Raamfiches";
import { bedrag, toonDatum } from "@/lib/facturatie/voorbeelden";
import { NacalculatieBlok } from "@/components/projectleiding/Nacalculatie";
import { bouwNacalculatie, bestellingenUitDocumenten, bevestigingenUitDocumenten, type NacalculatieView } from "@/lib/projectleiding/nacalculatie";
import { legeVordering, type VorderingView } from "@/lib/projectleiding/vordering";

type SalesText = Awaited<ReturnType<typeof getTranslations>>;

function text(value: string | null | undefined) {
  return value?.trim() ?? "";
}

function planDate(value: string | null) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? "");
  return match ? `${match[3]}-${match[2]}-${match[1]}` : null;
}

const barLabel = "text-sm text-muted-foreground md:text-[11px]";
const barValue = "min-w-0 text-base leading-snug break-words md:text-[13px]";

function ProjectOverviewBar({
  project,
  group,
  customerName,
  t,
  p,
}: {
  project: ProjectScreenData;
  group: string;
  customerName: ReactNode;
  t: SalesText;
  p: SalesText;
}) {
  const quotes = project.quotes.length > 0 ? project.quotes : [null];
  const fields: { field: string; label: string; value?: string | null; node?: ReactNode; testId?: string; wide?: boolean }[] = [
    { field: "name", label: t("name"), value: project.name },
    { field: "customer", label: t("customer"), value: project.customerName, node: customerName },
    { field: "contact", label: p("contact"), value: project.contactName },
    { field: "project-leader", label: p("projectLeader"), value: project.projectLeader, testId: "project-leader" },
    { field: "seller", label: t("seller"), value: project.seller, testId: "project-seller" },
    { field: "type", label: p("type"), value: group },
    { field: "price-request-date", label: t("priceRequestDate"), value: project.priceRequestDate },
    {
      field: "remark",
      label: t("remark"),
      value: project.projectRemark,
      testId: "project-remark",
      wide: true,
      node: text(project.projectRemark) ? <span className="whitespace-pre-wrap break-words">{project.projectRemark}</span> : undefined,
    },
  ];

  return (
    <div className="bg-white px-3 py-2.5 dark:bg-card" data-testid="project-overview-bar">
      <h2 className="mb-2 flex flex-wrap items-center gap-x-2 text-sm font-medium md:text-[13px]">
        <span aria-hidden className="size-1.5 rounded-full bg-[hsl(var(--tilo))]" />
        <span>{p("groupProject")}</span>
        <span className="font-normal text-muted-foreground">· {p("tabs.content")}</span>
      </h2>
      <div className="grid grid-cols-2 gap-x-4 gap-y-2 md:grid-cols-3 xl:grid-cols-4" data-testid="project-identity">
        {fields.map((item) => {
          const shown = text(item.value);
          const empty = !item.node && !shown;
          return (
            <div
              key={item.field}
              className={item.wide ? "col-span-2 min-w-0 md:col-span-3 xl:col-span-4" : "min-w-0"}
              data-field={item.field}
              data-empty={empty ? "true" : "false"}
              data-testid={item.testId}
            >
              <div className={barLabel}>{item.label}</div>
              <div className={barValue}>{empty ? <span className="text-muted-foreground">—</span> : item.node ?? shown}</div>
            </div>
          );
        })}
        <div className="col-span-2 min-w-0 md:col-span-3 xl:col-span-4">
          <CheckInField projectId={project.id} value={project.checkIn} />
        </div>
      </div>
      <div className="mt-2 border-t border-[hsl(215_14%_90%)] pt-2" data-testid="project-inhoud">
        <div className="space-y-2" data-testid="project-quotes">
          {quotes.map((quote) => (
            <div key={quote?.id ?? "none"} className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-3" data-quote-name={quote?.name}>
              <div data-field="quote" data-empty={quote ? "false" : "true"}>
                <div className={barLabel}>{t("quote")}</div>
                <div className={barValue}>
                  {quote ? (
                    <>
                      <OpenStoredFile kind="document" id={quote.pdfId} name={quote.name} mimeType="application/pdf" className="underline break-all">
                        {quote.name}
                      </OpenStoredFile>
                      {quote.won && <span className="ml-2 text-sm font-medium md:text-[11px]">{t("won")}</span>}
                    </>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </div>
              </div>
              <div data-field={quote ? `quote-date-${quote.id}` : "quote-date"} data-empty={text(quote?.date) ? "false" : "true"}>
                <div className={barLabel}>{t("date")}</div>
                <div className={barValue}>{text(quote?.date) || "—"}</div>
              </div>
              <div data-field="gross-total" data-empty={quote?.gross == null ? "true" : "false"}>
                <div className={barLabel}>{t("grossTotal")}</div>
                <div className={`${barValue} tabular-nums`} data-quote-gross={quote?.id} data-total-bruto={quote?.gross ?? ""}>
                  {quote == null || quote.gross == null ? (quote ? t("noPrice") : "—") : euro(quote.gross)}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ProjectFactuur({ factuur }: { factuur: VorderingView["factuur"] }) {
  if (!factuur) {
    return (
      <section className="tilo-frame p-3" data-testid="project-factuur" data-empty="true">
        <p className="text-sm text-muted-foreground">—</p>
      </section>
    );
  }
  return (
    <section className="tilo-frame space-y-2 p-3 text-sm" data-testid="project-factuur" data-empty="false">
      <p>
        <Link href={`/facturatie/aanmaken?factuur=${factuur.id}`} className="underline-offset-4 hover:underline" data-testid="project-factuur-nummer">
          {factuur.nummer}
        </Link>
        {" · "}{factuur.status}{" · "}{factuur.klant}
      </p>
      <p className="text-muted-foreground">{toonDatum(factuur.datum)}</p>
      <ul className="space-y-1">
        {factuur.regels.map((regel) => (
          <li key={`${factuur.id}-${regel.artikel}`}>{regel.omschrijving}</li>
        ))}
      </ul>
      {factuur.vastBedragCent != null && (
        <p className="tabular-nums" data-testid="project-factuur-bedrag">{bedrag(factuur.vastBedragCent)}</p>
      )}
    </section>
  );
}

function BlockTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="mb-2 flex items-center gap-2 text-xs font-medium">
      <span aria-hidden className="size-1.5 rounded-full bg-[hsl(var(--tilo))]" />
      {children}
    </h2>
  );
}

function choiceLabel(value: string | null | undefined, prefix: string, t: SalesText) {
  if (!value) return "";
  return t.has(`${prefix}.${value}`) ? t(`${prefix}.${value}`) : value;
}

function AddressLines({
  title,
  testId,
  lines,
}: {
  title: string;
  testId: string;
  lines: { label: string; field: string; value?: string | null; node?: ReactNode }[];
}) {
  return (
    <CollapsibleBlock title={title} testId={testId} titleClassName="text-xs font-medium" className="space-y-2 p-3">
      <dl className="space-y-1">
        {lines.map((line) => {
          const shown = text(line.value);
          const empty = !line.node && !shown;
          return (
            <div key={line.field} className="grid grid-cols-1 gap-0.5 md:grid-cols-[6.75rem_minmax(0,1fr)] md:items-baseline md:gap-2" data-field={line.field} data-empty={empty ? "true" : "false"}>
              <dt className="text-sm text-muted-foreground md:text-[11px]">{line.label}</dt>
              <dd className="min-w-0 text-base leading-snug md:text-[13px]">{empty ? <span className="text-muted-foreground">—</span> : line.node ?? shown}</dd>
            </div>
          );
        })}
      </dl>
    </CollapsibleBlock>
  );
}

function streetLink(address: ProjectScreenAddress | { street: string | null; postalCode: string | null; city: string | null; country: string | null }) {
  const street = text(address.street);
  if (!street) return null;
  const full = [address.street, address.postalCode, address.city, address.country].map((part) => text(part)).filter(Boolean).join(", ");
  const href = googleMapsSearchUrl(full);
  if (!href) return street;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="underline decoration-[hsl(var(--tilo))] underline-offset-2">
      {street}
    </a>
  );
}

function EmptyBlock({ title, testId }: { title: string; testId: string }) {
  return (
    <section className="tilo-frame min-h-32 p-3" data-testid={testId} data-empty="true">
      <BlockTitle>{title}</BlockTitle>
    </section>
  );
}

function followUpLabel(channel: string, t: SalesText) {
  if (channel === "EMAIL_OFFERTE" || channel === "EMAIL_SELLER") return t("followUpChannels.EMAIL_SELLER");
  return t.has(`followUpChannels.${channel}`) ? t(`followUpChannels.${channel}`) : channel;
}

function FollowUps({ events, nextStep, t }: { events: ProjectFollowUpLine[]; nextStep: string | null; t: SalesText }) {
  const empty = events.length === 0 && !text(nextStep);
  return (
    <section className="tilo-frame p-3" data-testid="project-follow-up" data-empty={empty ? "true" : "false"}>
      <BlockTitle>{t("followUp")}</BlockTitle>
      <div className="grid grid-cols-1 gap-0.5 md:grid-cols-[6.75rem_minmax(0,1fr)] md:items-baseline md:gap-2" data-field="next-step" data-empty={text(nextStep) ? "false" : "true"}>
        <div className="text-sm text-muted-foreground md:text-[11px]">{t("nextAction")}</div>
        <div className="min-w-0 text-base leading-snug md:text-[13px]">{text(nextStep) || "—"}</div>
      </div>
      {events.length === 0 ? (
        <p className="mt-2 text-base text-muted-foreground md:text-[13px]">{t("noFollowUp")}</p>
      ) : (
        <ul className="tilo-rows mt-2 text-base md:text-[13px]">
          {events.map((event) => (
            <li key={event.id} className="py-1.5">
              {event.at} · {followUpLabel(event.channel, t)} · {event.seller ?? "—"}
              {event.note ? ` · ${event.note}` : ""}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function GridValue({ label, field, value, testId }: { label: string; field: string; value?: string | null; testId?: string }) {
  const shown = text(value);
  return (
    <div className="grid grid-cols-1 gap-0.5 md:grid-cols-[6.75rem_minmax(0,1fr)] md:items-baseline md:gap-2" data-field={field} data-empty={shown ? "false" : "true"} data-testid={testId}>
      <div className="text-sm text-muted-foreground md:text-[11px]">{label}</div>
      <div className="min-w-0 text-base leading-snug md:text-[13px]">{shown || "—"}</div>
    </div>
  );
}


function ProjectSections({
  before,
  sections,
}: {
  before?: ReactNode;
  sections: { id: string; label: string; content: ReactNode; wide?: boolean; column?: "left" | "right" | "full"; plain?: boolean }[];
}) {
  const top = sections.filter((section) => !section.column);
  const left = sections.filter((section) => section.column === "left");
  const right = sections.filter((section) => section.column === "right");
  const full = sections.filter((section) => section.column === "full");
  const block = (section: (typeof sections)[number]) => (
    section.plain ? (
      <div key={section.id} className="tilo-frame min-w-0 p-3" data-testid={`project-section-${section.id}`}>
        {section.content}
      </div>
    ) : (
      <CollapsibleBlock
        key={section.id}
        title={section.label}
        titleId={`project-heading-${section.id}`}
        testId={`project-section-${section.id}`}
        panelTestId={`project-panel-${section.id}`}
        className={`min-w-0 space-y-2 ${!section.column && section.wide ? "xl:col-span-2" : ""}`}
        titleClassName="text-xs font-medium"
      >
        {section.content}
      </CollapsibleBlock>
    )
  );

  return (
    <div className="space-y-3" data-testid="project-sections">
      <div className="grid grid-cols-1 items-start gap-3 xl:grid-cols-2">
        {before}
        {top.map(block)}
      </div>
      <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-2" data-testid="project-columns">
        <div className="min-w-0 space-y-3" data-testid="project-column-left">
          {left.map(block)}
        </div>
        <div className="min-w-0 space-y-3" data-testid="project-column-right">
          {right.map(block)}
        </div>
        <div className="min-w-0 space-y-3 md:col-span-2" data-testid="project-column-full">
          {full.map(block)}
        </div>
      </div>
    </div>
  );
}

const emptyRaamfiches: RaamficheBoard = { status: "missing-file", documentId: null, layout: "nieuwbouw", fiches: [], checklist: [], materials: [] };

export async function ProjectScreen({
  project,
  tasks,
  assignees,
  currentUserId,
  raamfiches = emptyRaamfiches,
  serviceDossiers,
  appointments = [],
  vordering,
  uren = EMPTY_DOEL_UREN,
  nacalculatie,
}: {
  project: ProjectScreenData;
  tasks: FollowUpTaskRow[];
  assignees: FollowUpAssignee[];
  currentUserId: string;
  raamfiches?: RaamficheBoard;
  serviceDossiers?: ServiceBlock;
  appointments?: DossierPlanningAppointment[];
  vordering?: VorderingView;
  uren?: DoelUren;
  nacalculatie?: NacalculatieView;
}) {
  const t = await getTranslations("Sales");
  const p = await getTranslations("Sales.projectScreen");
  const status = t.has(`steps.${project.status}`) ? t(`steps.${project.status}`) : project.status;
  const group = choiceLabel(project.projectGroup, "groups", t);
  const customer = project.customerAddress;
  const billingAddress = project.billingAddress;
  const role = choiceLabel(customer.role, "roles", t);
  const vatChoice = choiceLabel(customer.vatChoice, "vatChoice", t);
  const customerName = project.customerId && project.customerName ? (
    <Link className="underline-offset-4 hover:underline" href={`/crm/accounts/${project.customerId}`} data-testid="project-customer">
      {project.customerName}
    </Link>
  ) : (
    project.customerName
  );
  const site = {
    street: project.siteStreet,
    postalCode: project.sitePostalCode,
    city: project.siteCity,
    country: project.siteCountry,
  };
  const dossierNumber = text(project.dossierNumber);
  const dossierHref = linkedDossierHref(project.id, dossierNumber);
  const berekening = nacalculatie ?? bouwNacalculatie({
    overzicht: null,
    bevestigingen: bevestigingenUitDocumenten(project.documents),
    bestellingen: bestellingenUitDocumenten(project.documents),
    minuten: uren.totalMinutes,
    openInklok: uren.open.length > 0,
  });
  const sheet = vordering ?? legeVordering({
    id: project.id,
    projectNumber: project.projectNumber,
    customerName: project.customerName,
    status: project.status,
  });

  return (
    <div className="space-y-3" data-testid="project-screen" data-project-number={project.projectNumber}>
      <header className="tilo-frame" data-testid="project-header">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
          <h1 className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-base font-medium md:text-sm">
            <span aria-hidden className="h-3 w-[3px] self-center rounded-full bg-[hsl(var(--tilo))]" />
            <span>{p("title")}</span>
            <span className="tabular-nums font-semibold" data-testid="project-number">{project.projectNumber}</span>
            {dossierHref && (
              <Link
                className="font-normal text-muted-foreground underline-offset-4 hover:underline"
                href={dossierHref}
                data-testid="dossier-number"
                data-dossier-number={dossierNumber}
              >
                {dossierNumber}
              </Link>
            )}
            {text(project.customerName) && <span className="font-normal" data-testid="project-customer-name">{project.customerName}</span>}
          </h1>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Link
              href={`/projectleiding/werffotos/${project.id}`}
              data-testid="project-werffotos"
              data-werffotos={project.werffotoProjectUsed ? "used" : "empty"}
              className={`inline-flex h-11 items-center rounded-md px-3 text-base font-medium text-white md:h-8 md:text-sm ${project.werffotoProjectUsed ? "bg-green-600" : "bg-red-600"}`}
            >
              {p.has("sitePhotos") ? p("sitePhotos") : "Werffoto's projectleiding"}
            </Link>
            <span className="inline-flex items-center rounded-full bg-[hsl(var(--tilo-wash))] px-2.5 py-0.5 text-xs font-medium text-[hsl(var(--tilo-ink))]" data-testid="project-status">
              {status}
            </span>
          </div>
        </div>
      </header>

      <section className="tilo-frame overflow-hidden" data-testid="project-parties">
        <ProjectOverviewBar project={project} group={group} customerName={customerName} t={t} p={p} />
        <div data-testid="project-address-row" className="tilo-cells grid-cols-1 border-t border-[hsl(215_14%_84%)] md:grid-cols-2 xl:grid-cols-4 dark:border-[hsl(210_8%_26%)]">
          <AddressLines
            title={p("customerAddress")}
            testId="customer-address"
            lines={[
              { label: t("address"), field: "customer-street", node: streetLink(customer) ?? undefined, value: customer.street },
              { label: t("postalCode"), field: "customer-postal", value: customer.postalCode },
              { label: t("city"), field: "customer-city", value: customer.city },
              { label: t("country"), field: "customer-country", value: customer.country },
              { label: t("phone"), field: "customer-phone", value: customer.phone },
              { label: t("gsm"), field: "customer-mobile", value: customer.mobile },
            ]}
          />
          <AddressLines
            title={t("siteAddress")}
            testId="site-address"
            lines={[
              { label: t("address"), field: "site-street", value: project.siteStreet, node: streetLink(site) ?? undefined },
              { label: t("postalCode"), field: "site-postal", value: project.sitePostalCode },
              { label: t("city"), field: "site-city", value: project.siteCity },
              { label: t("country"), field: "site-country", value: project.siteCountry },
            ]}
          />
          <AddressLines
            title={p("tabs.facturatie")}
            testId="billing-address"
            lines={[
              { label: t("name"), field: "billing-name", value: billingAddress.name },
              { label: t("address"), field: "billing-street", node: streetLink(billingAddress) ?? undefined, value: billingAddress.street },
              { label: t("postalCode"), field: "billing-postal", value: billingAddress.postalCode },
              { label: t("city"), field: "billing-city", value: billingAddress.city },
              { label: t("country"), field: "billing-country", value: billingAddress.country },
            ]}
          />
          <AddressLines
            title={p("tabs.contact")}
            testId="project-contact"
            lines={[
              { label: t("email"), field: "customer-email", value: customer.email },
              { label: t("vatNumber"), field: "customer-vat", value: customer.vat },
              { label: t("vat"), field: "customer-vat-choice", value: vatChoice },
              { label: t("contactType"), field: "customer-role", value: role },
            ]}
          />
        </div>
      </section>

      <DoelUrenBlok uren={uren} testId="project-uren" />

      <ProjectSections
        before={(
          <ProjectDossierFields
            project={project}
            extra={<ProjectNotesField projectId={project.id} value={project.projectNotes} />}
            product={(
              <ProjectSpecFields
                projectId={project.id}
                series={project.series}
                glass={project.glassType}
                glassNote={project.glassNote}
                glassDelivery={project.glassDelivery}
                measurementDate={project.measurementDate}
                frameColor={project.frameColor}
              />
            )}
            planning={(
              <div className="space-y-3" data-testid="project-planning">
                <div className="space-y-2">
                  <h4 className="text-xs font-medium">Afspraken</h4>
                  <DossierPlanningAppointments bare appointments={appointments} testId="project-appointments" />
                </div>
                <PlanningWorkDays
                  projectId={project.id}
                  chassis={project.chassisWorkDays}
                  glass={project.glassWorkDays}
                />
                <div data-testid="planning-dates" className="space-y-1">
                  <GridValue label={p("planStartChassis")} field="plan-start-chassis" value={planDate(project.chassisPlanStart)} testId="plan-start-chassis" />
                  <GridValue label={p("planEndChassis")} field="plan-end-chassis" value={planDate(project.chassisPlanEnd)} testId="plan-end-chassis" />
                  <GridValue label={p("planStartGlass")} field="plan-start-glass" value={planDate(project.glassPlanStart)} testId="plan-start-glass" />
                  <GridValue label={p("planEndGlass")} field="plan-end-glass" value={planDate(project.glassPlanEnd)} testId="plan-end-glass" />
                </div>
              </div>
            )}
            service={(
              <ServiceDossierBlock
                bare
                rows={serviceDossiers?.rows ?? []}
                openCount={serviceDossiers?.openCount ?? 0}
                newHref={`/dienst-na-verkoop/dossiers/nieuw?project=${project.id}${project.customerId ? `&account=${project.customerId}` : ""}&origin=site`}
              />
            )}
          />
        )}
        sections={[
          {
            id: "bestanden",
            column: "left",
            label: p("tabs.files"),
            content: (
              <section className="tilo-frame p-3" data-testid="project-files">
                <DossierFiles
                  bare
                  dossierId={project.id}
                  documents={project.documents}
                  locked={project.status === "VERLOREN"}
                />
              </section>
            ),
          },
          {
            id: "positieoverzicht",
            column: "left",
            label: p.has("positionOverview") ? p("positionOverview") : "Positieoverzicht",
            content: (
              <section className="tilo-frame p-3" data-testid="project-positieoverzicht">
                <Positieoverzicht files={positieoverzichtFiles(project.documents)} />
              </section>
            ),
          },
          {
            id: "raamfiches",
            column: "full",
            label: `${p.has("windowSheets") ? p("windowSheets") : "Raamfiches"} · ${p.has("checklist") ? p("checklist") : "Checklist na plaatsing"} · ${p.has("vordering.title") ? p("vordering.title") : "Vordering"}`,
            content: (
              <Raamfiches
                projectId={project.id}
                projectName={project.name ?? ""}
                projectNumber={project.projectNumber}
                board={raamfiches}
                locked={project.status === "VERLOREN"}
                vordering={sheet}
              />
            ),
          },
          {
            id: "materiaallijst",
            column: "right",
            label: p.has("materials") ? p("materials") : "Materiaallijst",
            content: (
              <Materiaallijst
                projectId={project.id}
                rows={raamfiches.materials}
                locked={project.status === "VERLOREN"}
              />
            ),
          },
          {
            id: "facturatie",
            column: "right",
            label: p("tabs.facturatie"),
            content: <ProjectFactuur factuur={sheet.factuur} />,
          },
          {
            id: "bestellingen",
            column: "right",
            label: p.has("orders") ? p("orders") : "Bestellingen",
            content: (
              <section className="tilo-frame p-3" data-testid="project-orders">
                <OrderFollow
                  projectId={project.id}
                  documents={project.documents}
                  locked={project.status === "VERLOREN"}
                />
              </section>
            ),
          },
          {
            id: "taken",
            column: "right",
            label: p("tabs.tasks"),
            content: (
              <section className="tilo-frame p-3" data-testid="project-tasks">
                <FollowUpTasks
                  bare
                  dossierId={project.id}
                  tasks={tasks}
                  assignees={assignees}
                  quotes={project.quotes.map((quote) => ({ id: quote.id, name: quote.name }))}
                  currentUserId={currentUserId}
                  canWrite={project.status !== "VERLOREN"}
                />
              </section>
            ),
          },
          {
            id: "comm",
            column: "right",
            label: p("tabs.mail"),
            content: <FollowUps events={project.followUps} nextStep={project.nextStep} t={t} />,
          },
          {
            id: "subprojecten",
            column: "right",
            label: p("tabs.subprojects"),
            content: <EmptyBlock title={p("tabs.subprojects")} testId="project-subprojects" />,
          },
        ]}
      />

      <NacalculatieBlok
        dossierId={project.id}
        locked={project.status === "VERLOREN"}
        view={berekening}
        modus="project"
      />
    </div>
  );
}
