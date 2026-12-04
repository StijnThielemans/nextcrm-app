"use client";

import { useState, useTransition } from "react";
import { useRouter } from "@/i18n/navigation";
import { OpenStoredFile } from "@/components/files/OpenStoredFile";
import {
  analyzeOrderConfirmationAction,
  markOrderDeliveredAction,
  saveOrderDeliveryDateAction,
} from "@/actions/crm/projectleiding/order-follow";
import { orderFollowRows, type OrderFollowFile } from "@/lib/projectleiding/order-follow";

function shownDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : value;
}

export function OrderFollow({
  projectId,
  documents,
  locked,
}: {
  projectId: string;
  documents: OrderFollowFile[];
  locked: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [dates, setDates] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, { date: string | null; lines: string[] }>>({});
  const rows = orderFollowRows(documents);
  const orders = rows.filter((row) => row.kind === "Bestelling");
  const confirmations = rows.filter((row) => row.kind === "Orderbevestiging");

  function dateOf(id: string, stored: string | null) {
    return dates[id] ?? stored ?? "";
  }

  function run(work: () => Promise<{ error?: string; ok?: true }>) {
    setError(null);
    start(async () => {
      const result = await work();
      if (result.error) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  if (rows.length === 0) {
    return (
      <p className="text-base text-muted-foreground md:text-[13px]" data-testid="project-order-follow" data-empty="true">
        Sleep een bestelling in Bestanden.
      </p>
    );
  }

  return (
    <div className="space-y-3" data-testid="project-order-follow" data-empty="false">
      {error ? <p className="text-base text-[hsl(var(--tilo-ink))] md:text-[13px]">{error}</p> : null}
      {orders.length > 0 ? (
        <ul className="space-y-3">
          {orders.map((row) => (
            <li
              key={row.id}
              className="rounded-lg border border-[hsl(12_14%_82%)] bg-white p-3 shadow-[inset_0_2px_0_hsl(var(--tilo))]"
              data-order-file={row.name}
              data-order-kind="Bestelling"
              data-order-status={row.status ?? "SENT"}
            >
              <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3">
                <OpenStoredFile kind="document" id={row.id} name={row.name} className="min-w-0 text-base font-medium underline break-all md:text-[13px]">
                  {row.name}
                </OpenStoredFile>
                <span className="shrink-0 text-sm font-medium text-[hsl(var(--tilo-ink))] md:text-[11px]">Bestelling</span>
              </div>
              <p className="mt-2 text-base font-medium text-[hsl(var(--tilo-ink))] md:text-[13px]">{row.status === "DELIVERED" ? "Geleverd" : "Verstuurd"}</p>
            </li>
          ))}
        </ul>
      ) : null}
      {orders.length > 0 && confirmations.length === 0 ? (
        <p className="text-base text-muted-foreground md:text-[13px]">Laad een orderbevestiging in Bestanden.</p>
      ) : null}
      {confirmations.length > 0 ? (
        <ul className="space-y-3">
          {confirmations.map((row) => {
            const date = dateOf(row.id, row.deliveryDate);
            const note = notes[row.id];
            const delivered = row.status === "DELIVERED";
            return (
              <li
                key={row.id}
                className="rounded-lg border border-[hsl(12_14%_82%)] bg-white p-3 shadow-[inset_0_2px_0_hsl(var(--tilo))]"
                data-order-file={row.name}
                data-order-kind="Orderbevestiging"
                data-order-status={delivered ? "DELIVERED" : ""}
              >
                <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3">
                  <OpenStoredFile kind="document" id={row.id} name={row.name} className="min-w-0 text-base font-medium underline break-all md:text-[13px]">
                    {row.name}
                  </OpenStoredFile>
                  <span className="shrink-0 text-sm font-medium text-[hsl(var(--tilo-ink))] md:text-[11px]">Orderbevestiging</span>
                </div>
                {!locked && !delivered ? (
                  <button
                    type="button"
                    disabled={pending}
                    className="mt-3 min-h-11 w-full rounded-md border border-[hsl(var(--tilo))] px-3 text-base font-medium text-[hsl(var(--tilo-ink))] md:min-h-9 md:w-auto md:text-[13px]"
                    onClick={() => {
                      setError(null);
                      start(async () => {
                        const result = await analyzeOrderConfirmationAction(projectId, row.id);
                        if ("error" in result) {
                          if (result.error) setError(result.error);
                          return;
                        }
                        setNotes((current) => ({ ...current, [row.id]: { date: result.date, lines: result.lines } }));
                        if (result.date && !dateOf(row.id, row.deliveryDate)) {
                          setDates((current) => ({ ...current, [row.id]: result.date as string }));
                        }
                      });
                    }}
                  >
                    Analyseren
                  </button>
                ) : null}
                {note ? (
                  <div className="mt-3 space-y-1 text-base md:text-[13px]">
                    {note.lines.length > 0 ? (
                      <ul className="space-y-1">
                        {note.lines.map((line) => (
                          <li key={line} className="break-words">{line}</li>
                        ))}
                      </ul>
                    ) : null}
                    {note.date ? null : <p>Geen leveringsdatum in het bestand.</p>}
                  </div>
                ) : null}
                <label className="mt-3 block space-y-1 text-base md:text-[13px]">
                  <span className="text-[hsl(var(--tilo-ink))]">Leveringsdatum</span>
                  {delivered ? (
                    <span className="block min-h-11 py-2">{date ? shownDate(date) : "—"}</span>
                  ) : (
                    <input
                      type="date"
                      value={date}
                      disabled={locked || pending}
                      className="min-h-11 w-full rounded-md border border-[hsl(var(--tilo))] bg-white px-3 text-base text-[hsl(var(--tilo-ink))] md:min-h-9 md:text-[13px]"
                      onChange={(event) => setDates((current) => ({ ...current, [row.id]: event.target.value }))}
                      onBlur={() => {
                        if (locked || !date || date === row.deliveryDate) return;
                        run(() => saveOrderDeliveryDateAction(projectId, row.id, date));
                      }}
                    />
                  )}
                </label>
                <button
                  type="button"
                  disabled={locked || pending || delivered || !date}
                  aria-pressed={delivered}
                  data-order-step="DELIVERED"
                  className={`mt-3 min-h-11 w-full rounded-md px-3 text-base font-medium md:min-h-9 md:w-auto md:text-[13px] ${delivered ? "bg-[hsl(var(--tilo))] text-white" : "border border-[hsl(var(--tilo))] bg-[hsl(var(--tilo))] text-white disabled:opacity-40"}`}
                  onClick={() => run(() => markOrderDeliveredAction(projectId, row.id, date))}
                >
                  Geleverd
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
