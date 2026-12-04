import { getTranslations } from "next-intl/server";
import Container from "@/app/[locale]/(routes)/components/ui/Container";
import { Link } from "@/i18n/navigation";
import { requireAuthenticated } from "@/lib/authz";
import { FollowUpTasks } from "@/components/sales/FollowUpTasks";
import { listMyFollowUpTasks } from "@/lib/sales/follow-up-tasks";
import { ProjectBoard } from "./ProjectBoard";

export default async function ProjectleidingDashboardPage() {
  const t = await getTranslations("Sales");
  const user = await requireAuthenticated();
  const mine = await listMyFollowUpTasks(user);
  return (
    <Container
      title={t("projectleiding")}
      description={t("projectDashboardDescription")}
      actions={
        <Link href="/projectleiding/projecten" className="inline-flex h-9 items-center rounded-full border border-border px-4 text-sm">
          {t("projects")}
        </Link>
      }
    >
      <div className="mb-4">
        <FollowUpTasks tasks={mine} assignees={[]} quotes={[]} currentUserId={user.id} canWrite={false} mine />
      </div>
      <ProjectBoard />
    </Container>
  );
}
