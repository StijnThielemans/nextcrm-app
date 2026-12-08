import { redirect } from "next/navigation";
import Container from "@/app/[locale]/(routes)/components/ui/Container";
import { AuthenticationError, requireAuthenticated } from "@/lib/authz";
import { prismadb } from "@/lib/prisma";
import { loadBoard } from "@/lib/uren/data";
import { UrenBoard } from "./UrenBoard";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Uren",
};

export default async function UrenPage(props: { searchParams: Promise<{ periode?: string; dag?: string }> }) {
  const query = await props.searchParams;
  let board;
  try {
    const auth = await requireAuthenticated();
    const user = await prismadb.users.findUnique({
      where: { id: auth.id },
      select: { id: true, name: true, email: true, role: true, banned: true },
    });
    if (!user || user.banned || user.role === "partner") redirect("/");
    board = await loadBoard(user, user.role, new Date(), query);
  } catch (error) {
    if (error instanceof AuthenticationError) redirect("/");
    throw error;
  }

  return (
    <Container
      title="Uren"
      description="Klok in en uit op een project of dienstdossier. Die uren staan daar, en ook per dag, per week en per maand."
    >
      <UrenBoard key={`${board.periode}-${board.anchor}`} initial={board} />
    </Container>
  );
}
