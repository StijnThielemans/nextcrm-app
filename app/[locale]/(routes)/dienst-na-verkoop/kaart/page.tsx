import { getTranslations } from "next-intl/server";
import Container from "@/app/[locale]/(routes)/components/ui/Container";
import { ServiceKaart, type ServiceMapCopy } from "@/components/service/ServiceKaart";
import { Link } from "@/i18n/navigation";
import { requireAuthenticated } from "@/lib/authz";
import { listOpenMapDossiers } from "@/lib/service/data";
import { buildServiceMap } from "@/lib/service/kaart";
import { SERVICE_STATUSES } from "@/lib/service/labels";

export const dynamic = "force-dynamic";

function mapCopy(t: (key: string) => string): ServiceMapCopy {
  const status: Record<string, string> = {};
  for (const code of SERVICE_STATUSES) status[code] = t(`status.${code}`);
  return {
    exampleVan: t("exampleVan"),
    pinHint: t("pinHint"),
    openDossiers: t("openDossiers"),
    noAddress: t("noAddress"),
    noPin: t("noPin"),
    openVisits: t("openVisits"),
    noVisits: t("noVisits"),
    visit: t("visit"),
    noVisitAddress: t("noVisitAddress"),
    exampleVans: t("exampleVans"),
    exampleVanNote: t("exampleVanNote"),
    hoverCustomer: t("hoverCustomer"),
    hoverDescription: t("hoverDescription"),
    hoverStatus: t("hoverStatus"),
    hoverPlace: t("hoverPlace"),
    hoverNoTrace: t("hoverNoTrace"),
    zoomIn: t("zoomIn"),
    zoomOut: t("zoomOut"),
    showAll: t("showAll"),
    mapLabel: t("mapLabel"),
    status,
  };
}

function mapSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] ?? 1;
}

export default async function ServiceMapPage() {
  const t = await getTranslations("Service");
  const user = await requireAuthenticated();
  const dossiers = await listOpenMapDossiers(user);
  const model = buildServiceMap(dossiers, mapSeed());
  return (
    <Container
      title={t("map")}
      description={t("mapDescription")}
      actions={
        <Link href="/dienst-na-verkoop/dossiers" className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm">
          {t("allDossiers")}
        </Link>
      }
    >
      <ServiceKaart model={model} copy={mapCopy(t)} />
    </Container>
  );
}
