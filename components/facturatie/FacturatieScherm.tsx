"use client";

import { createContext, useContext, type ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import {
  ACTIES,
  EXACT_KOPPELING,
  FACTUUR_FLOW,
  FACTUUR_STATUSSEN,
  OUDERDOM_EMMERS,
  POST_FLOW,
  STATUS_TEGELS,
  facturatieScherm,
  isFacturatieActie,
  type FacturatieActie,
  type FacturatieKolom,
  type FacturatieStap,
} from "@/lib/facturatie/scherm";
import {
  VOORBEELD_CREDIT,
  VOORBEELD_FACTUREN,
  VOORBEELD_LABEL,
  VOORBEELD_PEILDATUM,
  bedrag,
  btwCent,
  euro,
  exclCent,
  facturenVoor,
  inclCent,
  isStoredConcept,
  ouderdomCent,
  regelCellen,
  rijenVoor,
  tegelCent,
  toonDatum,
  type VoorbeeldFactuur,
} from "@/lib/facturatie/voorbeelden";

const BillingLabelsContext = createContext<BillingLabels | undefined>(undefined);

function columnName(kolom: FacturatieKolom, labels?: BillingLabels) {
  return labels?.column?.[kolom.key] ?? kolom.label;
}

function screenTitle(id: FacturatieStap, fallback: string, labels?: BillingLabels) {
  return labels?.title?.[id] ?? fallback;
}

const veld =
  "h-11 w-full rounded-md border border-[hsl(215_16%_76%)] bg-white px-2 text-base outline-none focus:border-[hsl(var(--tilo))] md:h-8 md:text-sm";

const primair =
  "inline-flex h-11 items-center justify-center rounded-full bg-[hsl(var(--tilo-deep))] px-3 text-base font-medium text-white md:h-8 md:text-sm";

const secundair =
  "inline-flex h-11 items-center justify-center rounded-full border border-border bg-white px-3 text-base md:h-8 md:text-sm";

export type FacturatieScope = {
  soort: "project" | "dienst-na-verkoop";
  naam: string;
};

function schermVan(stap: FacturatieStap) {
  const scherm = facturatieScherm(stap);
  if (!scherm) throw new Error(`Onbekend facturatiescherm: ${stap}`);
  return scherm;
}

function actieHref(stap: FacturatieStap, actie: FacturatieActie) {
  const href = schermVan(stap).href;
  return `${href}?actie=${actie}`;
}

export type BillingLabels = {
  exact?: string;
  vorderingConcept?: string;
  serviceConcept?: string;
  vorderingTotal?: string;
  title?: Partial<Record<FacturatieStap, string>>;
  column?: Partial<Record<string, string>>;
  tile?: Partial<Record<string, string>>;
  action?: Partial<Record<string, string>>;
  bucket?: Partial<Record<string, string>>;
};

export function FacturatieScherm({
  stap,
  actie,
  compact = false,
  scope,
  labels,
  concepten = [],
  openFactuurId,
}: {
  stap: FacturatieStap;
  actie?: string;
  compact?: boolean;
  scope?: FacturatieScope;
  labels?: BillingLabels;
  concepten?: VoorbeeldFactuur[];
  openFactuurId?: string;
}) {
  const scherm = schermVan(stap);
  const exact = labels?.exact ?? EXACT_KOPPELING;
  const title = labels?.title?.[stap] ?? scherm.title;
  const melding = actie && isFacturatieActie(actie) ? (labels?.action?.[actie] ?? ACTIES[actie]) : null;
  const toonLijst = stap !== "aanmaken" && stap !== "creditnota";

  return (
    <BillingLabelsContext.Provider value={labels}>
    <div className="space-y-3" data-testid={compact ? "facturatie-blok" : "facturatie"} data-stap={stap}>
      {compact ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">
            {scope ? `Voor ${scope.soort === "project" ? "project" : "dossier"} ${scope.naam}. ` : null}
            {exact}
          </p>
          <Link href="/facturatie" className="text-sm font-medium text-[hsl(var(--tilo-ink))] underline-offset-4 hover:underline">
            Naar Facturatie
          </Link>
        </div>
      ) : (
        <header className="tilo-frame space-y-2 px-4 py-3">
          <p className="text-xs text-muted-foreground">{scherm.pad}</p>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="flex min-w-0 items-center gap-2 text-lg font-semibold">
              <span aria-hidden className="h-4 w-[3px] rounded-full bg-[hsl(var(--tilo))]" />
              Facturatie
              <span className="font-normal text-muted-foreground">· {title}</span>
            </h1>
          </div>
          <p className="max-w-3xl text-sm text-muted-foreground">{exact}</p>
        </header>
      )}

      <Flow stap={stap} />
      <StatusTegels actief={stap} />

      {melding && (
        <p className="tilo-frame px-4 py-3 text-sm" role="status" data-testid="facturatie-melding">
          {melding}
        </p>
      )}

      {!compact && stap === "afdrukken" && <AfdrukVenster stap={stap} />}
      {!compact && (stap === "aanmaken" || stap === "creditnota") && (
        <FactuurInvoer stap={stap} concepten={concepten} openFactuurId={openFactuurId} />
      )}
      {!compact && stap === "ouderdom" && <Ouderdom />}
      {!compact && (stap === "openstaand" || stap === "vervallen" || stap === "betaald") && <PostFilters stap={stap} />}
      {!compact && stap === "historie" && (
        <div className="flex flex-wrap gap-2">
          <Knop href={actieHref(stap, "kopie")} kinderen="Kopie afdrukken" />
          <Knop href="/facturatie/creditnota" kinderen="Creditnota" />
        </div>
      )}
      {!compact && stap === "herinneringen" && (
        <div className="flex flex-wrap gap-2">
          <Knop href={actieHref(stap, "herinnering")} kinderen="Herinnering versturen" primair />
        </div>
      )}
      {!compact && stap === "terugkerend" && (
        <div className="flex flex-wrap gap-2">
          <Knop href="/facturatie/aanmaken" kinderen="Nieuw" primair />
          <Knop href={actieHref(stap, "genereren")} kinderen="Facturen genereren" />
        </div>
      )}

      {toonLijst && (
        <Lijst
          stap={stap}
          kolommen={scherm.kolommen}
          leeg={scherm.leeg}
          keuze={stap === "afdrukken" || stap === "overzicht"}
          statussen={stap === "overzicht"}
          concepten={concepten}
        />
      )}
    </div>
    </BillingLabelsContext.Provider>
  );
}

