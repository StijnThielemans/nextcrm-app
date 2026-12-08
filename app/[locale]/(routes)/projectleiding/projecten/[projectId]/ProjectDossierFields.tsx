"use client";

import { Fragment, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { CollapsibleBlock } from "@/components/sales/CollapsibleBlock";
import { setInstallationCrewAction, setProjectOverviewAction } from "@/actions/crm/sales/actions";
import {
  FINISHES,
  INSTALLATION_CREW,
  TRUCK_LABELS,
  installationCrewLabel,
  MOTOR_DRIVES,
  NOTE_MAX,
  SHADING_BRANDS,
  TECH_MAX,
  TRUCKS,
  type CylinderId,
  type FinishId,
  type HandleId,
  type InstallationCrewId,
  type MotorDriveId,
  type PullId,
  type ShadingBrandId,
  type SlidingHandleId,
  type TruckId,
} from "@/lib/sales/project-overview";
import type { ProjectScreenData } from "@/lib/sales/projects";

const labelClass = "text-sm text-muted-foreground md:text-[11px]";
const control =
  "h-11 w-full rounded-md border border-[hsl(215_16%_76%)] bg-transparent px-2 text-base outline-none focus:border-[hsl(var(--tilo))] disabled:opacity-60 md:h-7 md:text-[13px]";
const line = "grid grid-cols-1 gap-0.5 md:grid-cols-[6.75rem_minmax(0,1fr)] md:items-baseline md:gap-2";
const cell = "min-w-0 bg-white p-3 dark:bg-card";

type Draft = {
  truck: TruckId | "";
  parkingBan: string;
  aerialPlatform: string;
  spider: string;
  movingLift: string;
  finishes: FinishId[];
  trafficSigns: boolean;
  hasScreens: boolean;
  hasShutters: boolean;
  screenFabric: string;
  screenMotor: MotorDriveId | "";
  screenBrand: ShadingBrandId | "";
  shutterSlat: string;
  shutterMotor: MotorDriveId | "";
  shutterBrand: ShadingBrandId | "";
  handle: HandleId | "";
  handleNote: string;
  pull: PullId | "";
  pullNote: string;
  cylinder: CylinderId | "";
  cylinderKeyedAlike: boolean;
  slidingHandle: SlidingHandleId | "";
  slidingHandleButton: boolean;
  techEpb: string;
  techAcoustics: string;
  techSpec: string;
};

function draftFrom(project: ProjectScreenData): Draft {
  return {
    truck: project.truck ?? "",
    parkingBan: project.parkingBan ?? "",
    aerialPlatform: project.aerialPlatform ?? "",
    spider: project.spider ?? "",
    movingLift: project.movingLift ?? "",
    finishes: project.finishes,
    trafficSigns: project.trafficSigns,
    hasScreens: project.hasScreens,
    hasShutters: project.hasShutters,
    screenFabric: project.screenFabric ?? "",
    screenMotor: project.screenMotor ?? "",
    screenBrand: project.screenBrand ?? "",
    shutterSlat: project.shutterSlat ?? "",
    shutterMotor: project.shutterMotor ?? "",
    shutterBrand: project.shutterBrand ?? "",
    handle: project.handle ?? "",
    handleNote: project.handleNote ?? "",
    pull: project.pull ?? "",
    pullNote: project.pullNote ?? "",
    cylinder: project.cylinder ?? "",
    cylinderKeyedAlike: project.cylinderKeyedAlike,
    slidingHandle: project.slidingHandle ?? "",
    slidingHandleButton: project.slidingHandleButton,
    techEpb: project.techEpb ?? "",
    techAcoustics: project.techAcoustics ?? "",
    techSpec: project.techSpec ?? "",
  };
}

function sameDraft(left: Draft, right: Draft) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function keyedSlot(key: string, node: ReactNode) {
  if (node == null || typeof node === "boolean") return null;
  return <Fragment key={key}>{node}</Fragment>;
}

function planDate(value: string | null) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? "");
  return match ? `${match[3]}-${match[2]}-${match[1]}` : null;
}

