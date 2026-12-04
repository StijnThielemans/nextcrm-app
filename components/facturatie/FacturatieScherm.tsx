import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import {
  ACTIES,
  EXACT_KOPPELING,
  FACTUUR_FLOW,
  FACTUUR_STATUSSEN,
  LEGE_BEDRAG,
  OUDERDOM_EMMERS,
  POST_FLOW,
  STATUS_TEGELS,
  facturatieScherm,
  isFacturatieActie,
  type FacturatieActie,
  type FacturatieKolom,
  type FacturatieStap,
} from "@/lib/facturatie/scherm";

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

export function FacturatieScherm({
  stap,
  actie,
  compact = false,
  scope,
}: {
  stap: FacturatieStap;
  actie?: string;
  compact?: boolean;
  scope?: FacturatieScope;
}) {
  const scherm = schermVan(stap);
  const melding = actie && isFacturatieActie(actie) ? ACTIES[actie] : null;
  const toonLijst = stap !== "aanmaken" && stap !== "creditnota";

  return (
    <div className="space-y-3" data-testid={compact ? "facturatie-blok" : "facturatie"} data-stap={stap}>
      {compact ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">
            {scope ? `Voor ${scope.soort === "project" ? "project" : "dossier"} ${scope.naam}. ` : null}
            {EXACT_KOPPELING}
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
              <span className="font-normal text-muted-foreground">· {scherm.title}</span>
            </h1>
          </div>
          <p className="max-w-3xl text-sm text-muted-foreground">{EXACT_KOPPELING}</p>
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
      {!compact && (stap === "aanmaken" || stap === "creditnota") && <FactuurInvoer stap={stap} />}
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
          kolommen={scherm.kolommen}
          leeg={scherm.leeg}
          keuze={stap === "afdrukken" || stap === "overzicht"}
          statussen={stap === "overzicht"}
        />
      )}
    </div>
  );
}

export function FacturatieBlok({ scope }: { scope: FacturatieScope }) {
  return <FacturatieScherm stap="overzicht" compact scope={scope} />;
}

function Flow({ stap }: { stap: FacturatieStap }) {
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
                {scherm.title}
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
              {scherm.title}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

function StatusTegels({ actief }: { actief: FacturatieStap }) {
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
            <div className="text-sm text-muted-foreground">{tegel.label}</div>
            <div className="text-2xl font-semibold tabular-nums text-[hsl(var(--tilo-ink))]" data-bedrag="leeg">
              {LEGE_BEDRAG}
            </div>
            <div className="text-xs text-muted-foreground">Bedrag volgt uit Exact</div>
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
  kolommen,
  leeg,
  keuze,
  statussen,
}: {
  kolommen: FacturatieKolom[];
  leeg: string;
  keuze: boolean;
  statussen: boolean;
}) {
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
              <th key={kolom.key} className="px-3 py-2 font-medium">{kolom.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <td colSpan={kolommen.length + (keuze ? 1 : 0)} className="px-3 py-6 text-sm text-muted-foreground">
              {leeg}
            </td>
          </tr>
        </tbody>
      </table>
    </section>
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
          <input className={veld} type="date" name="peildatum" />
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
            <div className="text-lg font-semibold tabular-nums" data-bedrag="leeg">{LEGE_BEDRAG}</div>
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
          <input className={veld} type="date" name="factuurdatum" />
        </label>
        <label className="grid gap-1 text-sm">
          Lay-out
          <input className={veld} name="layout" placeholder="Lay-out van de relatie" autoComplete="off" />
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

function FactuurInvoer({ stap }: { stap: "aanmaken" | "creditnota" }) {
  const credit = stap === "creditnota";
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
          ? "Een definitieve factuur wijzig je niet. Je maakt een creditnota. Er is nog geen factuur om te corrigeren."
          : "Kies de relatie, vul de regels, en sla op. Opslaan boekt nog niets. Definitief wordt de factuur pas bij afdrukken of versturen."}
      </p>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <fieldset className="grid gap-2 rounded-md border border-[hsl(215_14%_84%)] p-3">
          <legend className="px-1 text-sm font-medium">Relatie</legend>
          <Veld label="Besteld door" name="besteld-door" />
          <Veld label="Factuur voor" name="factuur-voor" />
          <Veld label="Contactpersoon" name="contact" />
          {credit && <Veld label="Bij factuur" name="bij-factuur" />}
        </fieldset>
        <fieldset className="grid gap-2 rounded-md border border-[hsl(215_14%_84%)] p-3">
          <legend className="px-1 text-sm font-medium">Factuur</legend>
          <Veld label="Factuurdatum" name="factuurdatum" type="date" />
          <Veld label="Vervaldatum" name="vervaldatum" type="date" />
          <label className="grid gap-1 text-sm">
            Betalingsconditie
            <select className={veld} name="betalingsconditie" defaultValue="">
              <option value="">Kies een betalingsconditie</option>
              <option>Contant</option>
              <option>14 dagen</option>
              <option>30 dagen</option>
              <option>60 dagen</option>
            </select>
          </label>
          <Veld label="Uw referentie" name="referentie" />
          <Veld label="Omschrijving" name="omschrijving" />
          <Veld label="Valuta" name="valuta" placeholder="Valuta" />
          <Veld label="Document" name="document" placeholder="Bijlage" />
        </fieldset>
      </div>
      <div className="max-w-full overflow-x-auto">
        <table className="tilo-grid tilo-stack w-full text-base md:text-sm">
          <thead>
            <tr className="text-left text-xs font-medium text-muted-foreground">
              {schermVan("aanmaken").kolommen.map((kolom) => (
                <th key={kolom.key} className="px-2 py-2 font-medium">{kolom.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              {schermVan("aanmaken").kolommen.map((kolom) => (
                <td key={kolom.key} className="px-2 py-2" data-label={kolom.label}>
                  <input
                    className={veld}
                    name={`regel-${kolom.key}`}
                    aria-label={kolom.label}
                    autoComplete="off"
                    inputMode={kolom.key === "aantal" || kolom.key === "nettoprijs" || kolom.key === "korting" || kolom.key === "bedrag" ? "decimal" : "text"}
                  />
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <dl className="ml-auto grid w-full max-w-xs gap-1 text-sm">
        {["Totaal excl. btw", "Btw", "Totaal incl. btw"].map((label) => (
          <div key={label} className="flex items-baseline justify-between gap-4 border-t border-[hsl(215_14%_88%)] py-1">
            <dt>{label}</dt>
            <dd className="tabular-nums" data-bedrag="leeg">{LEGE_BEDRAG}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Veld({ label, name, type = "text", placeholder }: { label: string; name: string; type?: string; placeholder?: string }) {
  return (
    <label className="grid gap-1 text-sm">
      {label}
      <input className={veld} name={name} type={type} placeholder={placeholder ?? label} autoComplete="off" />
    </label>
  );
}
