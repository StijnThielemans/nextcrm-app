import { notFound } from "next/navigation";
import Container from "@/app/[locale]/(routes)/components/ui/Container";
import { WerffotoNumbering } from "@/app/[locale]/(routes)/projectleiding/werffotos/[projectId]/WerffotoNumbering";
import { requireAuthenticated } from "@/lib/authz";
import { getWerffotoWorkspace } from "@/lib/projectleiding/werffoto-data";
import { OfferteRenovation } from "./OfferteRenovation";

export default async function DossierWerffotosPage(props: { params: Promise<{ dossierId: string }> }) {
  const { dossierId } = await props.params;
  const user = await requireAuthenticated();
  const workspace = await getWerffotoWorkspace(user, dossierId, "offerte");
  if (!workspace) notFound();
  return (
    <Container bare>
      {workspace.renovation ? (
        <OfferteRenovation workspace={workspace} />
      ) : (
        <WerffotoNumbering
          workspace={workspace}
          returnHref={`/crm/dossiers/${workspace.id}`}
          returnLabel="Offertedossier"
        />
      )}
    </Container>
  );
}