function placementLabel(start: string | null, end: string | null) {
  const from = planDate(start);
  const to = planDate(end);
  if (!from) return null;
  if (!to || from === to) return from;
  return `${from} – ${to}`;
}

type FieldBlock = "algemeen" | "plaatsing";

function Block({ id, label, wide, children }: { id: string; label: string; wide?: boolean; children: ReactNode }) {
  return (
    <CollapsibleBlock
      title={label}
      titleId={`project-heading-${id}`}
      testId={`project-section-${id}`}
      panelTestId={`project-panel-${id}`}
      className={`min-w-0 space-y-2 ${wide ? "xl:col-span-2" : ""}`}
      titleClassName="text-xs font-medium"
    >
      {children}
    </CollapsibleBlock>
  );
}

function FieldCard({
  testId,
  title,
  leading,
  children,
}: {
  testId?: string;
  title: ReactNode;
  leading?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="min-w-0 p-3" data-testid={testId}>
      <CollapsibleBlock title={title} heading="h3" leading={leading} titleClassName="text-xs font-medium" className="space-y-2">
        {children}
      </CollapsibleBlock>
    </section>
  );
}

export function ProjectDossierFields({
  project,
  product,
  extra,
  planning,
  service,
}: {
  project: ProjectScreenData;
  product: ReactNode;
  extra?: ReactNode;
  planning?: ReactNode;
  service?: ReactNode;
}) {
  const p = useTranslations("Sales.projectScreen");
  const router = useRouter();
  const initial = draftFrom(project);
  const [draft, setDraft] = useState(initial);
  const [crew, setCrew] = useState(project.installationCrew);
  const [error, setError] = useState<string | null>(null);
  const [errorAt, setErrorAt] = useState<FieldBlock | null>(null);
  const [pending, setPending] = useState(false);
  const latest = useRef(initial);
  const saved = useRef(initial);
  const savedCrew = useRef(project.installationCrew);
  const crewLatest = useRef(project.installationCrew);
  const queue = useRef(Promise.resolve());
  const placed = placementLabel(project.chassisPlanStart, project.chassisPlanEnd);

  function schedule(at: FieldBlock) {
    const run = queue.current.then(() => persist(at));
    queue.current = run.then(
      () => undefined,
      () => undefined,
    );
  }

  function fail(at: FieldBlock, message: string) {
    setError(message);
    setErrorAt(at);
  }

  function clearError() {
    setError(null);
    setErrorAt(null);
  }

  async function persist(at: FieldBlock) {
    const snapshot: Draft = {
      ...latest.current,
      finishes: [...latest.current.finishes],
      handleNote: latest.current.handle === "OTHER" ? latest.current.handleNote : "",
      pullNote: latest.current.pull === "PUSH_PULL" || latest.current.pull === "FENEKO" ? latest.current.pullNote : "",
      cylinderKeyedAlike: latest.current.cylinder === "SECURITY" ? latest.current.cylinderKeyedAlike : false,
    };
    if (sameDraft(snapshot, saved.current)) return;
    setPending(true);
    const result = await setProjectOverviewAction(project.id, snapshot);
    setPending(false);
    if ("error" in result && result.error) {
      fail(at, result.error);
      return;
    }
    saved.current = snapshot;
    latest.current = snapshot;
    setDraft(snapshot);
    clearError();
    router.refresh();
  }

  function edit(patch: Partial<Draft>, saveNow: boolean, at: FieldBlock) {
    const next = { ...latest.current, ...patch };
    latest.current = next;
    setDraft(next);
    clearError();
    if (saveNow) schedule(at);
  }

  async function saveCrew(choice: InstallationCrewId[]) {
    setPending(true);
    const result = await setInstallationCrewAction(project.id, choice);
    setPending(false);
    if ("error" in result && result.error) {
      crewLatest.current = savedCrew.current;
      setCrew(savedCrew.current);
      fail("plaatsing", result.error);
      return;
    }
    const kept = crewLatest.current.filter((item) => !INSTALLATION_CREW.some((row) => row.id === item));
    const next = [...choice, ...kept];
    savedCrew.current = next;
    crewLatest.current = next;
    setCrew(next);
    clearError();
    router.refresh();
  }

  function toggleCrew(id: InstallationCrewId, on: boolean) {
    const choice = INSTALLATION_CREW.map((row) => row.id).filter((item) => (item === id ? on : crewLatest.current.includes(item)));
    const kept = crewLatest.current.filter((item) => !INSTALLATION_CREW.some((row) => row.id === item));
    const next = [...choice, ...kept];
    crewLatest.current = next;
    setCrew(next);
    clearError();
    void saveCrew(choice);
  }

  function toggleFinish(id: FinishId, on: boolean) {
    const next = FINISHES.map((row) => row.id).filter((item) => (item === id ? on : draft.finishes.includes(item)));
    edit({ finishes: next }, true, "plaatsing");
  }

  function blockError(at: FieldBlock) {
    if (!error || errorAt !== at) return null;
    return <p className="text-[12px] text-destructive" role="alert">{error}</p>;
  }

  return (
    <>
      <Block key="algemeen" id="algemeen" label={p("tabs.algemeen")} wide>
        <section className="tilo-frame overflow-hidden" data-testid="project-dossier-fields">
          <div data-testid="project-algemeen-columns" className="tilo-cells grid-cols-1 md:grid-cols-2 lg:grid-cols-4">
            <div className="min-w-0 p-3" data-testid="project-column-ramen">{product}</div>
            <FieldCard testId="project-hardware" title={p("groupHardware")}>
              <div className="space-y-1">
                <Choice label={p("handles")} field="handle" value={draft.handle} disabled={pending} onChange={(handle) => edit({ handle: handle as HandleId | "", handleNote: handle === "OTHER" ? latest.current.handleNote : "" }, true, "algemeen")}>
                  <option value="TOUCH">{p("handleTouch")}</option>
                  <option value="HORIZON">{p("handleHorizon")}</option>
                  <option value="OTHER">{p("handleOther")}</option>
                </Choice>
                {draft.handle === "OTHER" && (
                  <TextField label={p("handleNote")} field="handle-note" value={draft.handleNote} disabled={pending} onChange={(handleNote) => edit({ handleNote }, false, "algemeen")} onCommit={() => schedule("algemeen")} />
                )}
                <Choice label={p("pulls")} field="pull" value={draft.pull} disabled={pending} onChange={(pull) => edit({ pull: pull as PullId | "", pullNote: pull === "PUSH_PULL" || pull === "FENEKO" ? latest.current.pullNote : "" }, true, "algemeen")}>
                  <option value="REYNAERS">{p("pullReynaers")}</option>
                  <option value="PUSH_PULL">{p("pullPush")}</option>
                  <option value="FENEKO">{p("pullFeneko")}</option>
                </Choice>
                {(draft.pull === "PUSH_PULL" || draft.pull === "FENEKO") && (
                  <TextField label={p("pullNote")} field="pull-note" value={draft.pullNote} disabled={pending} onChange={(pullNote) => edit({ pullNote }, false, "algemeen")} onCommit={() => schedule("algemeen")} />
                )}
                <Choice label={p("cylinder")} field="cylinder" value={draft.cylinder} disabled={pending} onChange={(cylinder) => edit({ cylinder: cylinder as CylinderId | "", cylinderKeyedAlike: cylinder === "SECURITY" ? latest.current.cylinderKeyedAlike : false }, true, "algemeen")}>
                  <option value="STANDARD">{p("cylinderStandard")}</option>
                  <option value="SECURITY">{p("cylinderSecurity")}</option>
                </Choice>
                {draft.cylinder === "SECURITY" && (
                  <Flag label={p("cylinderKeyed")} field="cylinder-keyed" checked={draft.cylinderKeyedAlike} disabled={pending} onChange={(cylinderKeyedAlike) => edit({ cylinderKeyedAlike }, true, "algemeen")} />
                )}
                <Choice label={p("slidingHandle")} field="sliding-handle" value={draft.slidingHandle} disabled={pending} onChange={(slidingHandle) => edit({ slidingHandle: slidingHandle as SlidingHandleId | "" }, true, "algemeen")}>
                  <option value="CUP">{p("slidingCup")}</option>
                  <option value="INSIDE_OUTSIDE">{p("slidingBoth")}</option>
                </Choice>
                <Flag label={p("slidingButton")} field="sliding-button" checked={draft.slidingHandleButton} disabled={pending} onChange={(slidingHandleButton) => edit({ slidingHandleButton }, true, "algemeen")} />
              </div>
            </FieldCard>
            <FieldCard testId="project-shading" title={p("groupShading")}>
              <div className="space-y-3">
                <div className="space-y-1" data-testid="project-screens">
                  <label className="flex items-center gap-2 text-base md:text-[13px]">
                    <input
                      type="checkbox"
                      className="size-5 shrink-0 md:size-3.5"
                      checked={draft.hasScreens}
                      disabled={pending}
                      data-field="has-screens"
                      aria-label={p("screens")}
                      onChange={(event) => edit({ hasScreens: event.target.checked }, true, "algemeen")}
                    />
                    {p("screens")}
                  </label>
                  {draft.hasScreens && (
                    <>
                      <TextField label={p("screenFabric")} field="screen-fabric" value={draft.screenFabric} disabled={pending} onChange={(screenFabric) => edit({ screenFabric }, false, "algemeen")} onCommit={() => schedule("algemeen")} />
                      <Choice label={p("motor")} field="screen-motor" value={draft.screenMotor} disabled={pending} onChange={(screenMotor) => edit({ screenMotor: screenMotor as MotorDriveId | "" }, true, "algemeen")}>
                        {MOTOR_DRIVES.map((id) => <option key={id} value={id}>{p(`motors.${id}`)}</option>)}
                      </Choice>
                      <Choice label={p("brand")} field="screen-brand" value={draft.screenBrand} disabled={pending} onChange={(screenBrand) => edit({ screenBrand: screenBrand as ShadingBrandId | "" }, true, "algemeen")}>
                        {SHADING_BRANDS.map((id) => <option key={id} value={id}>{p(`brands.${id}`)}</option>)}
                      </Choice>
                    </>
                  )}
                </div>
                <div className="space-y-1" data-testid="project-shutters">
                  <label className="flex items-center gap-2 text-base md:text-[13px]">
                    <input
                      type="checkbox"
                      className="size-5 shrink-0 md:size-3.5"
                      checked={draft.hasShutters}
                      disabled={pending}
                      data-field="has-shutters"
                      aria-label={p("shutters")}
                      onChange={(event) => edit({ hasShutters: event.target.checked }, true, "algemeen")}
                    />
                    {p("shutters")}
                  </label>
                  {draft.hasShutters && (
                    <>
                      <TextField label={p("shutterSlat")} field="shutter-slat" value={draft.shutterSlat} disabled={pending} onChange={(shutterSlat) => edit({ shutterSlat }, false, "algemeen")} onCommit={() => schedule("algemeen")} />
                      <Choice label={p("motor")} field="shutter-motor" value={draft.shutterMotor} disabled={pending} onChange={(shutterMotor) => edit({ shutterMotor: shutterMotor as MotorDriveId | "" }, true, "algemeen")}>
                        {MOTOR_DRIVES.map((id) => <option key={id} value={id}>{p(`motors.${id}`)}</option>)}
                      </Choice>
                      <Choice label={p("brand")} field="shutter-brand" value={draft.shutterBrand} disabled={pending} onChange={(shutterBrand) => edit({ shutterBrand: shutterBrand as ShadingBrandId | "" }, true, "algemeen")}>
                        {SHADING_BRANDS.map((id) => <option key={id} value={id}>{p(`brands.${id}`)}</option>)}
                      </Choice>
                    </>
                  )}
                </div>
              </div>
            </FieldCard>
            <FieldCard testId="project-technical" title={p("technical")}>
              <div className="space-y-1">
                <TextField label={p("techEpb")} field="tech-epb" value={draft.techEpb} maxLength={TECH_MAX} disabled={pending} onChange={(techEpb) => edit({ techEpb }, false, "algemeen")} onCommit={() => schedule("algemeen")} />
                <TextField label={p("techAcoustics")} field="tech-acoustics" value={draft.techAcoustics} maxLength={TECH_MAX} disabled={pending} onChange={(techAcoustics) => edit({ techAcoustics }, false, "algemeen")} onCommit={() => schedule("algemeen")} />
                <TextField label={p("techSpec")} field="tech-spec" value={draft.techSpec} maxLength={TECH_MAX} disabled={pending} onChange={(techSpec) => edit({ techSpec }, false, "algemeen")} onCommit={() => schedule("algemeen")} />
              </div>
            </FieldCard>
          </div>
          {extra ? (
            <div className="border-t border-[hsl(215_14%_84%)] bg-white p-3 dark:border-[hsl(210_8%_26%)] dark:bg-card" data-testid="project-notes-band">
              {extra}
            </div>
          ) : null}
          {errorAt === "algemeen" && error ? <div className="px-3 py-2">{blockError("algemeen")}</div> : null}
        </section>
      </Block>

      <Block key="plaatsing" id="plaatsing" label={`${p("groupPlacement")} · ${p("tabs.planning")} · Dienst na verkoop`} wide>
        <section className="tilo-frame overflow-hidden" data-testid="project-execution-bar">
          <div className="grid grid-cols-1 gap-px bg-[hsl(215_14%_84%)] dark:bg-[hsl(210_8%_26%)]">
            <div className="grid grid-cols-1 items-stretch gap-px bg-[hsl(215_14%_84%)] xl:grid-cols-2 dark:bg-[hsl(210_8%_26%)]">
              <div key="placement" className={cell} data-testid="project-part-plaatsing">
                <h3 className="mb-2 flex items-center gap-2 text-xs font-medium">
                  <span aria-hidden className="size-1.5 rounded-full bg-[hsl(var(--tilo))]" />
                  {p("groupPlacement")}
                </h3>
                <div className="space-y-1" data-testid="project-placement">
          <div className={line} data-field="installation-date" data-empty={placed ? "false" : "true"}>
            <div className={labelClass}>{p("installationDate")}</div>
            <div className="min-w-0 text-base leading-snug md:text-[13px]">{placed || "—"}</div>
          </div>
          <div className={`${line} md:items-start`} data-field="installation-crew" data-empty={crew.length === 0 ? "true" : "false"}>
            <div className={labelClass} id="installation-crew-label">{p("installationCrew")}</div>
            <div className="flex flex-wrap gap-x-4 gap-y-2" role="group" aria-labelledby="installation-crew-label">
              {INSTALLATION_CREW.map((person) => (
                <label key={person.id} className="flex items-center gap-2 text-base md:text-[13px]">
                  <input
                    type="checkbox"
                    className="size-5 md:size-3.5"
                    checked={crew.includes(person.id)}
                    disabled={pending}
                    data-crew={person.id}
                    onChange={(event) => toggleCrew(person.id, event.target.checked)}
                  />
                  {person.name}
                </label>
              ))}
              {crew.filter((id) => !INSTALLATION_CREW.some((row) => row.id === id)).map((id) => (
                <label key={id} className="flex items-center gap-2 text-base md:text-[13px]">
                  <input type="checkbox" className="size-5 md:size-3.5" checked disabled data-crew={id} data-kept="true" />
                  {installationCrewLabel(id)}
                </label>
              ))}
            </div>
          </div>
          <Choice label={p("truck")} field="truck" value={draft.truck} disabled={pending} onChange={(truck) => edit({ truck: truck as TruckId | "" }, true, "plaatsing")}>
            {TRUCKS.map((id) => (
              <option key={id} value={id}>{TRUCK_LABELS[id]}</option>
            ))}
          </Choice>
          <TextField label={p("parkingBan")} field="parking-ban" value={draft.parkingBan} disabled={pending} onChange={(parkingBan) => edit({ parkingBan }, false, "plaatsing")} onCommit={() => schedule("plaatsing")} />
          <TextField label={p("aerialPlatform")} field="aerial-platform" value={draft.aerialPlatform} disabled={pending} onChange={(aerialPlatform) => edit({ aerialPlatform }, false, "plaatsing")} onCommit={() => schedule("plaatsing")} />
          <TextField label={p("spider")} field="spider" value={draft.spider} disabled={pending} onChange={(spider) => edit({ spider }, false, "plaatsing")} onCommit={() => schedule("plaatsing")} />
          <TextField label={p("movingLift")} field="moving-lift" value={draft.movingLift} disabled={pending} onChange={(movingLift) => edit({ movingLift }, false, "plaatsing")} onCommit={() => schedule("plaatsing")} />
          <div className={`${line} md:items-start`} data-field="finishes" data-empty={draft.finishes.length === 0 ? "true" : "false"}>
            <div className={labelClass}>{p("finishes")}</div>
            <div className="flex flex-wrap gap-x-4 gap-y-2">
              {FINISHES.map((item) => (
                <label key={item.id} className="flex items-center gap-2 text-base md:text-[13px]">
                  <input
                    type="checkbox"
                    className="size-5 md:size-3.5"
                    checked={draft.finishes.includes(item.id)}
                    disabled={pending}
                    onChange={(event) => toggleFinish(item.id, event.target.checked)}
                  />
                  {item.label}
                </label>
              ))}
            </div>
          </div>
          <Flag label={p("trafficSigns")} field="traffic-signs" checked={draft.trafficSigns} disabled={pending} onChange={(trafficSigns) => edit({ trafficSigns }, true, "plaatsing")} />
          {blockError("plaatsing")}
                </div>
              </div>
              <div key="planning-part" className={cell} data-testid="project-part-planning">
                <h3 key="planning-heading" className="mb-2 flex items-center gap-2 text-xs font-medium">
                  <span aria-hidden className="size-1.5 rounded-full bg-[hsl(var(--tilo))]" />
                  {p("tabs.planning")}
                </h3>
                {keyedSlot("planning", planning)}
              </div>
            </div>
            <div key="service" className={cell} data-testid="project-part-service">
              {service}
            </div>
          </div>
        </section>
      </Block>
    </>
  );
}

