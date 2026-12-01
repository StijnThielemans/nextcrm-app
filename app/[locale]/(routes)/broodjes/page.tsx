import { redirect } from "next/navigation";
import Container from "@/app/[locale]/(routes)/components/ui/Container";
import { AuthenticationError, requireAuthenticated } from "@/lib/authz";
import { getBroodjesBoard } from "@/lib/broodjes/data";
import { BroodjesBoard } from "./BroodjesBoard";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Broodjes",
};

export default async function BroodjesPage() {
  try {
    await requireAuthenticated();
  } catch (error) {
    if (error instanceof AuthenticationError) redirect("/");
    throw error;
  }

  const board = await getBroodjesBoard();

  return (
    <Container
      title="Broodjes"
      description="Duid aan wie er is. Het rad kiest wie de broodjes haalt, en onthoudt dat per vrijdag."
    >
      <BroodjesBoard initial={board} />
    </Container>
  );
}
