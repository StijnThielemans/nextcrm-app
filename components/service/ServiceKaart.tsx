import { Link } from "@/i18n/navigation";
import { MUNICIPALITY_PIN_NOTE, NO_OPEN_DOSSIERS, type DossierMapPoint, type ServiceMapModel } from "@/lib/service/kaart";
import { SERVICE_STATUSES, STATUS_COLOR, STATUS_LABEL } from "@/lib/service/labels";
import { GoogleServiceMap, MAP_HOVER_COPY, type GoogleMarker } from "./GoogleServiceMap";

const linkClass = "inline-flex min-h-11 items-center break-words text-[hsl(var(--tilo-deep))] underline decoration-[hsl(var(--tilo))] underline-offset-2";

export type ServiceMapCopy = {
  exampleVan?: string;
  pinHint?: string;
  openDossiers?: string;
  noAddress?: string;
  noPin?: string;
  openVisits?: string;
  noVisits?: string;
  visit?: string;
  noVisitAddress?: string;
  exampleVans?: string;
  exampleVanNote?: string;
  hoverCustomer?: string;
  hoverDescription?: string;
  hoverStatus?: string;
  hoverPlace?: string;
  hoverNoTrace?: string;
  zoomIn?: string;
  zoomOut?: string;
  showAll?: string;
  mapLabel?: string;
  status?: Partial<Record<string, string>>;
};

const MAP_COPY = {
  exampleVan: "Voorbeeldwagen",
  pinHint: "Een adres met een link opent in Google Maps, in een nieuw tabblad. De kleur van een punt is de status van het dossier.",
  openDossiers: "Openstaande dossiers",
  noAddress: "Geen adres op het dossier.",
  noPin: "Geen punt op de kaart. Een Vlaams adres of een Vlaamse gemeente krijgt een stip.",
  openVisits: "Openstaande interventies",
  noVisits: "Geen openstaande interventie.",
  visit: "Interventie",
  noVisitAddress: "Geen adres op de interventie.",
  exampleVans: "Voorbeeldwagens",
  exampleVanNote: "Voorbeeld in een willekeurige Vlaamse gemeente. Geen track and trace.",
  hoverCustomer: MAP_HOVER_COPY.customer,
  hoverDescription: MAP_HOVER_COPY.description,
  hoverStatus: MAP_HOVER_COPY.status,
  hoverPlace: MAP_HOVER_COPY.place,
  hoverNoTrace: MAP_HOVER_COPY.noTrace,
  zoomIn: MAP_HOVER_COPY.zoomIn,
  zoomOut: MAP_HOVER_COPY.zoomOut,
  showAll: MAP_HOVER_COPY.showAll,
  mapLabel: MAP_HOVER_COPY.mapLabel,
};

function markerFrom(point: DossierMapPoint, testId: string): GoogleMarker | null {
  if (point.lat == null || point.lng == null) return null;
  const kind = point.kind === "intervention" ? "interventie" : "dossier";
  return {
    id: point.id,
    lat: point.lat,
    lng: point.lng,
    label: `${point.number}, ${point.statusLabel}, ${kind}, ${point.municipality ?? point.customer}`,
    href: point.mapsUrl,
    kind: point.kind,
    color: point.color,
    status: point.status,
    testId,
    dossierId: point.dossierId,
    number: point.number,
    customer: point.customer,
    title: point.title,
    description: point.description,
    statusLabel: point.statusLabel,
    place: point.municipality ?? point.address,
    planLabel: point.planLabel,
  };
}

function StatusText({ point, name }: { point: DossierMapPoint; name: string }) {
  return (
    <div className="inline-flex min-h-11 items-center gap-2 text-sm" data-status={point.status}>
      <span className="inline-block size-3 shrink-0 rounded-full" style={{ backgroundColor: point.color }} aria-hidden />
      {name}{point.assignee ? ` · ${point.assignee}` : ""}
    </div>
  );
}

