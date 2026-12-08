"use client";

import { useState } from "react";
import { OrderFollow } from "@/app/[locale]/(routes)/projectleiding/projecten/[projectId]/OrderFollow";
import { Link } from "@/i18n/navigation";
import type { WarehouseProjectOrders } from "@/lib/warehouse/orders";

type WerfIdentity = {
  name: string | null;
  projectNumber: string;
};

/** Werfnaam, and the project number shown on the same row. A customer name does not match. */
export function warehouseProjectsMatchingWerf<T extends WerfIdentity>(projects: readonly T[], query: string): T[] {
  const needle = query.trim().toLocaleLowerCase("nl-BE");
  if (!needle) return projects.slice();
  return projects.filter((project) => {
    const name = (project.name ?? "").toLocaleLowerCase("nl-BE");
    const number = project.projectNumber.toLocaleLowerCase("nl-BE");
    return name.includes(needle) || number.includes(needle);
  });
}

/** Each werf stays closed until its header is opened. The body is the project Bestellingen block. */
export function WarehouseOrders({ projects }: { projects: WarehouseProjectOrders[] }) {
  const [query, setQuery] = useState("");
  if (projects.length === 0) {
    return <p data-testid="warehouse-orders-empty">Nog geen projecten.</p>;
  }
  return <WarehouseOrdersList projects={projects} query={query} onQuery={setQuery} />;
}

export function WarehouseOrdersList({
  projects,
  query,
  onQuery,
}: {
  projects: WarehouseProjectOrders[];
  query: string;
  onQuery?: (query: string) => void;
}) {
  const shown = warehouseProjectsMatchingWerf(projects, query);
  return (
    <div className="space-y-3">
      <label className="block max-w-md" htmlFor="warehouse-werf-search">
        <span className="mb-1 block text-sm text-muted-foreground md:text-[11px]">Zoek werf</span>
        <input
          id="warehouse-werf-search"
          type="search"
          value={query}
          onChange={(event) => onQuery?.(event.target.value)}
          placeholder="Naam van de werf"
          autoComplete="off"
          data-testid="warehouse-werf-search"
          className="h-11 w-full rounded-md border border-[hsl(215_16%_76%)] bg-white px-3 text-base outline-none focus:border-[hsl(var(--tilo))] md:h-9 md:text-[13px]"
        />
      </label>
      {shown.length === 0 ? (
        <p data-testid="warehouse-werf-none">Geen werf met die naam.</p>
      ) : (
        <div className="space-y-2">
          {shown.map((project) => (
            <WerfWindow key={project.id} project={project} />
          ))}
        </div>
      )}
    </div>
  );
}

function WerfWindow({ project }: { project: WarehouseProjectOrders }) {
  return (
    <section
      className="tilo-frame"
      data-testid="warehouse-project"
      data-project={project.projectNumber}
      data-werf={project.name ?? ""}
    >
      <details className="group">
        <summary className="flex cursor-pointer list-none flex-wrap items-baseline gap-x-3 gap-y-1 px-3 py-2 [&::-webkit-details-marker]:hidden">
          <span
            aria-hidden
            className="inline-block size-2 shrink-0 self-center border-b border-r border-current -translate-y-px -rotate-45 transition-transform group-open:translate-y-[-1px] group-open:rotate-45"
          />
          <Link
            href={`/projectleiding/projecten/${project.id}`}
            className="text-base font-medium underline md:text-[13px]"
            onClick={(event) => event.stopPropagation()}
          >
            {project.projectNumber}
          </Link>
          {project.name ? <span className="text-base md:text-[13px]">{project.name}</span> : null}
          {project.customerName ? (
            <span className="text-base text-muted-foreground md:text-[13px]">{project.customerName}</span>
          ) : null}
        </summary>
        <div className="border-t border-[hsl(12_14%_82%)] p-3">
          <OrderFollow projectId={project.id} documents={project.documents} locked={project.locked} />
        </div>
      </details>
    </section>
  );
}
