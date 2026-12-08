import { redirect } from "next/navigation";
import Container from "@/app/[locale]/(routes)/components/ui/Container";
import { AuthenticationError, requireAuthenticated } from "@/lib/authz";
import { loadWarehouseProjects, warehouseOrderCounts } from "@/lib/warehouse/orders";
import { WarehouseDashboard } from "./WarehouseDashboard";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Warehouse",
};

export default async function WarehouseDashboardPage() {
  let counts;
  try {
    const user = await requireAuthenticated();
    counts = warehouseOrderCounts(await loadWarehouseProjects(user));
  } catch (error) {
    if (error instanceof AuthenticationError) redirect("/");
    throw error;
  }

  return (
    <Container
      title="Warehouse"
      description="Aantallen van de bestellingen. Open betekent zonder orderbevestiging of zonder leverbon."
    >
      <WarehouseDashboard counts={counts} />
    </Container>
  );
}
