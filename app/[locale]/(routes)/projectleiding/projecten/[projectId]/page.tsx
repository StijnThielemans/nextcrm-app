import { notFound } from "next/navigation";
import Container from "@/app/[locale]/(routes)/components/ui/Container";
import { requireAuthenticated } from "@/lib/authz";
import { listFollowUpAssignees, listFollowUpTasks } from "@/lib/sales/follow-up-tasks";
import { getProjectScreen } from "@/lib/sales/projects";
import { ProjectScreen } from "./ProjectScreen";

export default async function ProjectPage(props: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await props.params;
  const user = await requireAuthenticated();
  const project = await getProjectScreen(user, projectId);
  if (!project) notFound();
  const [tasks, assignees] = await Promise.all([
    listFollowUpTasks(user, project.id),
    listFollowUpAssignees(user),
  ]);
  return (
    <Container bare>
      <ProjectScreen project={project} tasks={tasks} assignees={assignees} currentUserId={user.id} />
    </Container>
  );
}
