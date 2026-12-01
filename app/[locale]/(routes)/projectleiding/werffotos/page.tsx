import Container from "@/app/[locale]/(routes)/components/ui/Container";
import { requireAuthenticated } from "@/lib/authz";
import { listProjects } from "@/lib/sales/projects";
import { WerffotoProjectList } from "./WerffotoProjectList";

export default async function WerffotosPage() {
  const user = await requireAuthenticated();
  const rows = await listProjects(user);
  return (
    <Container
      title="Werffoto's nummeren"
      description="Kies een project. Daarna nummer je de foto's die bij dat project onder Bestanden staan."
    >
      <WerffotoProjectList rows={rows} />
    </Container>
  );
}
