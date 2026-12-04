import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import {
  flandersPath,
  MAP_H,
  MAP_W,
  MUNICIPALITY_PIN_NOTE,
  NO_OPEN_DOSSIERS,
  pinPositions,
  type ServiceMapModel,
} from "@/lib/service/kaart";

const linkClass = "inline-flex min-h-11 items-center break-words text-[hsl(var(--tilo-deep))] underline decoration-[hsl(var(--tilo))] underline-offset-2";

function MapPin({
  href,
  x,
  y,
  label,
  testId,
  children,
}: {
  href: string | null;
  x: number;
  y: number;
  label: string;
  testId: string;
  children: ReactNode;
}) {
  const body = (
    <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
      <title>{label}</title>
      {children}
    </g>
  );
  if (!href) return <g data-testid={testId}>{body}</g>;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" data-testid={testId} aria-label={label}>
      {body}
    </a>
  );
}

export function ServiceKaart({ model }: { model: ServiceMapModel }) {
  const plotted = [
    ...model.dossiers.flatMap((dossier) => (dossier.lat != null && dossier.lng != null ? [{ id: dossier.id, lat: dossier.lat, lng: dossier.lng }] : [])),
    ...model.vans.map((van) => ({ id: van.id, lat: van.lat, lng: van.lng })),
  ];
  const positions = pinPositions(plotted);
  return (
    <div className="grid min-w-0 gap-3" data-testid="service-map" data-layout="red">
      <p
        className="rounded-[0.9rem] border border-[hsl(var(--tilo))] bg-[hsl(var(--tilo-wash))] px-4 py-3 text-base leading-relaxed text-[hsl(var(--tilo-ink))]"
        data-testid="service-map-notice"
      >
        {model.notice}
      </p>
      <div className="tilo-frame min-w-0 p-2">
        <svg
          viewBox={`0 0 ${MAP_W} ${MAP_H}`}
          className="block h-auto w-full max-w-full"
          role="group"
          aria-label="Kaart van Vlaanderen met openstaande servicedossiers en voorbeeldwagens"
          data-testid="service-map-canvas"
        >
          <rect width={MAP_W} height={MAP_H} fill="hsl(var(--tilo-wash))" />
          <path d={flandersPath()} fill="hsl(var(--tilo) / 0.2)" stroke="hsl(var(--tilo-deep))" strokeWidth={2} />
          {model.dossiers.map((dossier) => {
            const point = positions.get(dossier.id);
            if (!point) return null;
            return (
              <MapPin
                key={dossier.id}
                href={dossier.mapsUrl}
                x={point.x}
                y={point.y}
                label={`${dossier.number}, ${dossier.municipality ?? dossier.customer}`}
                testId="service-map-pin"
              >
                <circle r={22} fill="transparent" />
                <circle r={8} fill="hsl(var(--tilo-deep))" stroke="#fff" strokeWidth={2} />
              </MapPin>
            );
          })}
          {model.vans.map((van) => {
            const point = positions.get(van.id);
            if (!point) return null;
            return (
              <MapPin key={van.id} href={van.mapsUrl} x={point.x} y={point.y} label={`${van.label}, ${van.municipality}`} testId="service-map-van-pin">
                <circle r={22} fill="transparent" />
                <rect x={-11} y={-7} width={22} height={12} rx={2} fill="#fff" stroke="hsl(var(--tilo-deep))" strokeWidth={2} />
                <circle cx={-6} cy={6} r={2.4} fill="hsl(var(--tilo-deep))" />
                <circle cx={6} cy={6} r={2.4} fill="hsl(var(--tilo-deep))" />
              </MapPin>
            );
          })}
        </svg>
        <div className="flex flex-wrap gap-x-4 gap-y-1 px-1 pt-2 text-sm">
          <span className="inline-flex min-h-11 items-center gap-2">
            <span className="inline-block size-3 rounded-full bg-[hsl(var(--tilo-deep))]" aria-hidden />
            Openstaand dossier
          </span>
          <span className="inline-flex min-h-11 items-center gap-2">
            <span className="inline-block size-3 rounded-sm border-2 border-[hsl(var(--tilo-deep))] bg-white" aria-hidden />
            Voorbeeldwagen
          </span>
        </div>
        <p className="px-1 text-sm leading-relaxed">Een adres met een link opent in Google Maps, in een nieuw tabblad.</p>
        <p className="px-1 pb-2 text-sm leading-relaxed text-muted-foreground">{MUNICIPALITY_PIN_NOTE}</p>
      </div>
      <div className="grid min-w-0 gap-3 lg:grid-cols-2">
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
