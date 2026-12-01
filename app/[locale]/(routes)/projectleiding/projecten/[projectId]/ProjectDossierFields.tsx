"use client";

import { useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { setInstallationCrewAction, setProjectOverviewAction } from "@/actions/crm/sales/actions";
import {
  FINISHES,
  INSTALLATION_CREW,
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

const labelClass = "text-sm leading-snug text-muted-foreground md:text-[11px] md:leading-tight";
const control =
  "mt-1 h-11 w-full rounded-md border border-[hsl(215_16%_76%)] bg-transparent px-2 text-base outline-none focus:border-[hsl(var(--tilo))] disabled:opacity-60 md:h-7 md:text-[13px]";
const grid = "grid grid-cols-1 px-3 md:grid-cols-2 md:gap-x-8 xl:grid-cols-3";
const cell = "min-w-0 border-b border-[hsl(215_14%_90%)] py-2.5";
const span = "md:col-span-2 xl:col-span-3";
const heading = `${span} pb-1 pt-3 text-sm font-medium md:text-[13px]`;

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

export function ProjectDossierFields({
  project,
  product,
  planning,
}: {
  project: ProjectScreenData;
  product: ReactNode;
  planning: ReactNode;
}) {
  const p = useTranslations("Sales.projectScreen");
  const router = useRouter();
  const initial = draftFrom(project);
  const [draft, setDraft] = useState(initial);
  const [crew, setCrew] = useState(project.installationCrew);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const latest = useRef(initial);
  const saved = useRef(initial);
  const savedCrew = useRef(project.installationCrew);
  const crewLatest = useRef(project.installationCrew);
  const queue = useRef(Promise.resolve());
  const placed = placementLabel(project.chassisPlanStart, project.chassisPlanEnd);

  function schedule() {
    const run = queue.current.then(() => persist());
    queue.current = run.then(
      () => undefined,
      () => undefined,
    );
  }

  async function persist() {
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
      setError(result.error);
      return;
    }
    saved.current = snapshot;
    latest.current = snapshot;
    setDraft(snapshot);
    setError(null);
    router.refresh();
  }

  function edit(patch: Partial<Draft>, saveNow: boolean) {
    const next = { ...latest.current, ...patch };
    latest.current = next;
    setDraft(next);
    setError(null);
    if (saveNow) schedule();
  }

  async function saveCrew(next: InstallationCrewId[]) {
    setPending(true);
    const result = await setInstallationCrewAction(project.id, next);
    setPending(false);
    if ("error" in result && result.error) {
      crewLatest.current = savedCrew.current;
      setCrew(savedCrew.current);
      setError(result.error);
      return;
    }
    savedCrew.current = next;
    crewLatest.current = next;
    setCrew(next);
    setError(null);
    router.refresh();
  }

  function toggleCrew(id: InstallationCrewId, on: boolean) {
    const next = INSTALLATION_CREW.map((row) => row.id).filter((item) => (item === id ? on : crewLatest.current.includes(item)));
    crewLatest.current = next;
    setCrew(next);
    setError(null);
    void saveCrew(next);
  }

  function toggleFinish(id: FinishId, on: boolean) {
    const next = FINISHES.map((row) => row.id).filter((item) => (item === id ? on : draft.finishes.includes(item)));
    edit({ finishes: next }, true);
  }

  return (
    <div className="space-y-3" data-testid="project-dossier-fields">
      <section className="tilo-frame py-1" data-testid="project-product">
        <div className={grid}>
        {product}
        <h3 className={heading}>{p("groupShading")}</h3>
        <Flag label={p("screens")} field="has-screens" checked={draft.hasScreens} disabled={pending} onChange={(hasScreens) => edit({ hasScreens }, true)} />
        {draft.hasScreens && (
          <>
            <TextField label={p("screenFabric")} field="screen-fabric" value={draft.screenFabric} disabled={pending} onChange={(screenFabric) => edit({ screenFabric }, false)} onCommit={schedule} />
            <Choice label={p("motor")} field="screen-motor" value={draft.screenMotor} disabled={pending} onChange={(screenMotor) => edit({ screenMotor: screenMotor as MotorDriveId | "" }, true)}>
              {MOTOR_DRIVES.map((id) => <option key={id} value={id}>{p(`motors.${id}`)}</option>)}
            </Choice>
            <Choice label={p("brand")} field="screen-brand" value={draft.screenBrand} disabled={pending} onChange={(screenBrand) => edit({ screenBrand: screenBrand as ShadingBrandId | "" }, true)}>
              {SHADING_BRANDS.map((id) => <option key={id} value={id}>{p(`brands.${id}`)}</option>)}
            </Choice>
          </>
        )}
        <Flag label={p("shutters")} field="has-shutters" checked={draft.hasShutters} disabled={pending} onChange={(hasShutters) => edit({ hasShutters }, true)} />
        {draft.hasShutters && (
          <>
            <TextField label={p("shutterSlat")} field="shutter-slat" value={draft.shutterSlat} disabled={pending} onChange={(shutterSlat) => edit({ shutterSlat }, false)} onCommit={schedule} />
            <Choice label={p("motor")} field="shutter-motor" value={draft.shutterMotor} disabled={pending} onChange={(shutterMotor) => edit({ shutterMotor: shutterMotor as MotorDriveId | "" }, true)}>
              {MOTOR_DRIVES.map((id) => <option key={id} value={id}>{p(`motors.${id}`)}</option>)}
            </Choice>
            <Choice label={p("brand")} field="shutter-brand" value={draft.shutterBrand} disabled={pending} onChange={(shutterBrand) => edit({ shutterBrand: shutterBrand as ShadingBrandId | "" }, true)}>
              {SHADING_BRANDS.map((id) => <option key={id} value={id}>{p(`brands.${id}`)}</option>)}
            </Choice>
          </>
        )}
        <h3 className={heading}>{p("groupHardware")}</h3>
        <Choice label={p("handles")} field="handle" value={draft.handle} disabled={pending} onChange={(handle) => edit({ handle: handle as HandleId | "", handleNote: handle === "OTHER" ? latest.current.handleNote : "" }, true)}>
          <option value="TOUCH">{p("handleTouch")}</option>
          <option value="HORIZON">{p("handleHorizon")}</option>
          <option value="OTHER">{p("handleOther")}</option>
        </Choice>
        {draft.handle === "OTHER" && (
          <TextField label={p("handleNote")} field="handle-note" value={draft.handleNote} disabled={pending} onChange={(handleNote) => edit({ handleNote }, false)} onCommit={schedule} />
        )}
        <Choice label={p("pulls")} field="pull" value={draft.pull} disabled={pending} onChange={(pull) => edit({ pull: pull as PullId | "", pullNote: pull === "PUSH_PULL" || pull === "FENEKO" ? latest.current.pullNote : "" }, true)}>
          <option value="REYNAERS">{p("pullReynaers")}</option>
          <option value="PUSH_PULL">{p("pullPush")}</option>
          <option value="FENEKO">{p("pullFeneko")}</option>
        </Choice>
        {(draft.pull === "PUSH_PULL" || draft.pull === "FENEKO") && (
          <TextField label={p("pullNote")} field="pull-note" value={draft.pullNote} disabled={pending} onChange={(pullNote) => edit({ pullNote }, false)} onCommit={schedule} />
        )}
        <Choice label={p("cylinder")} field="cylinder" value={draft.cylinder} disabled={pending} onChange={(cylinder) => edit({ cylinder: cylinder as CylinderId | "", cylinderKeyedAlike: cylinder === "SECURITY" ? latest.current.cylinderKeyedAlike : false }, true)}>
          <option value="STANDARD">{p("cylinderStandard")}</option>
          <option value="SECURITY">{p("cylinderSecurity")}</option>
        </Choice>
        {draft.cylinder === "SECURITY" && (
          <Flag label={p("cylinderKeyed")} field="cylinder-keyed" checked={draft.cylinderKeyedAlike} disabled={pending} onChange={(cylinderKeyedAlike) => edit({ cylinderKeyedAlike }, true)} />
        )}
        <Choice label={p("slidingHandle")} field="sliding-handle" value={draft.slidingHandle} disabled={pending} onChange={(slidingHandle) => edit({ slidingHandle: slidingHandle as SlidingHandleId | "" }, true)}>
          <option value="CUP">{p("slidingCup")}</option>
          <option value="INSIDE_OUTSIDE">{p("slidingBoth")}</option>
        </Choice>
        <Flag label={p("slidingButton")} field="sliding-button" checked={draft.slidingHandleButton} disabled={pending} onChange={(slidingHandleButton) => edit({ slidingHandleButton }, true)} />
        </div>
      </section>

      <section className="tilo-frame py-1" data-testid="project-placement">
        <div className={grid}>
        <h3 className={heading}>{p("groupPlacement")}</h3>
        <div className={cell} data-field="installation-date" data-empty={placed ? "false" : "true"}>
          <div className={labelClass}>{p("installationDate")}</div>
          <div className="mt-1 text-base md:text-[13px]">{placed || "—"}</div>
        </div>
        <div className={`${cell} ${span}`} data-field="installation-crew" data-empty={crew.length === 0 ? "true" : "false"}>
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
          </div>
        </div>
        <Choice label={p("truck")} field="truck" value={draft.truck} disabled={pending} onChange={(truck) => edit({ truck: truck as TruckId | "" }, true)}>
          {TRUCKS.map((id) => (
            <option key={id} value={id}>{p(`trucks.${id}`)}</option>
          ))}
        </Choice>
        <TextField label={p("parkingBan")} field="parking-ban" value={draft.parkingBan} disabled={pending} onChange={(parkingBan) => edit({ parkingBan }, false)} onCommit={schedule} />
        <TextField label={p("aerialPlatform")} field="aerial-platform" value={draft.aerialPlatform} disabled={pending} onChange={(aerialPlatform) => edit({ aerialPlatform }, false)} onCommit={schedule} />
        <TextField label={p("spider")} field="spider" value={draft.spider} disabled={pending} onChange={(spider) => edit({ spider }, false)} onCommit={schedule} />
        <TextField label={p("movingLift")} field="moving-lift" value={draft.movingLift} disabled={pending} onChange={(movingLift) => edit({ movingLift }, false)} onCommit={schedule} />
        <div className={`${cell} ${span}`} data-field="finishes" data-empty={draft.finishes.length === 0 ? "true" : "false"}>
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
        <Flag label={p("trafficSigns")} field="traffic-signs" checked={draft.trafficSigns} disabled={pending} onChange={(trafficSigns) => edit({ trafficSigns }, true)} />
        <h3 className={heading}>{p("tabs.planning")}</h3>
        {planning}
        </div>
      </section>

      <section className="tilo-frame py-1" data-testid="project-technical">
        <div className={grid}>
        <h3 className={heading}>{p("technical")}</h3>
        <TextField label={p("techEpb")} field="tech-epb" value={draft.techEpb} maxLength={TECH_MAX} disabled={pending} onChange={(techEpb) => edit({ techEpb }, false)} onCommit={schedule} />
        <TextField label={p("techAcoustics")} field="tech-acoustics" value={draft.techAcoustics} maxLength={TECH_MAX} disabled={pending} onChange={(techAcoustics) => edit({ techAcoustics }, false)} onCommit={schedule} />
        <TextField label={p("techSpec")} field="tech-spec" value={draft.techSpec} maxLength={TECH_MAX} disabled={pending} onChange={(techSpec) => edit({ techSpec }, false)} onCommit={schedule} />
        </div>
      </section>
      {error && <p className="text-[12px] text-destructive" role="alert">{error}</p>}
    </div>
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
    <div className={cell} data-field={field} data-empty={value ? "false" : "true"}>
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
    <div className={cell} data-field={field} data-empty={value.trim() ? "false" : "true"}>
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
    <label className={`${cell} flex items-center gap-2 text-base md:text-[13px]`} data-field={field} data-empty={checked ? "false" : "true"}>
      <input type="checkbox" className="size-5 md:size-3.5" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
      {label}
    </label>
  );
}
