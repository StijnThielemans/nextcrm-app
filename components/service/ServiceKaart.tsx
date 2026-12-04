import { Link } from "@/i18n/navigation";
import { MUNICIPALITY_PIN_NOTE, NO_OPEN_DOSSIERS, type DossierMapPoint, type ServiceMapModel } from "@/lib/service/kaart";
import { SERVICE_STATUSES, STATUS_COLOR, STATUS_LABEL } from "@/lib/service/labels";
import { GoogleServiceMap, type GoogleMarker } from "./GoogleServiceMap";

const linkClass = "inline-flex min-h-11 items-center break-words text-[hsl(var(--tilo-deep))] underline decoration-[hsl(var(--tilo))] underline-offset-2";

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
  };
}

function StatusText({ point }: { point: DossierMapPoint }) {
  return (
    <div className="inline-flex min-h-11 items-center gap-2 text-sm" data-status={point.status}>
      <span className="inline-block size-3 shrink-0 rounded-full" style={{ backgroundColor: point.color }} aria-hidden />
      {point.statusLabel}{point.assignee ? ` · ${point.assignee}` : ""}
    </div>
  );
}

export function ServiceKaart({ model }: { model: ServiceMapModel }) {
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
        <GoogleServiceMap markers={markers} />
        <div className="flex flex-wrap gap-x-4 gap-y-1 px-1 pt-2 text-sm" data-testid="service-map-legend">
          {SERVICE_STATUSES.map((status) => (
            <span key={status} className="inline-flex min-h-11 items-center gap-2" data-status={status}>
              <span className="inline-block size-3 rounded-full" style={{ backgroundColor: STATUS_COLOR[status] }} aria-hidden />
              {STATUS_LABEL[status]}
            </span>
          ))}
          <span className="inline-flex min-h-11 items-center gap-2">
            <span className="inline-block size-3 rounded-full bg-[#1a73e8]" aria-hidden />
            Voorbeeldwagen
          </span>
        </div>
        <p className="px-1 text-sm leading-relaxed">Een adres met een link opent in Google Maps, in een nieuw tabblad. De kleur van een punt is de status van het dossier.</p>
        <p className="px-1 pb-2 text-sm leading-relaxed text-muted-foreground">{MUNICIPALITY_PIN_NOTE}</p>
      </div>
      <section className="tilo-frame min-w-0 p-3" data-testid="service-map-dossiers">
        <h2 className="mb-2 text-base font-medium">Openstaande dossiers</h2>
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
                <StatusText point={dossier} />
                {dossier.mapsUrl && dossier.address ? (
                  <a href={dossier.mapsUrl} target="_blank" rel="noopener noreferrer" data-testid="service-map-dossier-link" className={linkClass}>
                    {dossier.address}
                  </a>
                ) : (
                  <div className="text-sm text-muted-foreground">Geen adres op het dossier.</div>
                )}
                {dossier.address && dossier.lat == null ? (
                  <div className="text-sm text-muted-foreground">Geen punt op de kaart. Een Vlaams adres of een Vlaamse gemeente krijgt een stip.</div>
                ) : null}
                {dossier.nearestExample ? <div className="text-sm leading-relaxed">{dossier.nearestExample}</div> : null}
              </li>
            ))}
          </ul>
        )}
      </section>
      <div className="grid min-w-0 gap-3 lg:grid-cols-2">
        <section className="tilo-frame min-w-0 p-3" data-testid="service-map-interventions">
          <h2 className="mb-2 text-base font-medium">Openstaande interventies</h2>
          {model.interventions.length === 0 ? (
            <p className="text-sm leading-relaxed text-muted-foreground">Geen openstaande interventie.</p>
          ) : (
            <ul className="m-0 grid list-none gap-3 p-0">
              {model.interventions.map((visit) => (
                <li key={visit.id} className="min-w-0 border-t border-[hsl(12_14%_86%)] pt-3 first:border-0 first:pt-0" data-testid="service-map-intervention">
                  <Link href={`/dienst-na-verkoop/dossiers/${visit.dossierId}`} className="font-medium underline underline-offset-2">
                    {visit.number}
                  </Link>
                  <div className="text-sm">{visit.customer}</div>
                  <div className="text-sm text-muted-foreground">{visit.title}</div>
                  <StatusText point={visit} />
                  {visit.planLabel ? <div className="text-sm">Interventie · {visit.planLabel}</div> : null}
                  {visit.mapsUrl && visit.address ? (
                    <a href={visit.mapsUrl} target="_blank" rel="noopener noreferrer" data-testid="service-map-intervention-link" className={linkClass}>
                      {visit.address}
                    </a>
                  ) : (
                    <div className="text-sm text-muted-foreground">Geen adres op de interventie.</div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="tilo-frame min-w-0 p-3" data-testid="service-map-vans">
          <h2 className="mb-2 text-base font-medium">Voorbeeldwagens</h2>
          <ul className="m-0 grid list-none gap-3 p-0">
            {model.vans.map((van) => (
              <li key={van.id} className="min-w-0 border-t border-[hsl(12_14%_86%)] pt-3 first:border-0 first:pt-0" data-testid="service-map-van">
                <div className="font-medium">{van.label}</div>
                <a href={van.mapsUrl} target="_blank" rel="noopener noreferrer" data-testid="service-map-van-link" className={linkClass}>
                  {van.municipality}
                </a>
                <div className="text-sm text-muted-foreground">Voorbeeld in een willekeurige Vlaamse gemeente. Geen track and trace.</div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
