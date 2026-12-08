import { notFound } from "next/navigation";
import Container from "@/app/[locale]/(routes)/components/ui/Container";
import { requireAuthenticated } from "@/lib/authz";
import { getServiceDossier, listAssignees } from "@/lib/service/data";
import { urenOpDossier } from "@/lib/uren/data";
import { DossierScreen } from "./DossierScreen";

export default async function ServiceDossierPage(props: { params: Promise<{ dossierId: string }> }) {
  const { dossierId } = await props.params;
  const user = await requireAuthenticated();
  const [dossier, assignees, uren] = await Promise.all([
    getServiceDossier(user, dossierId),
    listAssignees(user),
    urenOpDossier(dossierId),
  ]);
  if (!dossier) notFound();
  return (
    <Container bare>
      <DossierScreen dossier={dossier} assignees={assignees} uren={uren} />
    </Container>
  );
}
