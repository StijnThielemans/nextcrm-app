import { getTranslations } from "next-intl/server";
import Container from "@/app/[locale]/(routes)/components/ui/Container";
import { FacturatieScherm } from "@/components/facturatie/FacturatieScherm";
import { requireAuthenticated } from "@/lib/authz";
import { billingLabels } from "@/lib/facturatie/copy";
import { listVorderingConcepten } from "@/lib/projectleiding/vordering-data";
import { listServiceConcepten } from "@/lib/service/data";

export default async function FacturatiePage(props: { searchParams: Promise<{ actie?: string }> }) {
  const user = await requireAuthenticated();
  const { actie } = await props.searchParams;
  const concepten = [...await listVorderingConcepten(user), ...await listServiceConcepten(user)];
  return (
    <Container bare>
      <FacturatieScherm stap="overzicht" actie={actie} labels={billingLabels(await getTranslations("Billing"))} concepten={concepten} />
    </Container>
  );
}
