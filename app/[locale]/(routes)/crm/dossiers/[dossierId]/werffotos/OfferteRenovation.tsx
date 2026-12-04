"use client";

import { useState } from "react";
import { useRouter } from "@/i18n/navigation";
import { WerffotoNumbering } from "@/app/[locale]/(routes)/projectleiding/werffotos/[projectId]/WerffotoNumbering";
import { saveRenovationCalculatieAction } from "@/actions/crm/projectleiding/werffotos";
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
  const numbers = workspace.photos.flatMap((photo) => photo.annotations.map((annotation) => ({
    number: annotation.number,
    photoName: photo.name,
    url: photo.url,
  })));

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
      <div className="flex flex-wrap gap-2">
        {steps.map((item, index) => (
          <button
            key={item}
            type="button"
            data-testid={`renovation-step-${item}`}
            className={`inline-flex h-8 items-center rounded-full px-3 text-sm ${step === item ? "bg-[hsl(var(--tilo))]" : "border border-border"}`}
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
        />
      ) : numbers.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nummer eerst de ramen en sla die nummering op.</p>
      ) : step === "Maten" ? (
        <section className="space-y-3" data-testid="renovation-maten">
          {numbers.map((item) => {
            const measure = measureFor(item.number);
            return (
              <article key={`${item.photoName}-${item.number}`} className="tilo-frame grid gap-3 p-3 md:grid-cols-[16rem_1fr]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={item.url} alt={item.photoName} className="max-h-48 w-full rounded border object-contain" />
                <div className="space-y-2 text-sm">
                  <h2 className="font-medium">Raam {item.number}</h2>
                  <div className="flex flex-wrap gap-1">
                    {RENOVATION_WINDOW_TYPES.map((type) => (
                      <button
                        key={type}
                        type="button"
                        className={`rounded-md border px-2 py-1 ${measure.windowType === type ? "border-[hsl(var(--tilo))] bg-[hsl(183_40%_94%)]" : ""}`}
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
          <SaveRow busy={busy} notice={notice} onSave={() => void save()} />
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
          <p className="text-xs text-muted-foreground">Klik op de foto waar het label moet staan. Er wordt geen tekst verzonnen.</p>
          {numbers.map((item) => (
            <button
              key={`${item.photoName}-${item.number}-info`}
              type="button"
              className="block"
              onClick={(event) => {
                if (!labelText.trim()) {
                  setNotice("Kies eerst een raaminfo-tekst.");
                  return;
                }
                const bounds = event.currentTarget.getBoundingClientRect();
                const image = event.currentTarget.querySelector("img");
                if (!image || !image.naturalWidth) return;
                const x = ((event.clientX - bounds.left) / bounds.width) * image.naturalWidth;
                const y = ((event.clientY - bounds.top) / bounds.height) * image.naturalHeight;
                setLabels((current) => [...current, { photoName: item.photoName, text: labelText.trim(), category, x, y }]);
                setNotice(null);
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={item.url} alt={item.photoName} className="max-h-64 rounded border" />
              <span className="mt-1 block text-left text-xs">{item.number} · {labels.filter((label) => label.photoName === item.photoName).map((label) => label.text).join(", ") || "nog geen raaminfo"}</span>
            </button>
          ))}
          <SaveRow busy={busy} notice={notice} onSave={() => void save()} />
        </section>
      )}
    </div>
  );
}

function SaveRow({ busy, notice, onSave }: { busy: boolean; notice: string | null; onSave: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" disabled={busy} data-testid="renovation-save" className="inline-flex h-8 items-center rounded-full bg-[hsl(var(--tilo))] px-3 text-sm disabled:opacity-60" onClick={onSave}>
        Opslaan in het calculatieproject
      </button>
      {notice ? <p className="text-sm">{notice}</p> : null}
    </div>
  );
}
