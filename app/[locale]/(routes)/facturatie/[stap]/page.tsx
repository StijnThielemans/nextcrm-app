import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import Container from "@/app/[locale]/(routes)/components/ui/Container";
import { FacturatieScherm } from "@/components/facturatie/FacturatieScherm";
import { requireAuthenticated } from "@/lib/authz";
import { billingLabels } from "@/lib/facturatie/copy";
import { isFacturatieStap } from "@/lib/facturatie/scherm";

export default async function FacturatieStapPage(props: {
  params: Promise<{ stap: string }>;
  searchParams: Promise<{ actie?: string }>;
}) {
  const { stap } = await props.params;
  if (!isFacturatieStap(stap) || stap === "overzicht") notFound();
  await requireAuthenticated();
  const { actie } = await props.searchParams;
  return (
    <Container bare>
      <FacturatieScherm stap={stap} actie={actie} labels={billingLabels(await getTranslations("Billing"))} />
    </Container>
  );
}
