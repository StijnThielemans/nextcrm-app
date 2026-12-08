import { OrderFollow } from "@/app/[locale]/(routes)/projectleiding/projecten/[projectId]/OrderFollow";
import { Link } from "@/i18n/navigation";
import type { WarehouseProjectOrders } from "@/lib/warehouse/orders";

/** Each project keeps the Bestellingen block from the project screen. */
export function WarehouseOrders({ projects }: { projects: WarehouseProjectOrders[] }) {
  if (projects.length === 0) {
    return <p data-testid="warehouse-orders-empty">Nog geen projecten.</p>;
  }
  return (
    <div className="space-y-4">
      {projects.map((project) => (
        <section
          key={project.id}
          className="tilo-frame space-y-3 p-3"
          data-testid="warehouse-project"
          data-project={project.projectNumber}
        >
          <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <Link href={`/projectleiding/projecten/${project.id}`} className="text-base font-medium underline md:text-[13px]">
              {project.projectNumber}
            </Link>
            {project.name ? <span className="text-base md:text-[13px]">{project.name}</span> : null}
            {project.customerName ? <span className="text-base text-muted-foreground md:text-[13px]">{project.customerName}</span> : null}
          </header>
          <OrderFollow projectId={project.id} documents={project.documents} locked={project.locked} />
        </section>
      ))}
    </div>
  );
}
