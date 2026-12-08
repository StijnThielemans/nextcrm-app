import { redirect } from "next/navigation";
import Container from "@/app/[locale]/(routes)/components/ui/Container";
import { AuthenticationError, requireAuthenticated } from "@/lib/authz";
import { loadWarehouseProjects } from "@/lib/warehouse/orders";
import { WarehouseOrders } from "../WarehouseOrders";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Bestellingen",
};

export default async function WarehouseBestellingenPage() {
  let projects;
  try {
    const user = await requireAuthenticated();
    projects = await loadWarehouseProjects(user);
  } catch (error) {
    if (error instanceof AuthenticationError) redirect("/");
    throw error;
  }

  return (
    <Container
      title="Bestellingen"
      description="Het bestellingenblok van elk project: bestelling, orderbevestiging en leverbon."
    >
      <WarehouseOrders projects={projects} />
    </Container>
  );
}
