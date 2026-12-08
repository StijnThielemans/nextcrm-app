"use client";

import { useState } from "react";
import { useRouter } from "@/i18n/navigation";
import { QuoteDossierLink } from "@/components/crm/QuoteDossierLink";
import { WerffotoNumbering } from "@/app/[locale]/(routes)/projectleiding/werffotos/[projectId]/WerffotoNumbering";
import { PhotoWithNumbers, type PhotoInfoLabel, type PhotoNumberMark } from "@/app/[locale]/(routes)/projectleiding/werffotos/PhotoWithNumbers";
import { saveRenovationCalculatieAction } from "@/actions/crm/projectleiding/werffotos";
import { OfferteNumberedPdf } from "./OfferteNumberedPdf";
import { RAAMINFO_OPTIONS } from "@/lib/raamstudio/workspace-model";
import { RENOVATION_WINDOW_TYPES, type RenovationLabelInput, type RenovationMeasureInput } from "@/lib/projectleiding/renovation-calculatie";
import type { WerffotoWorkspace } from "@/lib/projectleiding/werffoto-data";

const steps = ["Nummeren", "Maten", "Raaminfo"] as const;

export function OfferteRenovation({ workspace }: { workspace: WerffotoWorkspace }) {
  const router = useRouter();
  const draft = workspace.renovation ?? { measures: [], labels: [] };
  const [step, setStep] = useState<(typeof steps)[number]>("Nummeren");
  const [measures, setMeasures] = useState<RenovationMeasureInput[]>(draft.measures);
  const [labels, setLabels] = useState<RenovationLabelInput[]>(draft.labels);
  const [category, setCategory] = useState("Onderaansluiting");
  const [labelText, setLabelText] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const numbers = workspace.photos.flatMap((photo) => photo.annotations.flatMap((annotation) => {
    const number = annotation.number.trim();
    if (!number) return [];
    const mark: PhotoNumberMark = {
      number,
      x: annotation.label_x,
      y: annotation.label_y,
      active: true,
      points: annotation.points,
      rect: annotation.rect,
    };
    return [{ number, photoName: photo.name, url: photo.url, mark }];
  }));
  const infoPhotos = workspace.photos.flatMap((photo) => {
    const marks = photo.annotations.flatMap((annotation): PhotoNumberMark[] => {
      const number = annotation.number.trim();
      if (!number) return [];
      return [{
        number,
        x: annotation.label_x,
        y: annotation.label_y,
        points: annotation.points,
        rect: annotation.rect,
      }];
    });
    if (!marks.length) return [];
    return [{ name: photo.name, url: photo.url, marks }];
  });

  function measureFor(number: string): RenovationMeasureInput {
    return measures.find((item) => item.number === number) ?? {
      number,
      windowType: "",
      widthMm: "",
      heightMm: "",
      note: "",
    };
  }

  function updateMeasure(number: string, patch: Partial<RenovationMeasureInput>) {
    setMeasures((current) => {
      const existing = current.find((item) => item.number === number) ?? {
        number,
        windowType: "",
        widthMm: "",
        heightMm: "",
        note: "",
      };
      return [...current.filter((item) => item.number !== number), { ...existing, ...patch, number }];
    });
  }

  async function save() {
    setBusy(true);
    setNotice(null);
    const result = await saveRenovationCalculatieAction(workspace.id, {
      photos: workspace.photos.map((photo) => ({ name: photo.name, annotations: photo.annotations })),
      measures,
      labels,
    });
    setBusy(false);
    if ("error" in result && result.error) {
      setNotice(result.error);
      return;
    }
    setNotice("Opgeslagen in het calculatieproject.");
    router.refresh();
  }

  return (
    <div className="space-y-3" data-testid="offerte-renovation">
      <QuoteDossierLink
        dossierId={workspace.id}
        number={workspace.dossierNumber}
        testId="werffoto-dossier-link"
        pin
      />
      <div className="flex flex-wrap gap-2">
        {steps.map((item, index) => (
          <button
            key={item}
            type="button"
            data-testid={`renovation-step-${item}`}
            className={`inline-flex h-8 items-center rounded-full px-3 text-sm ${step === item ? "bg-[hsl(var(--tilo-deep))] text-white" : "border border-border"}`}
            onClick={() => setStep(item)}
          >
            {index + 1} · {item}
          </button>
        ))}
      </div>
      {step === "Nummeren" ? (
        <WerffotoNumbering
          workspace={workspace}
          returnHref={`/crm/dossiers/${workspace.id}`}
          returnLabel="Offertedossier"
          showDossierLink={false}
        />
      ) : numbers.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nummer eerst de ramen en sla die nummering op.</p>
      ) : step === "Maten" ? (
        <section className="space-y-3" data-testid="renovation-maten">
          {numbers.map((item) => {
            const measure = measureFor(item.number);
            return (
              <article key={`${item.photoName}-${item.number}`} className="tilo-frame grid gap-3 p-3 lg:grid-cols-[minmax(18rem,1.2fr)_1fr]">
                <PhotoWithNumbers src={item.url} alt={item.photoName} marks={[item.mark]} maxHeightClass="max-h-[28rem]" zoomable />
                <div className="space-y-2 text-sm">
                  <h2 className="font-medium">Raam {item.number}</h2>
                  <div className="flex flex-wrap gap-1">
                    {RENOVATION_WINDOW_TYPES.map((type) => (
                      <button
                        key={type}
                        type="button"
                        className={`rounded-md border px-2 py-1 ${measure.windowType === type ? "border-[hsl(var(--tilo))] bg-[hsl(var(--tilo-wash))]" : ""}`}
                        onClick={() => updateMeasure(item.number, { windowType: type })}
                      >
                        {type}
                      </button>
                    ))}
                  </div>
                  <label className="block">Breedte (mm)
                    <input className="mt-1 w-full rounded-md border px-2 py-1" value={measure.widthMm} placeholder="leeg tot je ze invult" onChange={(event) => updateMeasure(item.number, { widthMm: event.target.value })} />
                  </label>
                  <label className="block">Hoogte (mm)
                    <input className="mt-1 w-full rounded-md border px-2 py-1" value={measure.heightMm} placeholder="leeg tot je ze invult" onChange={(event) => updateMeasure(item.number, { heightMm: event.target.value })} />
                  </label>
                  <label className="block">Opmerking
                    <input className="mt-1 w-full rounded-md border px-2 py-1" value={measure.note} onChange={(event) => updateMeasure(item.number, { note: event.target.value })} />
                  </label>
                </div>
              </article>
            );
          })}
          <SaveRow workspace={workspace} busy={busy} notice={notice} onSave={() => void save()} />
        </section>
      ) : (
        <section className="space-y-3" data-testid="renovation-raaminfo">
          <div className="flex flex-wrap gap-2 text-sm">
            <select className="rounded-md border px-2 py-1" value={category} onChange={(event) => { setCategory(event.target.value); setLabelText(""); }}>
              {Object.keys(RAAMINFO_OPTIONS).map((item) => <option key={item}>{item}</option>)}
            </select>
            <select className="rounded-md border px-2 py-1" value={labelText} onChange={(event) => setLabelText(event.target.value)}>
              <option value="">Kies een tekst</option>
              {(RAAMINFO_OPTIONS[category] ?? []).map((item) => <option key={item}>{item}</option>)}
            </select>
          </div>
          <p className="text-xs text-muted-foreground">Kies een tekst, zoom in, en klik op de foto. Het label blijft op die plek.</p>
          {infoPhotos.map((photo) => {
            const onPhoto: PhotoInfoLabel[] = labels.flatMap((label) => (
              label.photoName === photo.name ? [{ text: label.text, category: label.category, x: label.x, y: label.y }] : []
            ));
            return (
              <PhotoWithNumbers
                key={photo.name}
                src={photo.url}
                alt={photo.name}
                marks={photo.marks}
                labels={onPhoto}
                maxHeightClass="max-h-[70vh]"
                zoomable
                onPlace={(x, y) => {
                  if (!labelText.trim()) {
                    setNotice("Kies eerst een raaminfo-tekst.");
                    return;
                  }
                  setLabels((current) => [...current, { photoName: photo.name, text: labelText.trim(), category, x, y }]);
                  setNotice(null);
                }}
              />
            );
          })}
          <SaveRow workspace={workspace} busy={busy} notice={notice} onSave={() => void save()} />
        </section>
      )}
    </div>
  );
}

function SaveRow({
  workspace,
  busy,
  notice,
  onSave,
}: {
  workspace: WerffotoWorkspace;
  busy: boolean;
  notice: string | null;
  onSave: () => void;
}) {
  return (
    <OfferteNumberedPdf
      dossierId={workspace.id}
      projectName={workspace.name ?? workspace.dossierNumber ?? ""}
      photos={workspace.photos}
      savedPdf={workspace.numberedPdf}
    >
      <button
        type="button"
        disabled={busy}
        data-testid="renovation-save"
        className="inline-flex min-h-11 w-full items-center justify-center rounded-full bg-[hsl(var(--tilo-deep))] px-3 text-sm text-white disabled:opacity-60 md:h-8 md:min-h-8 md:w-auto"
        onClick={onSave}
      >
        Opslaan in het calculatieproject
      </button>
      {notice ? <p className="text-sm">{notice}</p> : null}
    </OfferteNumberedPdf>
  );
}
