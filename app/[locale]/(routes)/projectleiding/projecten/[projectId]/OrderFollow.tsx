"use client";

import { useState, useTransition } from "react";
import { useRouter } from "@/i18n/navigation";
import { OpenStoredFile } from "@/components/files/OpenStoredFile";
import {
  analyzeOrderConfirmationAction,
  markOrderDeliveredAction,
  saveOrderDeliveryDateAction,
} from "@/actions/crm/projectleiding/order-follow";
import {
  canMarkOrderDelivered,
  orderFollowGroups,
  shownOrderPrice,
  type OrderFollowFile,
  type OrderFollowRow,
} from "@/lib/projectleiding/order-follow";
import { LOS_BESTELD_LABEL } from "@/lib/projectleiding/order-suppliers";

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
  const [facts, setFacts] = useState<Record<string, { pdfDate: string | null; pdfPrice: string | null }>>({});
  const groups = orderFollowGroups(documents);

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

  if (groups.length === 0) {
    return (
      <p className="text-base text-muted-foreground md:text-[13px]" data-testid="project-order-follow" data-empty="true">
        Sleep een bestelling in Bestanden.
      </p>
    );
  }

  return (
    <div className="space-y-3" data-testid="project-order-follow" data-empty="false">
      {error ? <p className="text-base text-[hsl(var(--tilo-ink))] md:text-[13px]">{error}</p> : null}
      <ul className="space-y-3">
        {groups.map((group) => {
          const lines = group.confirmations.length > 0 ? group.confirmations : [{ row: null, notes: [] }];
          return (
            <li
              key={group.key}
              className="space-y-3 rounded-lg border border-[hsl(12_14%_82%)] bg-white p-3 shadow-[inset_0_2px_0_hsl(var(--tilo))]"
              data-order-group={group.loose ? LOS_BESTELD_LABEL : (group.supplier ?? group.order?.name ?? "")}
            >
              <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
                <p className="text-sm font-medium text-[hsl(var(--tilo-ink))] md:text-[11px]">Bestelling</p>
                <p className="text-sm font-medium text-[hsl(var(--tilo-ink))] md:text-[11px]">Orderbevestiging</p>
                <p className="text-sm font-medium text-[hsl(var(--tilo-ink))] md:text-[11px]">Leverbonnen</p>
              </div>
              {lines.map((line, index) => (
                <div key={line.row?.id ?? `empty-${index}`} className="grid grid-cols-1 gap-3 border-t border-[hsl(12_14%_90%)] pt-3 md:grid-cols-3">
                  <div data-order-column="bestelling">
                    {index === 0 ? (
                      <BestellingCell order={group.order} loose={group.loose} />
                    ) : null}
                  </div>
                  <div data-order-column="orderbevestiging">
                    {line.row ? (
                      <Confirmation
                        projectId={projectId}
                        row={line.row}
                        linkedTo={group.loose ? "LOS" : (group.order?.id ?? "")}
                        locked={locked}
                        pending={pending}
                        note={notes[line.row.id]}
                        pdfDate={facts[line.row.id] ? facts[line.row.id]?.pdfDate ?? null : line.row.pdfDate}
                        pdfPrice={facts[line.row.id] ? facts[line.row.id]?.pdfPrice ?? null : line.row.pdfPrice}
                        onAnalyze={() => {
                          const row = line.row;
                          if (!row) return;
                          setError(null);
                          start(async () => {
                            const result = await analyzeOrderConfirmationAction(projectId, row.id);
                            if ("error" in result) {
                              if (result.error) setError(result.error);
                              return;
                            }
                            setNotes((current) => ({ ...current, [row.id]: { date: result.date, lines: result.lines } }));
                            setFacts((current) => ({
                              ...current,
                              [row.id]: { pdfDate: result.pdfDate, pdfPrice: result.price },
                            }));
                            router.refresh();
                          });
                        }}
                      />
                    ) : line.notes.length === 0 ? (
                      <p className="text-base text-muted-foreground md:text-[13px]">Laad een orderbevestiging in Bestanden.</p>
                    ) : null}
                  </div>
                  <div data-order-column="leverbon" className="space-y-3">
                    {line.notes.length > 0 ? line.notes.map((note) => (
                      <DeliveryNote
                        key={note.id}
                        row={note}
                        linkedTo={line.row?.id ?? ""}
                        locked={locked}
                        pending={pending}
                        date={dateOf(note.id, note.deliveryDate)}
                        onDate={(value) => setDates((current) => ({ ...current, [note.id]: value }))}
                        onSaveDate={() => {
                          const date = dateOf(note.id, note.deliveryDate);
                          if (locked || !date || date === note.deliveryDate) return;
                          run(() => saveOrderDeliveryDateAction(projectId, note.id, date));
                        }}
                        onDeliver={() => {
                          const date = dateOf(note.id, note.deliveryDate);
                          if (!canMarkOrderDelivered(date, note.status === "DELIVERED")) return;
                          run(() => markOrderDeliveredAction(projectId, note.id, date));
                        }}
                      />
                    )) : line.row ? (
                      <p className="text-base text-muted-foreground md:text-[13px]">Laad een leverbon in Bestanden.</p>
                    ) : null}
                  </div>
                </div>
              ))}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function BestellingCell({ order, loose }: { order: OrderFollowRow | null; loose: boolean }) {
  if (loose && !order) {
    return <p className="text-base font-medium text-[hsl(var(--tilo-ink))] md:text-[13px]" data-order-link="LOS">{LOS_BESTELD_LABEL}</p>;
  }
  if (!order) return null;
  return (
    <div data-order-file={order.name} data-order-kind="Bestelling" data-order-status={order.status ?? "SENT"}>
      <p className="min-w-0 text-base font-medium break-all md:text-[13px]">
        {order.supplier ? <span data-order-supplier={order.supplier}>{order.supplier} </span> : null}
        <OpenStoredFile kind="document" id={order.id} name={order.name} className="underline">
          {order.name}
        </OpenStoredFile>
      </p>
      <p className="mt-2 text-base font-medium text-[hsl(var(--tilo-ink))] md:text-[13px]">Verstuurd</p>
      {order.sentDate ? (
        <p className="text-base md:text-[13px]" data-order-sent={order.sentDate}>{shownDate(order.sentDate)}</p>
      ) : null}
    </div>
  );
}

function Confirmation({
  row,
  linkedTo,
  locked,
  pending,
  note,
  pdfDate,
  pdfPrice,
  onAnalyze,
}: {
  row: OrderFollowRow;
  linkedTo: string;
  locked: boolean;
  pending: boolean;
  note: { date: string | null; lines: string[] } | undefined;
  pdfDate: string | null;
  pdfPrice: string | null;
  onAnalyze: () => void;
}) {
  const price = shownOrderPrice(pdfPrice);
  return (
    <div data-order-file={row.name} data-order-kind="Orderbevestiging" data-order-link={linkedTo}>
      <OpenStoredFile kind="document" id={row.id} name={row.name} className="min-w-0 text-base font-medium underline break-all md:text-[13px]">
        {row.name}
      </OpenStoredFile>
      {pdfDate ? <p className="mt-2 text-base md:text-[13px]" data-order-date={pdfDate}>Voorziene leverdatum {shownDate(pdfDate)}</p> : null}
      {price ? <p className="text-base md:text-[13px]" data-order-price={pdfPrice ?? ""}>Totaal excl. btw {price}</p> : null}
      {!locked ? (
        <button
          type="button"
          disabled={pending}
          className="mt-3 min-h-11 w-full rounded-md border border-[hsl(var(--tilo))] px-3 text-base font-medium text-[hsl(var(--tilo-ink))] md:min-h-9 md:w-auto md:text-[13px]"
          onClick={onAnalyze}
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
    </div>
  );
}

function DeliveryNote({
  row,
  linkedTo,
  locked,
  pending,
  date,
  onDate,
  onSaveDate,
  onDeliver,
}: {
  row: OrderFollowRow;
  linkedTo: string;
  locked: boolean;
  pending: boolean;
  date: string;
  onDate: (value: string) => void;
  onSaveDate: () => void;
  onDeliver: () => void;
}) {
  const delivered = row.status === "DELIVERED";
  return (
    <div data-order-file={row.name} data-order-kind="Leverbon" data-order-link={linkedTo} data-order-status={delivered ? "DELIVERED" : ""}>
      <OpenStoredFile kind="document" id={row.id} name={row.name} className="min-w-0 text-base font-medium underline break-all md:text-[13px]">
        {row.name}
      </OpenStoredFile>
      <label className="mt-2 block space-y-1 text-base md:text-[13px]">
        <span className="text-[hsl(var(--tilo-ink))]">Effectieve datum</span>
        {delivered ? (
          <span className="block min-h-11 py-2" data-order-effective={date}>{date ? shownDate(date) : "—"}</span>
        ) : (
          <input
            type="date"
            value={date}
            disabled={locked || pending}
            className="min-h-11 w-full rounded-md border border-[hsl(var(--tilo))] bg-white px-3 text-base text-[hsl(var(--tilo-ink))] md:min-h-9 md:text-[13px]"
            onChange={(event) => onDate(event.target.value)}
            onBlur={onSaveDate}
          />
        )}
      </label>
      <button
        type="button"
        disabled={locked || pending || !canMarkOrderDelivered(date, delivered)}
        aria-pressed={delivered}
        data-order-step="DELIVERED"
        className={`mt-3 min-h-11 w-full rounded-md px-3 text-base font-medium md:min-h-9 md:w-auto md:text-[13px] ${delivered ? "bg-[hsl(var(--tilo))] text-white" : "border border-[hsl(var(--tilo))] bg-[hsl(var(--tilo))] text-white disabled:opacity-40"}`}
        onClick={onDeliver}
      >
        {delivered ? "Bevestigd" : "Levering bevestigen"}
      </button>
    </div>
  );
}
