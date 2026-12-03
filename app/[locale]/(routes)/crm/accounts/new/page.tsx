import Container from "@/app/[locale]/(routes)/components/ui/Container";
import { NewCustomerScreen } from "./NewCustomerScreen";

export default function NewCustomerPage() {
  return (
    <Container bare>
      <NewCustomerScreen />
    </Container>
  );
}
