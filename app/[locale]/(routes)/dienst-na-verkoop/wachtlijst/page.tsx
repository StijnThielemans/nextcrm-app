import { PlanningBoardPage } from "../../planning/PlanningBoardPage";

export default async function ServiceQueuePage(props: { searchParams: Promise<{ week?: string; view?: string }> }) {
  const { week, view } = await props.searchParams;
  return <PlanningBoardPage board="dienst-na-verkoop" week={week} view={view} queue />;
}