export function ServiceKaart({ model, copy }: { model: ServiceMapModel; copy?: ServiceMapCopy }) {
  const text = { ...MAP_COPY, ...copy };
  const statusName = (code: string, fallback: string) => copy?.status?.[code] ?? fallback;
  const markers: GoogleMarker[] = [
    ...model.dossiers.flatMap((point) => {
      const marker = markerFrom(point, "service-map-pin");
      return marker ? [marker] : [];
    }),
    ...model.interventions.flatMap((point) => {
      const marker = markerFrom(point, "service-map-intervention-pin");
      return marker ? [marker] : [];
    }),
    ...model.vans.map((van) => ({
      id: van.id,
      lat: van.lat,
      lng: van.lng,
      label: `${van.label}, ${van.municipality}`,
      href: van.mapsUrl,
      kind: "van" as const,
      color: "#1a73e8",
      testId: "service-map-van-pin",
      dossierId: null,
      number: null,
      customer: null,
      title: van.label,
      description: null,
      statusLabel: null,
      place: van.municipality,
      planLabel: null,
    })),
  ];
  return (
    <div className="grid min-w-0 gap-3" data-testid="service-map" data-layout="red">
      <p
        className="rounded-[0.9rem] border border-[hsl(var(--tilo))] bg-[hsl(var(--tilo-wash))] px-4 py-3 text-base leading-relaxed text-[hsl(var(--tilo-ink))]"
        data-testid="service-map-notice"
      >
        {model.notice}
      </p>
      <div className="tilo-frame min-w-0 overflow-hidden p-2">
        <GoogleServiceMap
          markers={markers}
          copy={{
            customer: text.hoverCustomer || MAP_HOVER_COPY.customer,
            description: text.hoverDescription || MAP_HOVER_COPY.description,
            status: text.hoverStatus || MAP_HOVER_COPY.status,
            place: text.hoverPlace || MAP_HOVER_COPY.place,
            noTrace: text.hoverNoTrace || MAP_HOVER_COPY.noTrace,
            visit: text.visit,
            zoomIn: text.zoomIn || MAP_HOVER_COPY.zoomIn,
            zoomOut: text.zoomOut || MAP_HOVER_COPY.zoomOut,
            showAll: text.showAll || MAP_HOVER_COPY.showAll,
            mapLabel: text.mapLabel || MAP_HOVER_COPY.mapLabel,
          }}
        />
        <div className="flex flex-wrap gap-x-4 gap-y-1 px-1 pt-2 text-sm" data-testid="service-map-legend">
          {SERVICE_STATUSES.map((status) => (
            <span key={status} className="inline-flex min-h-11 items-center gap-2" data-status={status}>
              <span className="inline-block size-3 rounded-full" style={{ backgroundColor: STATUS_COLOR[status] }} aria-hidden />
              {statusName(status, STATUS_LABEL[status])}
            </span>
          ))}
          <span className="inline-flex min-h-11 items-center gap-2">
            <span className="inline-block size-3 rounded-full bg-[#1a73e8]" aria-hidden />
            {text.exampleVan}
          </span>
        </div>
        <p className="px-1 text-sm leading-relaxed">{text.pinHint}</p>
        <p className="px-1 pb-2 text-sm leading-relaxed text-muted-foreground">{MUNICIPALITY_PIN_NOTE}</p>
      </div>
      <section className="tilo-frame min-w-0 p-3" data-testid="service-map-dossiers">
        <h2 className="mb-2 text-base font-medium">{text.openDossiers}</h2>
        {model.dossiers.length === 0 ? (
          <p className="text-sm leading-relaxed text-muted-foreground">{NO_OPEN_DOSSIERS}</p>
        ) : (
          <ul className="m-0 grid list-none gap-3 p-0">
            {model.dossiers.map((dossier) => (
              <li key={dossier.id} className="min-w-0 border-t border-[hsl(12_14%_86%)] pt-3 first:border-0 first:pt-0" data-testid="service-map-dossier">
                <Link href={`/dienst-na-verkoop/dossiers/${dossier.id}`} className="font-medium underline underline-offset-2">
                  {dossier.number}
                </Link>
                <div className="text-sm">{dossier.customer}</div>
                <div className="text-sm text-muted-foreground">{dossier.title}</div>
                <StatusText point={dossier} name={statusName(dossier.status, dossier.statusLabel)} />
                {dossier.mapsUrl && dossier.address ? (
                  <a href={dossier.mapsUrl} target="_blank" rel="noopener noreferrer" data-testid="service-map-dossier-link" className={linkClass}>
                    {dossier.address}
                  </a>
                ) : (
                  <div className="text-sm text-muted-foreground">{text.noAddress}</div>
                )}
                {dossier.address && dossier.lat == null ? (
                  <div className="text-sm text-muted-foreground">{text.noPin}</div>
                ) : null}
                {dossier.nearestExample ? <div className="text-sm leading-relaxed">{dossier.nearestExample}</div> : null}
              </li>
            ))}
          </ul>
        )}
      </section>
      <div className="grid min-w-0 gap-3 lg:grid-cols-2">
        <section className="tilo-frame min-w-0 p-3" data-testid="service-map-interventions">
          <h2 className="mb-2 text-base font-medium">{text.openVisits}</h2>
          {model.interventions.length === 0 ? (
            <p className="text-sm leading-relaxed text-muted-foreground">{text.noVisits}</p>
          ) : (
            <ul className="m-0 grid list-none gap-3 p-0">
              {model.interventions.map((visit) => (
                <li key={visit.id} className="min-w-0 border-t border-[hsl(12_14%_86%)] pt-3 first:border-0 first:pt-0" data-testid="service-map-intervention">
                  <Link href={`/dienst-na-verkoop/dossiers/${visit.dossierId}`} className="font-medium underline underline-offset-2">
                    {visit.number}
                  </Link>
                  <div className="text-sm">{visit.customer}</div>
                  <div className="text-sm text-muted-foreground">{visit.title}</div>
                  <StatusText point={visit} name={statusName(visit.status, visit.statusLabel)} />
                  {visit.planLabel ? <div className="text-sm">{text.visit} · {visit.planLabel}</div> : null}
                  {visit.mapsUrl && visit.address ? (
                    <a href={visit.mapsUrl} target="_blank" rel="noopener noreferrer" data-testid="service-map-intervention-link" className={linkClass}>
                      {visit.address}
                    </a>
                  ) : (
                    <div className="text-sm text-muted-foreground">{text.noVisitAddress}</div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="tilo-frame min-w-0 p-3" data-testid="service-map-vans">
          <h2 className="mb-2 text-base font-medium">{text.exampleVans}</h2>
          <ul className="m-0 grid list-none gap-3 p-0">
            {model.vans.map((van) => (
              <li key={van.id} className="min-w-0 border-t border-[hsl(12_14%_86%)] pt-3 first:border-0 first:pt-0" data-testid="service-map-van">
                <div className="font-medium">{van.label}</div>
                <a href={van.mapsUrl} target="_blank" rel="noopener noreferrer" data-testid="service-map-van-link" className={linkClass}>
                  {van.municipality}
                </a>
                <div className="text-sm text-muted-foreground">{text.exampleVanNote}</div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