export function FacturatieBlok({
  scope,
  labels,
  concepten,
}: {
  scope: FacturatieScope;
  labels?: BillingLabels;
  concepten?: VoorbeeldFactuur[];
}) {
  return <FacturatieScherm stap="overzicht" compact scope={scope} labels={labels} concepten={concepten} />;
}

function Flow({ stap }: { stap: FacturatieStap }) {
  const labels = useContext(BillingLabelsContext);
  return (
    <nav className="tilo-frame space-y-2 px-3 py-2" aria-label="Facturatie in Exact" data-testid="facturatie-flow">
      <ol className="flex flex-wrap gap-1">
        {FACTUUR_FLOW.map((id, index) => {
          const scherm = schermVan(id);
          const aan = id === stap;
          return (
            <li key={id}>
              <Link
                href={scherm.href}
                data-testid={`facturatie-stap-${id}`}
                aria-current={aan ? "step" : undefined}
                className={`inline-flex h-11 items-center gap-2 rounded-full px-3 text-base hover:bg-[hsl(var(--tilo-wash))] md:h-8 md:text-sm ${aan ? "bg-[hsl(var(--tilo-wash))]" : ""}`}
              >
                <span className="grid size-5 place-items-center rounded-full bg-[hsl(var(--tilo-wash))] text-xs font-medium text-[hsl(var(--tilo-ink))]">
                  {index + 1}
                </span>
                {screenTitle(id, scherm.title, labels)}
              </Link>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap gap-x-3 gap-y-1 border-t border-[hsl(215_14%_88%)] pt-2 text-sm">
        {POST_FLOW.map((id) => {
          const scherm = schermVan(id);
          const aan = id === stap;
          return (
            <Link
              key={id}
              href={scherm.href}
              aria-current={aan ? "page" : undefined}
              className={`underline-offset-4 hover:underline ${aan ? "font-medium text-[hsl(var(--tilo-ink))]" : ""}`}
            >
              {screenTitle(id, scherm.title, labels)}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

function StatusTegels({ actief }: { actief: FacturatieStap }) {
  const labels = useContext(BillingLabelsContext);
  const totalen = tegelCent();
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3" data-testid="facturatie-tegels">
      {STATUS_TEGELS.map((tegel) => {
        const aan = actief === tegel.id;
        return (
          <Link
            key={tegel.id}
            href={schermVan(tegel.id).href}
            data-testid={`facturatie-tegel-${tegel.id}`}
            aria-current={aan ? "page" : undefined}
            className={`tilo-frame block px-4 py-3 ${aan ? "outline outline-2 outline-[hsl(var(--tilo))]" : ""}`}
          >
            <div className="text-sm text-muted-foreground">{labels?.tile?.[tegel.id] ?? tegel.label}</div>
            <div className="text-2xl font-semibold tabular-nums text-[hsl(var(--tilo-ink))]" data-bedrag="voorbeeld">
              {euro(totalen[tegel.id])}
            </div>
            <div className="text-xs text-muted-foreground">{VOORBEELD_LABEL}, geen boeking</div>
          </Link>
        );
      })}
    </div>
  );
}

function Opdrachtbalk({ kinderen }: { kinderen: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-[hsl(215_14%_88%)] px-3 py-2">
      {kinderen}
      <label className="ml-auto min-w-0 flex-1 sm:max-w-xs">
        <span className="sr-only">Zoeken</span>
        <input className={veld} type="search" name="q" placeholder="Zoeken" autoComplete="off" />
      </label>
      <details className="text-sm">
        <summary className={`${secundair} cursor-pointer list-none`}>Filters</summary>
        <div className="mt-2 grid gap-2 rounded-md border border-[hsl(215_14%_84%)] bg-white p-3">
          <FilterVeld label="Status" />
          <FilterVeld label="Periode" />
          <FilterVeld label="Relatie" />
          <label className="flex items-center gap-2">
            <input type="checkbox" />
            Achterstallig
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" />
            Verwachte late betaling
          </label>
        </div>
      </details>
      <details className="text-sm">
        <summary className={`${secundair} cursor-pointer list-none`}>Kolommen</summary>
        <ul className="mt-2 grid gap-1 rounded-md border border-[hsl(215_14%_84%)] bg-white p-3">
          {["Factuurnummer", "Omschrijving", "Relatie", "Factuurdatum", "Vervaldatum", "Bedrag", "Openstaand", "Betaald", "Vervallen", "Status"].map((kolom) => (
            <li key={kolom}>
              <label className="flex items-center gap-2">
                <input type="checkbox" defaultChecked />
                {kolom}
              </label>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}

function FilterVeld({ label }: { label: string }) {
  return (
    <label className="grid gap-1">
      <span className="text-xs text-muted-foreground">{label}</span>
      <input className={veld} placeholder={label} autoComplete="off" />
    </label>
  );
}

function Knop({ href, kinderen, primair: primary = false }: { href: string; kinderen: string; primair?: boolean }) {
  return (
    <Link href={href} className={primary ? primair : secundair}>
      {kinderen}
    </Link>
  );
}

function Lijst({
  stap,
  kolommen,
  leeg,
  keuze,
  statussen,
  concepten = [],
}: {
  stap: FacturatieStap;
  kolommen: FacturatieKolom[];
  leeg: string;
  keuze: boolean;
  statussen: boolean;
  concepten?: VoorbeeldFactuur[];
}) {
  const labels = useContext(BillingLabelsContext);
  const rijen = rijenVoor(stap, concepten);
  const metRegels = facturenVoor(stap, concepten);
  return (
    <section className="tilo-frame max-w-full overflow-x-auto" data-testid="facturatie-lijst">
      <Opdrachtbalk
        kinderen={
          <>
            <Knop href="/facturatie/aanmaken" kinderen="Nieuw" primair />
            <Knop href={actieHref("afdrukken", "afdrukken")} kinderen="Afdrukken" />
            <Knop href={actieHref("afdrukken", "email")} kinderen="E-mail" />
            <Knop href={actieHref("afdrukken", "volgen")} kinderen="Verzend en volgen" />
            <Knop href={actieHref("afdrukken", "peppol")} kinderen="Peppol" />
            <Knop href="/facturatie/historie" kinderen="Historie" />
          </>
        }
      />
      {statussen && (
        <ul className="flex flex-wrap gap-2 px-3 py-2 text-xs text-muted-foreground">
          {FACTUUR_STATUSSEN.map((status) => (
            <li key={status} className="rounded-full bg-[hsl(var(--tilo-wash))] px-2 py-1 text-[hsl(var(--tilo-ink))]">
              {status}
            </li>
          ))}
        </ul>
      )}
      <table className="tilo-grid tilo-stack w-full text-base md:text-sm">
        <thead>
          <tr className="text-left text-xs font-medium text-muted-foreground">
            {keuze && (
              <th className="w-10 px-3 py-2 font-medium">
                <span className="sr-only">Selectie</span>
              </th>
            )}
            {kolommen.map((kolom) => (
              <th key={kolom.key} className="px-3 py-2 font-medium">{columnName(kolom, labels)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rijen.length === 0 && (
            <tr>
              <td colSpan={kolommen.length + (keuze ? 1 : 0)} className="px-3 py-6 text-sm text-muted-foreground">
                {leeg}
              </td>
            </tr>
          )}
          {rijen.map((rij) => (
            <tr key={rij.id} data-testid={rij.concept ? "facturatie-concept" : "facturatie-rij"} data-voorbeeld={rij.concept ? "false" : "true"}>
              {keuze && (
                <td className="px-3 py-2" data-label="Selectie">
                  <input type="checkbox" defaultChecked disabled aria-label={`${rij.concept ? "Concept" : VOORBEELD_LABEL} ${rij.cellen.nummer ?? rij.cellen.omschrijving ?? ""}`} />
                </td>
              )}
              {kolommen.map((kolom, index) => (
                <td key={kolom.key} className="px-3 py-2" data-label={columnName(kolom, labels)}>
                  {index === 0 && (
                    <span className="mr-2 inline-flex rounded-full bg-[hsl(var(--tilo-wash))] px-2 py-0.5 text-xs font-medium text-[hsl(var(--tilo-ink))]">
                      {rij.concept ? "Concept" : VOORBEELD_LABEL}
                    </span>
                  )}
                  {rij.concept && kolom.key === "nummer" ? (
                    <Link href={`/facturatie/aanmaken?factuur=${rij.id}`} data-testid="facturatie-concept-link" className="tabular-nums underline-offset-4 hover:underline">
                      {rij.cellen[kolom.key]}
                    </Link>
                  ) : (
                    <span className={kolom.key === "bedrag" || kolom.key === "openstaand" || kolom.key === "betaald" || kolom.key === "nettoprijs" ? "tabular-nums" : undefined}>
                      {rij.cellen[kolom.key]}
                    </span>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {metRegels.length > 0 && <FactuurRegels facturen={metRegels} />}
    </section>
  );
}

function FactuurRegels({ facturen }: { facturen: VoorbeeldFactuur[] }) {
  const labels = useContext(BillingLabelsContext);
  const kolommen = schermVan("aanmaken").kolommen;
  return (
    <div className="space-y-4 border-t border-[hsl(215_14%_88%)] px-3 py-3" data-testid="facturatie-regels">
      {facturen.map((factuur) => (
        <div key={factuur.id} id={`regels-${factuur.id}`}>
          <h2 className="mb-2 text-sm font-medium">
            <span className="mr-2 inline-flex rounded-full bg-[hsl(var(--tilo-wash))] px-2 py-0.5 text-xs font-medium text-[hsl(var(--tilo-ink))]">
              {isStoredConcept(factuur) ? "Concept" : VOORBEELD_LABEL}
            </span>
            Regels · {factuur.nummer} · {factuur.klant} · {toonDatum(factuur.datum)}
          </h2>
          <table className="tilo-grid tilo-stack w-full text-base md:text-sm">
            <thead>
              <tr className="text-left text-xs font-medium text-muted-foreground">
                {kolommen.map((kolom) => (
                  <th key={kolom.key} className="px-2 py-2 font-medium">{columnName(kolom, labels)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {factuur.regels.map((item) => {
                const cellen = regelCellen(item);
                return (
                  <tr key={`${factuur.id}-${item.artikel}`} data-testid="facturatie-regel">
                    {kolommen.map((kolom) => (
                      <td key={kolom.key} className="px-2 py-2 tabular-nums" data-label={columnName(kolom, labels)}>{cellen[kolom.key]}</td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
          <Totalen factuur={factuur} />
        </div>
      ))}
    </div>
  );
}

function Totalen({ factuur }: { factuur: VoorbeeldFactuur }) {
  const labels = useContext(BillingLabelsContext);
  if (factuur.vastBedragCent != null) {
    return (
      <dl className="ml-auto mt-2 grid w-full max-w-xs gap-1 text-sm">
        <div className="flex items-baseline justify-between gap-4 border-t border-[hsl(215_14%_88%)] py-1">
          <dt>{labels?.vorderingTotal ?? "Te factureren"}</dt>
          <dd className="tabular-nums" data-bedrag={factuur.herkomst === "dienst" ? "dienst" : "vordering"}>{bedrag(factuur.vastBedragCent)}</dd>
        </div>
      </dl>
    );
  }
  const rijen = [
    ["Totaal excl. btw", exclCent(factuur)],
    ["Btw", btwCent(factuur)],
    ["Totaal incl. btw", inclCent(factuur)],
  ] as const;
  return (
    <dl className="ml-auto mt-2 grid w-full max-w-xs gap-1 text-sm">
      {rijen.map(([label, cent]) => (
        <div key={label} className="flex items-baseline justify-between gap-4 border-t border-[hsl(215_14%_88%)] py-1">
          <dt>{label}</dt>
          <dd className="tabular-nums" data-bedrag="voorbeeld">{bedrag(cent)}</dd>
        </div>
      ))}
    </dl>
  );
}

function PostFilters({ stap }: { stap: FacturatieStap }) {
  const tabs = [
    { id: "naam", label: "Factuur (relatie): naam", href: "/facturatie/openstaand" },
    { id: "code", label: "Factuur (relatie): code", href: "/facturatie/openstaand?tab=code" },
  ];
  return (
    <div className="tilo-frame flex flex-wrap items-center gap-2 px-3 py-2 text-sm" data-testid="facturatie-postfilters">
      {tabs.map((tab) => (
        <Link
          key={tab.id}
          href={tab.href}
            className={`inline-flex h-11 items-center border-b-2 px-2 md:h-8 ${stap === "openstaand" && tab.id === "naam" ? "border-[hsl(var(--tilo))]" : "border-transparent"}`}
        >
          {tab.label}
        </Link>
      ))}
      <Link
        href="/facturatie/vervallen"
        className={`inline-flex h-11 items-center rounded-full px-3 md:h-8 ${stap === "vervallen" ? "bg-[hsl(var(--tilo-wash))] text-[hsl(var(--tilo-ink))]" : ""}`}
        aria-current={stap === "vervallen" ? "page" : undefined}
      >
        Achterstallig
      </Link>
    </div>
  );
}

function Ouderdom() {
  return (
    <section className="tilo-frame space-y-3 p-3" data-testid="facturatie-ouderdom">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <label className="grid gap-1 text-sm">
          Peildatum
          <input className={veld} type="date" name="peildatum" defaultValue={VOORBEELD_PEILDATUM} readOnly />
        </label>
        <fieldset className="grid gap-1 text-sm">
          <legend>Rekenen vanaf</legend>
          <label className="flex items-center gap-2">
            <input type="radio" name="vanaf" value="vervaldatum" defaultChecked />
            Vervaldatum
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="vanaf" value="factuurdatum" />
            Factuurdatum
          </label>
        </fieldset>
        <div className="flex flex-wrap items-end gap-2">
          <Knop href="/facturatie/vervallen" kinderen="Alleen achterstallig" />
          <Knop href="/facturatie/ouderdom" kinderen="Vernieuwen" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-6">
        {OUDERDOM_EMMERS.map((emmer) => (
          <div key={emmer} className="rounded-md border border-[hsl(215_14%_84%)] px-3 py-2">
            <div className="text-xs text-muted-foreground">{emmer}</div>
            <div className="text-lg font-semibold tabular-nums" data-bedrag="voorbeeld">{euro(ouderdomCent()[emmer] ?? 0)}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

function AfdrukVenster({ stap }: { stap: FacturatieStap }) {
  return (
    <section className="tilo-frame space-y-3 p-4" data-testid="facturatie-afdrukvenster">
      <h2 className="text-sm font-medium">Factuurdatum en lay-out</h2>
      <p className="text-sm text-muted-foreground">
        In Exact kies je hier de facturen, en daarna Afdrukken, E-mail, Verzend en volgen, Verzenden op de klant, of Peppol. Pas die stap maakt de factuur definitief.
      </p>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <label className="grid gap-1 text-sm">
          Factuurdatum
          <input className={veld} type="date" name="factuurdatum" defaultValue={VOORBEELD_FACTUREN[0].datum} readOnly />
        </label>
        <label className="grid gap-1 text-sm">
          Lay-out
          <input className={veld} name="layout" defaultValue="Voorbeeldlay-out" readOnly autoComplete="off" />
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <Knop href={actieHref(stap, "afdrukken")} kinderen="Afdrukken" primair />
        <Knop href={actieHref(stap, "email")} kinderen="E-mail" />
        <Knop href={actieHref(stap, "volgen")} kinderen="Verzend en volgen" />
        <Knop href={actieHref(stap, "klant")} kinderen="Verzenden op klant" />
        <Knop href={actieHref(stap, "peppol")} kinderen="Peppol" />
      </div>
    </section>
  );
}

function FactuurInvoer({
  stap,
  concepten = [],
  openFactuurId,
}: {
  stap: "aanmaken" | "creditnota";
  concepten?: VoorbeeldFactuur[];
  openFactuurId?: string;
}) {
  const labels = useContext(BillingLabelsContext);
  const credit = stap === "creditnota";
  const gekozen = credit ? undefined : concepten.find((factuur) => factuur.id === openFactuurId && isStoredConcept(factuur));
  const factuur = credit ? VOORBEELD_CREDIT : (gekozen ?? VOORBEELD_FACTUREN[0]);
  const kolommen = schermVan("aanmaken").kolommen;
  return (
    <div className="tilo-frame space-y-4 p-4" data-testid="facturatie-invoer">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-base font-medium">{credit ? "Creditnota" : "Verkoopfactuur"}</h2>
        <span className="rounded-full bg-[hsl(var(--tilo-wash))] px-2 py-0.5 text-xs font-medium text-[hsl(var(--tilo-ink))]">Concept</span>
        <div className="ml-auto flex flex-wrap gap-2">
          <Knop href={actieHref(stap, "opslaan")} kinderen="Opslaan" primair />
          <Knop href={actieHref(stap, "proefafdruk")} kinderen="Proefafdruk" />
          <Knop href="/facturatie/afdrukken" kinderen="Afdrukken en versturen" />
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        {credit
          ? `Voorbeeld van een creditnota op ${factuur.referentie}. Er wordt niets gecrediteerd.`
          : gekozen
            ? (gekozen.herkomst === "dienst"
              ? (labels?.serviceConcept ?? "Concept uit het dienstdossier. Klaar ter controle. Geen koppeling met Exact.")
              : (labels?.vorderingConcept ?? "Concept uit de vorderingsstaat. Klaar ter controle. Geen koppeling met Exact."))
            : "Voorbeeld van een concept. Opslaan boekt nog niets. Definitief wordt een factuur in Exact pas bij afdrukken of versturen."}
      </p>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <fieldset className="grid gap-2 rounded-md border border-[hsl(215_14%_84%)] p-3">
          <legend className="px-1 text-sm font-medium">Relatie</legend>
          <Veld label="Besteld door" name="besteld-door" value={factuur.klant} />
          <Veld label="Factuur voor" name="factuur-voor" value={factuur.klant} />
          <Veld label="Contactpersoon" name="contact" value={factuur.contact} />
          {credit && <Veld label="Bij factuur" name="bij-factuur" value={factuur.referentie} />}
        </fieldset>
        <fieldset className="grid gap-2 rounded-md border border-[hsl(215_14%_84%)] p-3">
          <legend className="px-1 text-sm font-medium">Factuur</legend>
          <Veld label="Factuurdatum" name="factuurdatum" type="date" value={factuur.datum} />
          <Veld label="Vervaldatum" name="vervaldatum" type="date" value={factuur.vervaldatum} />
          <label className="grid gap-1 text-sm">
            Betalingsconditie
            <select className={veld} name="betalingsconditie" defaultValue={factuur.conditie} disabled>
              <option>Contant</option>
              <option>14 dagen</option>
              <option>30 dagen</option>
              <option>60 dagen</option>
            </select>
          </label>
          <Veld label="Uw referentie" name="referentie" value={factuur.referentie} />
          <Veld label="Omschrijving" name="omschrijving" value={factuur.omschrijving} />
          <Veld label="Valuta" name="valuta" value={factuur.valuta} />
          <Veld label="Document" name="document" value="Geen bijlage" />
        </fieldset>
      </div>
      <div className="max-w-full overflow-x-auto">
        <table className="tilo-grid tilo-stack w-full text-base md:text-sm">
          <thead>
            <tr className="text-left text-xs font-medium text-muted-foreground">
              {kolommen.map((kolom) => (
                <th key={kolom.key} className="px-2 py-2 font-medium">{columnName(kolom, labels)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {factuur.regels.map((item) => {
              const cellen = regelCellen(item);
              return (
                <tr key={item.artikel} data-testid="facturatie-regel">
                  {kolommen.map((kolom) => (
                    <td key={kolom.key} className="px-2 py-2" data-label={columnName(kolom, labels)}>
                      <input className={veld} name={`regel-${item.artikel}-${kolom.key}`} aria-label={columnName(kolom, labels)} defaultValue={cellen[kolom.key]} readOnly />
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Totalen factuur={factuur} />
    </div>
  );
}

function Veld({ label, name, type = "text", value }: { label: string; name: string; type?: string; value: string }) {
  return (
    <label className="grid gap-1 text-sm">
      {label}
      <input className={veld} name={name} type={type} defaultValue={value} readOnly autoComplete="off" />
    </label>
  );
}
