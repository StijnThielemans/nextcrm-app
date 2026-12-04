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

export default async function UrenPage() {
  let board;
  try {
    const auth = await requireAuthenticated();
    const user = await prismadb.users.findUnique({
      where: { id: auth.id },
      select: { id: true, name: true, email: true, role: true, banned: true },
    });
    if (!user || user.banned || user.role === "partner") redirect("/");
    board = await loadBoard(user, user.role);
  } catch (error) {
    if (error instanceof AuthenticationError) redirect("/");
    throw error;
  }

  return (
    <Container
      title="Uren"
      description="Op de werf stempel je op de Datafox-klok. Daarbuiten klok je hier in, op de gsm of op de computer."
    >
      <UrenBoard initial={board} />
    </Container>
  );
}
