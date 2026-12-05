import { getTranslations } from "next-intl/server";
import Container from "@/app/[locale]/(routes)/components/ui/Container";
import { FacturatieScherm } from "@/components/facturatie/FacturatieScherm";
import { requireAuthenticated } from "@/lib/authz";
import { billingLabels } from "@/lib/facturatie/copy";

export default async function FacturatiePage(props: { searchParams: Promise<{ actie?: string }> }) {
  await requireAuthenticated();
  const { actie } = await props.searchParams;
  return (
    <Container bare>
      <FacturatieScherm stap="overzicht" actie={actie} labels={billingLabels(await getTranslations("Billing"))} />
    </Container>
  );
}
