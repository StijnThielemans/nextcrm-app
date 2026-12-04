"use client";

import { useState, useTransition } from "react";
import { useRouter } from "@/i18n/navigation";
import { Link } from "@/i18n/navigation";
import { linkServiceEmailAction, searchServiceDossierHitsAction } from "@/actions/service/actions";

export function ServiceEmailActions({ emailId }: { emailId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [hits, setHits] = useState<{ id: string; number: string; title: string; customer: string }[]>([]);

  return (
    <div className="flex flex-wrap items-center gap-2 px-4 pb-3 text-sm" data-testid="service-email-actions">
      <Link className="underline" href={`/dienst-na-verkoop/dossiers/nieuw?email=${emailId}&origin=email`}>
        Maak servicedossier
      </Link>
      <button type="button" className="underline" onClick={() => setOpen((value) => !value)}>
        Voeg toe aan bestaand servicedossier
      </button>
      {open && (
        <form
          className="flex w-full flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            startTransition(async () => {
              const result = await searchServiceDossierHitsAction(query);
              setHits(result);
            });
          }}
        >
          <div className="flex gap-2">
            <input className="h-9 flex-1 rounded border bg-background px-2" placeholder="Nummer of klant" value={query} onChange={(event) => setQuery(event.target.value)} />
            <button type="submit" className="h-9 rounded border px-3" disabled={pending}>Zoek</button>
          </div>
          {error && <p className="text-destructive">{error}</p>}
          {hits.map((hit) => (
            <button
              key={hit.id}
              type="button"
              className="text-left underline"
              onClick={() => {
                startTransition(async () => {
                  const saved = await linkServiceEmailAction(hit.id, emailId);
                  if ("error" in saved) {
                    setError(saved.error);
                    return;
                  }
                  setError(null);
                  router.push(`/dienst-na-verkoop/dossiers/${hit.id}`);
                });
              }}
            >
              {hit.number} · {hit.customer} · {hit.title}
            </button>
          ))}
        </form>
      )}
    </div>
  );
}
