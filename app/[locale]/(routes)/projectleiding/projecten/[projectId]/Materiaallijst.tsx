"use client";

import { useEffect, useState } from "react";
import { useRouter } from "@/i18n/navigation";

import { saveMaterialListAction } from "@/actions/crm/projectleiding/raamfiches";
import { emptyMaterialList, type MaterialRow } from "@/lib/projectleiding/material-list";
import type { RaamficheBoard } from "@/lib/projectleiding/raamfiches";

const field = "h-8 w-full rounded-md border border-[hsl(215_16%_76%)] bg-transparent px-2 text-sm outline-none focus:border-[hsl(var(--tilo))] disabled:opacity-60";

function same(left: MaterialRow, right: MaterialRow | undefined): boolean {
  if (!right) return false;
  return left.label === right.label
    && left.bring === right.bring
    && left.quantity === right.quantity
    && left.loose === right.loose
    && left.stock === right.stock
    && left.ready === right.ready
    && left.place === right.place;
}

export function Materiaallijst({
  projectId,
  rows,
  locked,
  status,
}: {
  projectId: string;
  rows: MaterialRow[];
  locked: boolean;
  status: RaamficheBoard["status"];
}) {
  const router = useRouter();
  const saved = rows.length ? rows : emptyMaterialList();
  const [draft, setDraft] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const savedKey = saved.map((row) => [row.label, row.bring, row.quantity, row.loose ? "1" : "0", row.stock, row.ready ? "1" : "0", row.place].join("\u0000")).join("\n");
  useEffect(() => {
    setDraft(saved);
    setError(null);
    // savedKey is the stored list. The rows array is rebuilt on each server render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedKey]);

  const editable = !locked && (status === "ready" || status === "empty");
  const dirty = draft.length !== saved.length || draft.some((row, index) => !same(row, saved[index]));

  function update(index: number, patch: Partial<MaterialRow>) {
    setDraft((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, ...patch } : row));
  }

  async function save() {
    setBusy(true);
    setError(null);
    const result = await saveMaterialListAction(projectId, draft);
    setBusy(false);
    if ("error" in result && result.error) {
      setError(result.error);
      return;
    }
    router.refresh();
  }

  return (
    <section className="tilo-frame p-3" data-testid="materiaallijst">
      <p className="text-[13px] text-muted-foreground">Vul per materiaal in wat de plaatsers moeten meenemen.</p>
      {!editable ? (
        <p className="mt-2 text-[13px] text-muted-foreground">
          {status === "missing-file"
            ? "Geen .tc-raam op het offertedossier."
            : status === "unreadable"
              ? "Het .tc-raam-bestand kon niet worden gelezen."
              : "De materiaallijst is vergrendeld."}
        </p>
      ) : (
        <div className="mt-2 overflow-x-auto">
          <table className="tilo-stack w-full text-left text-base md:text-sm">
            <thead>
              <tr className="text-[12px] text-muted-foreground">
                <th className="px-1 py-1 font-medium">Rij</th>
                <th className="px-1 py-1 font-medium">Wat mee te nemen</th>
                <th className="px-1 py-1 font-medium">Hoeveel</th>
                <th className="px-1 py-1 font-medium">Los meenemen</th>
                <th className="px-1 py-1 font-medium">Waar gestockeerd</th>
                <th className="px-1 py-1 font-medium">Klaargezet</th>
                <th className="px-1 py-1 font-medium">Waar staan ze klaar</th>
              </tr>
            </thead>
            <tbody>
              {draft.map((row, index) => (
                <tr key={row.label} data-testid="material-row" data-label={row.label}>
                  <td className="px-1 py-1 font-medium" data-label="Rij">{row.label}</td>
                  <td className="px-1 py-1" data-label="Wat mee te nemen">
                    <input value={row.bring} maxLength={500} disabled={busy} data-testid="material-bring" className={field} onChange={(event) => update(index, { bring: event.target.value })} />
                  </td>
                  <td className="px-1 py-1" data-label="Hoeveel">
                    <input value={row.quantity} maxLength={40} disabled={busy} data-testid="material-quantity" className={field} onChange={(event) => update(index, { quantity: event.target.value })} />
                  </td>
                  <td className="px-1 py-1" data-label="Los meenemen">
                    <input type="checkbox" checked={row.loose} disabled={busy} data-testid="material-loose" onChange={(event) => update(index, { loose: event.target.checked })} />
                  </td>
                  <td className="px-1 py-1" data-label="Waar gestockeerd">
                    <input value={row.stock} maxLength={200} disabled={busy} data-testid="material-stock" className={field} onChange={(event) => update(index, { stock: event.target.value })} />
                  </td>
                  <td className="px-1 py-1" data-label="Klaargezet">
                    <input type="checkbox" checked={row.ready} disabled={busy} data-testid="material-ready" onChange={(event) => update(index, { ready: event.target.checked })} />
                  </td>
                  <td className="px-1 py-1" data-label="Waar staan ze klaar">
                    <input value={row.place} maxLength={200} disabled={busy} data-testid="material-place" className={field} onChange={(event) => update(index, { place: event.target.value })} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editable && (
        <button
          type="button"
          disabled={busy || !dirty}
          data-testid="material-save"
          className="mt-2 h-8 rounded-full bg-[hsl(var(--tilo-deep))] px-3 text-sm text-white disabled:opacity-50"
          onClick={() => void save()}
        >
          Bewaren
        </button>
      )}
      {error && <p className="mt-1 text-[12px] text-destructive" role="alert">{error}</p>}
    </section>
  );
}
