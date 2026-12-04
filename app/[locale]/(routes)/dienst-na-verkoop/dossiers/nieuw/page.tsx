import Container from "@/app/[locale]/(routes)/components/ui/Container";
import { requireAuthenticated } from "@/lib/authz";
import { listAssignees, loadNewDossierContext } from "@/lib/service/data";
import { DossierForm } from "./DossierForm";

export default async function NewServiceDossierPage(props: {
  searchParams: Promise<{ account?: string; project?: string; email?: string; origin?: string }>;
}) {
  const query = await props.searchParams;
  const user = await requireAuthenticated();
  const [initial, assignees] = await Promise.all([
    loadNewDossierContext(user, query),
    listAssignees(user),
  ]);
  return (
    <Container title="Nieuw dossier" description="Eén formulier voor e-mail, telefoon en lopende werf.">
      <DossierForm initial={initial} assignees={assignees} />
    </Container>
  );
}
