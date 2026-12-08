import { notFound } from "next/navigation";
import Container from "@/app/[locale]/(routes)/components/ui/Container";
import { requireAuthenticated } from "@/lib/authz";
import { listFollowUpAssignees, listFollowUpTasks } from "@/lib/sales/follow-up-tasks";
import { getRaamfiches } from "@/lib/projectleiding/raamfiche-data";
import { listPlannedDossierAppointments } from "@/lib/sales/planning-data";
import { getProjectScreen } from "@/lib/sales/projects";
import { serviceBlockForProject } from "@/lib/service/data";
import { getVordering } from "@/lib/projectleiding/vordering-data";
import { urenOpProject } from "@/lib/uren/data";
import { laatsteCalculatieOverzicht } from "@/lib/projectleiding/calculatie-data";
import { bestellingenUitDocumenten, bevestigingenUitDocumenten, bouwNacalculatie } from "@/lib/projectleiding/nacalculatie";
import { legeVordering } from "@/lib/projectleiding/vordering";
import { ProjectScreen } from "./ProjectScreen";

export default async function ProjectPage(props: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await props.params;
  const user = await requireAuthenticated();
  const project = await getProjectScreen(user, projectId);
  if (!project) notFound();
  const [tasks, assignees, raamfiches, service, appointments, uren, calculatie] = await Promise.all([
    listFollowUpTasks(user, project.id),
    listFollowUpAssignees(user),
    getRaamfiches(user, project.id),
    serviceBlockForProject(user, project.id),
    listPlannedDossierAppointments(user, project.id),
    urenOpProject(project.id),
    laatsteCalculatieOverzicht(project.id),
  ]);
  const vordering = await getVordering(user, project.id) ?? legeVordering({
    id: project.id,
    projectNumber: project.projectNumber,
    customerName: project.customerName,
    status: project.status,
  });
  return (
    <Container bare>
      <ProjectScreen
        project={project}
        tasks={tasks}
        assignees={assignees}
        currentUserId={user.id}
        raamfiches={raamfiches}
        serviceDossiers={service}
        appointments={appointments}
        vordering={vordering}
        uren={uren}
        nacalculatie={bouwNacalculatie({
          overzicht: calculatie,
          bevestigingen: bevestigingenUitDocumenten(project.documents),
          bestellingen: bestellingenUitDocumenten(project.documents),
          minuten: uren.totalMinutes,
          openInklok: uren.open.length > 0,
        })}
      />
    </Container>
  );
}
