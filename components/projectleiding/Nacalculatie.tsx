"use client";

import { useState } from "react";
import { useRouter } from "@/i18n/navigation";
import { uploadCalculatieOverzichtAction } from "@/actions/crm/projectleiding/calculatie";
import { uploadDocumentFile } from "@/app/[locale]/(routes)/crm/sales/upload-pdf";
import { centenTekst, urenTekstUitHonderdsten, type CalculatieUur } from "@/lib/projectleiding/calculatie-overzicht";
import type { NacalculatieCategorieRij, NacalculatieView, NacalculatieZonderCategorie } from "@/lib/projectleiding/nacalculatie";

const UUR_LABEL: Record<CalculatieUur["label"], string> = {
  productie: "Productie",
  montage: "Montage",
  werf: "Montage op de werf",
};

function euroTekst(centen: number) {
  return `€ ${centenTekst(centen)}`;
}

function verschilCenten(uitvoering: number, raming: number) {
  const delta = uitvoering - raming;
  if (delta > 0) return `${euroTekst(delta)} boven de raming`;
  if (delta < 0) return `${euroTekst(-delta)} onder de raming`;
  return "gelijk aan de raming";
}

function verschilUren(uitvoering: number | null, raming: number | null) {
  if (uitvoering == null || raming == null) return null;
  const delta = uitvoering - raming;
  if (delta > 0) return `${urenTekstUitHonderdsten(delta)} u boven de raming`;
  if (delta < 0) return `${urenTekstUitHonderdsten(-delta)} u onder de raming`;
  return "gelijk aan de raming";
}

function UurRij({ uur, testId }: { uur: CalculatieUur; testId: string }) {
  return (
    <p className="tabular-nums" data-testid={testId}>
      {UUR_LABEL[uur.label]}
      {uur.naam !== UUR_LABEL[uur.label] ? ` (${uur.naam})` : ""}
      {": "}
      {uur.urenTekst}
      {uur.tariefTekst ? ` · ${uur.tariefTekst}` : ""}
      {uur.bedrag ? ` · ${uur.bedrag.tekst}` : ""}
      {uur.verkoop ? <span className="font-semibold"> · verkoop {uur.verkoop.tekst}</span> : null}
    </p>
  );
}

const KOLOM = "min-w-0 space-y-2 rounded-lg bg-[hsl(var(--tilo-wash))] p-3";

export function NacalculatieBlok({
  dossierId,
  locked,
  view,
  modus,
}: {
  dossierId: string;
  locked: boolean;
  view: NacalculatieView;
  modus: "project" | "offerte";
}) {
  const overzicht = view.overzicht;
  const status = modus === "project" ? view.rendabel : "onbekend";
  const statusTekst = status === "ja" ? "Rendabel" : status === "nee" ? "Niet rendabel" : modus === "project" ? "Nog geen calculatieoverzicht" : "Raming";
  const offerte = <Offerte overzicht={overzicht} />;
  return (
    <section className="tilo-frame space-y-3 p-3 text-sm" data-testid={modus === "project" ? "project-nacalculatie" : "dossier-nacalculatie"} data-rendabel={status}>
      <h2 className="flex flex-wrap items-center gap-2 text-xs font-medium">
        <span aria-hidden className="size-1.5 rounded-full bg-[hsl(var(--tilo))]" />
        Nacalculatie
        {modus === "project" ? (
          <span className="rounded-full bg-[hsl(var(--tilo-wash))] px-2 py-0.5 text-xs font-semibold text-[hsl(var(--tilo-ink))]" data-testid="nacalculatie-status">
            {statusTekst}
          </span>
        ) : null}
      </h2>
      <CalculatieUpload dossierId={dossierId} locked={locked} />
      {modus === "project" ? (
        <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-2" data-testid="nacalculatie-kolommen" data-layout="naast-elkaar">
          {offerte}
          <Uitvoering view={view} />
        </div>
      ) : (
        <>
          {offerte}
          <p className="text-muted-foreground">Of het project rendabel is, staat op het projectdossier.</p>
        </>
      )}
      <CategorieVergelijk categorieen={view.categorieen} zonderCategorie={view.zonderCategorie} />
    </section>
  );
}

