import { getLocale } from "next-intl/server";
import Container from "@/app/[locale]/(routes)/components/ui/Container";
import { redirect } from "@/i18n/navigation";
import { requireAuthenticated } from "@/lib/authz";
import { raamstudioPlansForDossier } from "@/lib/raamstudio/dossier-plans";
import { raamstudioDossierHref } from "@/lib/raamstudio/workspace-model";
import { RaamstudioPanel } from "./RaamstudioPanel";

export default async function RaamstudioPage({
  searchParams,
}: {
  searchParams: Promise<{ dossier?: string }>;
}) {
  const { dossier: dossierId } = await searchParams;
  if (dossierId && !/[/?#\\]/.test(dossierId)) {
    redirect({ href: raamstudioDossierHref(dossierId), locale: await getLocale() });
  }
  const user = await requireAuthenticated();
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
