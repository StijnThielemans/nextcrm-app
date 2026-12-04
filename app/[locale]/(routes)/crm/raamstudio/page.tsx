import Container from "@/app/[locale]/(routes)/components/ui/Container";
import { requireAuthenticated } from "@/lib/authz";
import { raamstudioPlansForDossier } from "@/lib/raamstudio/dossier-plans";
import { RaamstudioPanel } from "./RaamstudioPanel";

export default async function RaamstudioPage({
  searchParams,
}: {
  searchParams: Promise<{ dossier?: string }>;
}) {
  const user = await requireAuthenticated();
  const { dossier: dossierId } = await searchParams;
  const selected = dossierId ? await raamstudioPlansForDossier(user, dossierId) : null;
  return (
    <Container bare title="RaamStudio" description="RaamStudio van dit offertedossier.">
      <RaamstudioPanel
        selected={selected}
        missing={Boolean(dossierId) && !selected}
      />
    </Container>
  );
}
