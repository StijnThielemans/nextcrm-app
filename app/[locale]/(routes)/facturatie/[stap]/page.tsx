import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import Container from "@/app/[locale]/(routes)/components/ui/Container";
import { FacturatieScherm } from "@/components/facturatie/FacturatieScherm";
import { requireAuthenticated } from "@/lib/authz";
import { billingLabels } from "@/lib/facturatie/copy";
import { isFacturatieStap } from "@/lib/facturatie/scherm";
import { listVorderingConcepten } from "@/lib/projectleiding/vordering-data";
import { listServiceConcepten } from "@/lib/service/data";

export default async function FacturatieStapPage(props: {
  params: Promise<{ stap: string }>;
  searchParams: Promise<{ actie?: string; factuur?: string }>;
}) {
  const { stap } = await props.params;
  if (!isFacturatieStap(stap) || stap === "overzicht") notFound();
  const user = await requireAuthenticated();
  const { actie, factuur } = await props.searchParams;
  const concepten = [...await listVorderingConcepten(user), ...await listServiceConcepten(user)];
  return (
    <Container bare>
      <FacturatieScherm
        stap={stap}
        actie={actie}
        labels={billingLabels(await getTranslations("Billing"))}
        concepten={concepten}
        openFactuurId={factuur}
      />
    </Container>
  );
}
