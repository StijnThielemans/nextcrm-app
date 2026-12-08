import { notFound } from "next/navigation";
import Container from "@/app/[locale]/(routes)/components/ui/Container";
import { requireAuthenticated } from "@/lib/authz";
import { sellerNameForUser } from "@/lib/sales/aanvraag-fields";
import { listPlannedDossierAppointments } from "@/lib/sales/planning-data";
import { laatsteCalculatieOverzicht } from "@/lib/projectleiding/calculatie-data";
import { getDossier } from "@/lib/sales/service";
import { listFollowUpAssignees, listFollowUpTasks } from "@/lib/sales/follow-up-tasks";
import { listPendingOfferteboxAttachments } from "@/lib/sales/offertebox-filing";
import { recordRecentOpen } from "@/lib/sales/recent-opens";
import { DossierPanel } from "./DossierPanel";

export default async function DossierPage(props: {
  params: Promise<{ dossierId: string }>;
  searchParams: Promise<{ bijlagen?: string }>;
}) {
  const { dossierId } = await props.params;
  const { bijlagen } = await props.searchParams;
  const user = await requireAuthenticated();
  const dossier = await getDossier(user, dossierId);
  if (!dossier) notFound();
  await recordRecentOpen(user.id, "DOSSIER", dossier.id);
  const [pendingAttachments, tasks, assignees, appointments, calculatie] = await Promise.all([
    listPendingOfferteboxAttachments(user, dossier.id),
    listFollowUpTasks(user, dossier.id),
    listFollowUpAssignees(user),
    listPlannedDossierAppointments(user, dossier.id),
    laatsteCalculatieOverzicht(dossier.id),
  ]);
  return (
    <Container bare>
      <DossierPanel
        dossier={dossier}
        pendingAttachments={pendingAttachments}
        promptAttachments={bijlagen === "1"}
        lockSeller={Boolean(sellerNameForUser(user))}
        tasks={tasks}
        assignees={assignees}
        currentUserId={user.id}
        appointments={appointments}
        calculatie={calculatie}
      />
    </Container>
  );
}
