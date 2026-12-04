import Container from "@/app/[locale]/(routes)/components/ui/Container";
import { FacturatieScherm } from "@/components/facturatie/FacturatieScherm";
import { requireAuthenticated } from "@/lib/authz";

export default async function FacturatiePage(props: { searchParams: Promise<{ actie?: string }> }) {
  await requireAuthenticated();
  const { actie } = await props.searchParams;
  return (
    <Container bare>
      <FacturatieScherm stap="overzicht" actie={actie} />
    </Container>
  );
}
