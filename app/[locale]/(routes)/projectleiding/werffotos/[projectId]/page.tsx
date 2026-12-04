import { notFound } from "next/navigation";
import Container from "@/app/[locale]/(routes)/components/ui/Container";
import { requireAuthenticated } from "@/lib/authz";
import { getWerffotoWorkspace } from "@/lib/projectleiding/werffoto-data";
import { WerffotoNumbering } from "./WerffotoNumbering";

export default async function WerffotoProjectPage(props: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await props.params;
  const user = await requireAuthenticated();
  const workspace = await getWerffotoWorkspace(user, projectId, "projectleiding");
  if (!workspace) notFound();
  return (
    <Container bare>
      <WerffotoNumbering
        workspace={workspace}
        returnHref={`/projectleiding/projecten/${workspace.id}`}
        returnLabel="Project"
      />
    </Container>
  );
}
