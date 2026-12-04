import { notFound } from "next/navigation";
import Container from "@/app/[locale]/(routes)/components/ui/Container";
import { RaamstudioWorkspace } from "@/app/[locale]/(routes)/crm/raamstudio/RaamstudioWorkspace";
import { requireAuthenticated } from "@/lib/authz";
import { raamstudioPlansForDossier } from "@/lib/raamstudio/dossier-plans";

export default async function DossierRaamstudioPage(props: { params: Promise<{ dossierId: string }> }) {
  const { dossierId } = await props.params;
  const user = await requireAuthenticated();
  const dossier = await raamstudioPlansForDossier(user, dossierId);
  if (!dossier) notFound();
  return (
    <Container
      bare
      title="RaamStudio"
      description={dossier.number ? `RaamStudio van ${dossier.number}` : "RaamStudio van dit offertedossier."}
    >
      <RaamstudioWorkspace dossier={dossier} calculatie />
    </Container>
  );
}
