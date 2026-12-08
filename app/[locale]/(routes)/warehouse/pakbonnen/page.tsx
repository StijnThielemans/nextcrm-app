import { redirect } from "next/navigation";
import Container from "@/app/[locale]/(routes)/components/ui/Container";
import { AuthenticationError, requireAuthenticated } from "@/lib/authz";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Pakbonnen",
};

export default async function WarehousePakbonnenPage() {
  try {
    await requireAuthenticated();
  } catch (error) {
    if (error instanceof AuthenticationError) redirect("/");
    throw error;
  }

  return (
    <Container title="Pakbonnen" description="Pakbonnen komen later.">
      <p data-testid="warehouse-pakbonnen">Pakbonnen komen later.</p>
    </Container>
  );
}
