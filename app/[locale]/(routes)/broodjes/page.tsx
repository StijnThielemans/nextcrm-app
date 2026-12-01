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
  let viewerId: string;
  try {
    viewerId = (await requireAuthenticated()).id;
  } catch (error) {
    if (error instanceof AuthenticationError) redirect("/");
    throw error;
  }

  const board = await getBroodjesBoard(viewerId);

  return (
    <Container
      title="Broodjes"
      description="Kies wie er is en vul het broodje in. Het rad kiest wie de bestelling haalt."
    >
      <BroodjesBoard initial={board} />
    </Container>
  );
}