function Offerte({ overzicht }: { overzicht: NacalculatieView["overzicht"] }) {
  return (
    <div className={KOLOM} data-testid="nacalculatie-offerte">
      <h3 className="text-xs font-semibold">Offerte</h3>
      {!overzicht ? (
        <p data-testid="nacalculatie-leeg">Nog geen calculatieoverzicht. Upload het Word-bestand (.docx) hier of op het offertedossier.</p>
      ) : (
        <>
          {overzicht.bestand ? <p data-testid="nacalculatie-bestand">{overzicht.bestand}</p> : null}
          {overzicht.projectnaam ? <p>Projectnaam: {overzicht.projectnaam}</p> : null}
          {overzicht.bron ? <p>Calculatie: {overzicht.bron}</p> : null}
          <div data-testid="nacalculatie-materiaal">
            <p className="font-medium">Materiaalkosten zonder winst</p>
            <ul className="space-y-0.5">
              {overzicht.materiaal.map((regel) => (
                <li key={`${regel.naam}-${regel.netto.tekst}`} className="tabular-nums" data-telt-mee={regel.teltMee ? "ja" : "nee"}>
                  {regel.naam}
                  {regel.toelichting ? ` · ${regel.toelichting}` : ""}
                  {": "}
                  {regel.netto.tekst}
                  {regel.verkoop ? <span className="font-semibold"> · verkoop {regel.verkoop.tekst}</span> : null}
                  {!regel.teltMee ? " · zit in totaal profielen" : ""}
                </li>
              ))}
            </ul>
            <p className="tabular-nums font-medium" data-testid="nacalculatie-materiaal-raming">
              Som {euroTekst(overzicht.materiaalNettoCenten)}
            </p>
          </div>
          <div data-testid="nacalculatie-uren-raming">
            <p className="font-medium">Uren</p>
            {overzicht.uren.productie ? <UurRij uur={overzicht.uren.productie} testId="nacalculatie-uren-productie" /> : null}
            {overzicht.uren.montage ? <UurRij uur={overzicht.uren.montage} testId="nacalculatie-uren-montage" /> : null}
            {overzicht.uren.werf ? <UurRij uur={overzicht.uren.werf} testId="nacalculatie-uren-werf" /> : null}
            {overzicht.urenHonderdsten != null ? (
              <p className="tabular-nums" data-testid="nacalculatie-uren-som">Som {urenTekstUitHonderdsten(overzicht.urenHonderdsten)} u</p>
            ) : null}
          </div>
          {overzicht.verkoopTotaal ? (
            <p className="tabular-nums font-semibold" data-testid="nacalculatie-verkoop">
              Verkoop {overzicht.verkoopTotaal.tekst}
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}

function Uitvoering({ view }: { view: NacalculatieView }) {
  const raming = view.overzicht;
  const urenVerschil = verschilUren(view.urenHonderdsten, raming?.urenHonderdsten ?? null);
  return (
    <div className={KOLOM} data-testid="nacalculatie-uitvoering">
      <h3 className="text-xs font-semibold">Uitvoering</h3>
      <div data-testid="nacalculatie-materiaal-uitvoering">
        <p className="font-medium">Materiaal, orderbevestigingen excl. btw</p>
        {view.bevestigingen.length === 0 ? <p>Nog geen orderbevestiging.</p> : null}
        <ul className="space-y-0.5">
          {view.bevestigingen.map((rij) => (
            <li key={rij.id} className="tabular-nums">
              {rij.naam}
              {rij.centen != null ? `: ${euroTekst(rij.centen)}` : ": geen prijs excl. btw"}
            </li>
          ))}
        </ul>
        <p className="tabular-nums font-medium">Som {euroTekst(view.materiaalUitvoeringCenten)}</p>
        {view.materiaalZonderPrijs > 0 ? <p>{view.materiaalZonderPrijs} orderbevestiging zonder prijs excl. btw telt niet mee.</p> : null}
        {raming ? <p data-testid="nacalculatie-materiaal-verschil">{verschilCenten(view.materiaalUitvoeringCenten, raming.materiaalNettoCenten)}</p> : null}
      </div>
      <div data-testid="nacalculatie-uren-uitvoering">
        <p className="font-medium">Uren, in- en uitklokken</p>
        <p className="tabular-nums">{view.urenLabel ?? "Nog geen uren."}</p>
        {view.openInklok ? <p>Er loopt een inklok. Die uren tellen mee na het uitklokken.</p> : null}
        {view.uurprijsCenten == null ? (
          <p data-testid="nacalculatie-geen-uurprijs">Geen uurprijs: er staat geen tarief in de app.</p>
        ) : (
          <p className="tabular-nums" data-testid="nacalculatie-uurprijs">Uurprijs {euroTekst(view.uurprijsCenten)}</p>
        )}
        {urenVerschil ? <p data-testid="nacalculatie-uren-verschil">{urenVerschil}</p> : null}
      </div>
    </div>
  );
}

function bedragOf(centen: number | null, leeg: string) {
  return centen == null ? leeg : euroTekst(centen);
}

function CategorieVergelijk({
  categorieen,
  zonderCategorie,
}: {
  categorieen: NacalculatieCategorieRij[];
  zonderCategorie: NacalculatieZonderCategorie[];
}) {
  return (
    <div className="space-y-2" data-testid="nacalculatie-vergelijk">
      <h3 className="text-xs font-semibold">Kosten per categorie</h3>
      {categorieen.map((rij) => (
        <div key={rij.categorie} className="space-y-1" data-testid="nacalculatie-categorie" data-categorie={rij.categorie}>
          <p className="font-medium">{rij.categorie}</p>
          <div className="grid grid-cols-2 gap-3" data-layout="naast-elkaar" data-testid="nacalculatie-categorie-kolommen">
            <p className="tabular-nums" data-testid="nacalculatie-categorie-offerte">
              Offerte {bedragOf(rij.offerteCenten, "geen bedrag")}
            </p>
            <p className="tabular-nums" data-testid="nacalculatie-categorie-uitvoering">
              Uitvoering {bedragOf(rij.uitvoeringCenten, rij.zonderPrijs > 0 ? "geen prijs excl. btw" : "geen bestelling")}
              {rij.uitvoeringCenten != null && rij.zonderPrijs > 0
                ? `. ${rij.zonderPrijs} bestelling zonder prijs excl. btw telt niet mee.`
                : ""}
            </p>
          </div>
        </div>
      ))}
      {zonderCategorie.length > 0 ? (
        <div data-testid="nacalculatie-zonder-categorie">
          <p className="font-medium">Zonder categorie</p>
          <ul className="space-y-0.5">
            {zonderCategorie.map((rij) => (
              <li key={rij.id} className="tabular-nums">
                {rij.naam}
                {rij.centen != null ? `: ${euroTekst(rij.centen)}` : ""}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function CalculatieUpload({ dossierId, locked }: { dossierId: string; locked: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (locked) return null;
  return (
    <div className="space-y-1">
      <label className="flex min-h-11 cursor-pointer items-center justify-center rounded-2xl border border-dashed border-border px-3 py-2 text-center text-sm text-muted-foreground">
        {busy ? "Bezig met inlezen…" : "Calculatieoverzicht (.docx)"}
        <input
          className="sr-only"
          type="file"
          accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          data-testid="calculatie-upload"
          disabled={busy}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            setBusy(true);
            setError(null);
            void leesBestand(dossierId, file).then((message) => {
              setBusy(false);
              if (message) setError(message);
              else router.refresh();
            });
          }}
        />
      </label>
      {error ? <p className="text-destructive" data-testid="calculatie-upload-error">{error}</p> : null}
    </div>
  );
}

async function leesBestand(dossierId: string, file: File): Promise<string | null> {
  const uploaded = await uploadDocumentFile(file);
  if ("error" in uploaded) return uploaded.error ?? "Het bestand opslaan is mislukt.";
  const result = await uploadCalculatieOverzichtAction(dossierId, uploaded);
  return "error" in result ? result.error : null;
}
