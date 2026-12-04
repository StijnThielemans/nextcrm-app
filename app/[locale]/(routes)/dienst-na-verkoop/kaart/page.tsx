import Container from "@/app/[locale]/(routes)/components/ui/Container";
import { ServiceKaart } from "@/components/service/ServiceKaart";
import { Link } from "@/i18n/navigation";
import { requireAuthenticated } from "@/lib/authz";
import { listOpenMapDossiers } from "@/lib/service/data";
import { buildServiceMap } from "@/lib/service/kaart";

export const dynamic = "force-dynamic";

function mapSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] ?? 1;
}

export default async function ServiceMapPage() {
  const user = await requireAuthenticated();
  const dossiers = await listOpenMapDossiers(user);
  const model = buildServiceMap(dossiers, mapSeed());
  return (
    <Container
      title="Kaart"
      description="Google Maps met elk openstaand dossier dat een adres of gemeente heeft. Afgeronde en gesloten dossiers staan er niet op. Elke status heeft een eigen kleur op het punt. Een adres opent in een nieuw tabblad. De koppeling met track and trace moet nog gemaakt worden."
      actions={
        <Link href="/dienst-na-verkoop/dossiers" className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm">
          Alle dossiers
        </Link>
      }
    >
      <ServiceKaart model={model} />
    </Container>
  );
}
