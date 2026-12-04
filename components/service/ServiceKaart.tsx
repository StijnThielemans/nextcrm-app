import { Link } from "@/i18n/navigation";
import { EXAMPLE_DOSSIER_NOTE, MUNICIPALITY_PIN_NOTE, NO_OPEN_DOSSIERS, type ServiceMapModel } from "@/lib/service/kaart";
import { GoogleServiceMap, type GoogleMarker } from "./GoogleServiceMap";

const linkClass = "inline-flex min-h-11 items-center break-words text-[hsl(var(--tilo-deep))] underline decoration-[hsl(var(--tilo))] underline-offset-2";

export function ServiceKaart({ model }: { model: ServiceMapModel }) {
  const markers: GoogleMarker[] = [
    ...model.examples.flatMap((dossier) => (dossier.lat != null && dossier.lng != null ? [{
      id: dossier.id,
      lat: dossier.lat,
      lng: dossier.lng,
      label: `Voorbeelddossier ${dossier.number}, ${dossier.municipality}`,
      href: dossier.mapsUrl,
      kind: "example" as const,
      testId: "service-map-example-pin",
    }] : [])),
    ...model.dossiers.flatMap((dossier) => (dossier.lat != null && dossier.lng != null ? [{
      id: dossier.id,
      lat: dossier.lat,
      lng: dossier.lng,
      label: `${dossier.number}, ${dossier.municipality ?? dossier.customer}`,
      href: dossier.mapsUrl,
      kind: "dossier" as const,
      testId: "service-map-pin",
    }] : [])),
    ...model.vans.map((van) => ({
      id: van.id,
      lat: van.lat,
      lng: van.lng,
      label: `${van.label}, ${van.municipality}`,
      href: van.mapsUrl,
      kind: "van" as const,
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
        <div className="flex flex-wrap gap-x-4 gap-y-1 px-1 pt-2 text-sm">
          <span className="inline-flex min-h-11 items-center gap-2">
            <span className="inline-block size-3 rounded-full bg-[#ea4335]" aria-hidden />
            Voorbeelddossier
          </span>
          <span className="inline-flex min-h-11 items-center gap-2">
            <span className="inline-block size-3 rounded-full bg-[#b31412]" aria-hidden />
            Echt openstaand dossier
          </span>
          <span className="inline-flex min-h-11 items-center gap-2">
            <span className="inline-block size-3 rounded-full bg-[#1a73e8]" aria-hidden />
            Voorbeeldwagen
          </span>
        </div>
        <p className="px-1 text-sm leading-relaxed">Een adres met een link opent in Google Maps, in een nieuw tabblad.</p>
        <p className="px-1 pb-2 text-sm leading-relaxed text-muted-foreground">{MUNICIPALITY_PIN_NOTE} {EXAMPLE_DOSSIER_NOTE}</p>
      </div>
      <div className="grid min-w-0 gap-3 lg:grid-cols-2">
        <section className="tilo-frame min-w-0 p-3" data-testid="service-map-examples">
          <h2 className="mb-2 text-base font-medium">Voorbeelddossiers</h2>
          <p className="mb-2 text-sm leading-relaxed">{EXAMPLE_DOSSIER_NOTE}</p>
          <ul className="m-0 grid list-none gap-3 p-0">
            {model.examples.map((dossier) => (
              <li key={dossier.id} className="min-w-0 border-t border-[hsl(12_14%_86%)] pt-3 first:border-0 first:pt-0" data-testid="service-map-example">
                <div className="font-medium">{dossier.number}</div>
                <div className="text-sm">Voorbeeld · {dossier.title}</div>
                {dossier.mapsUrl && dossier.municipality ? (
                  <a href={dossier.mapsUrl} target="_blank" rel="noopener noreferrer" data-testid="service-map-example-link" className={linkClass}>
                    {dossier.municipality}
                  </a>
                ) : null}
                {dossier.nearestExample ? <div className="text-sm leading-relaxed">{dossier.nearestExample}</div> : null}
              </li>
            ))}
          </ul>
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
                  <div className="text-sm">{dossier.statusLabel}{dossier.assignee ? ` · ${dossier.assignee}` : ""}</div>
                  {dossier.mapsUrl && dossier.address ? (
                    <a href={dossier.mapsUrl} target="_blank" rel="noopener noreferrer" data-testid="service-map-dossier-link" className={linkClass}>
                      {dossier.address}
                    </a>
                  ) : (
                    <div className="text-sm text-muted-foreground">Geen adres op het dossier.</div>
                  )}
                  {dossier.address && dossier.lat == null ? (
                    <div className="text-sm text-muted-foreground">Geen punt op de kaart. Alleen een Vlaamse gemeente uit het dossier krijgt een stip.</div>
                  ) : null}
                  {dossier.nearestExample ? <div className="text-sm leading-relaxed">{dossier.nearestExample}</div> : null}
                </li>
              ))}
            </ul>
          )}
        </section>
    </div>
  );
}
