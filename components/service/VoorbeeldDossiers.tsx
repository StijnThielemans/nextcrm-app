import { EXAMPLE_DOSSIER_NOTE, exampleDossiers } from "@/lib/service/kaart";

const linkClass = "inline-flex min-h-11 items-center break-words text-[hsl(var(--tilo-deep))] underline decoration-[hsl(var(--tilo))] underline-offset-2";

/** Ten sample dossiers. They are not customers and they are not stored. */
export function VoorbeeldDossiers() {
  const rows = exampleDossiers();
  return (
    <section className="tilo-frame mt-3 min-w-0 p-3" data-testid="service-examples">
      <h2 className="text-base font-medium">Voorbeelddossiers</h2>
      <p className="mb-2 text-sm leading-relaxed text-[hsl(var(--tilo-ink))]">{EXAMPLE_DOSSIER_NOTE}</p>
      <ul className="m-0 grid list-none gap-2 p-0">
        {rows.map((row) => (
          <li key={row.id} className="min-w-0 border-t border-[hsl(12_14%_86%)] pt-2 first:border-0 first:pt-0" data-testid="service-example">
            <div className="font-medium">{row.number}</div>
            <div className="text-sm">Voorbeeld · {row.title}</div>
            {row.mapsUrl ? (
              <a href={row.mapsUrl} target="_blank" rel="noopener noreferrer" className={linkClass}>
                {row.municipality}
              </a>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