function Choice({
  label,
  field,
  value,
  disabled,
  onChange,
  children,
}: {
  label: string;
  field: string;
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <div className={line} data-field={field} data-empty={value ? "false" : "true"}>
      <label className={labelClass} htmlFor={`project-${field}`}>{label}</label>
      <select id={`project-${field}`} data-testid={`project-${field}`} value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)} className={control}>
        <option value="">—</option>
        {children}
      </select>
    </div>
  );
}

function TextField({
  label,
  field,
  value,
  disabled,
  maxLength = NOTE_MAX,
  onChange,
  onCommit,
}: {
  label: string;
  field: string;
  value: string;
  disabled: boolean;
  maxLength?: number;
  onChange: (value: string) => void;
  onCommit: () => void;
}) {
  return (
    <div className={line} data-field={field} data-empty={value.trim() ? "false" : "true"}>
      <label className={labelClass} htmlFor={`project-${field}`}>{label}</label>
      <input
        id={`project-${field}`}
        data-testid={`project-${field}`}
        type="text"
        value={value}
        maxLength={maxLength}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onCommit}
        className={control}
      />
    </div>
  );
}

function Flag({
  label,
  field,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  field: string;
  checked: boolean;
  disabled: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className={`${line} text-base md:text-[13px]`} data-field={field} data-empty={checked ? "false" : "true"}>
      <span className={labelClass}>{label}</span>
      <input type="checkbox" className="size-5 md:size-3.5" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
    </label>
  );
}
