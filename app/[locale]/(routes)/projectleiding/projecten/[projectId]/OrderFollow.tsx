"use client";

import { useState, useTransition } from "react";
import { useRouter } from "@/i18n/navigation";
import { OpenStoredFile } from "@/components/files/OpenStoredFile";
import {
  markOrderDeliveredAction,
  saveOrderDeliveryDateAction,
  unmarkOrderDeliveredAction,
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

/** One line, clipped. The title carries the full name for hover. */
const orderFileNameClass =
  "min-w-0 max-w-full overflow-hidden text-ellipsis whitespace-nowrap text-[13px] font-medium leading-4 underline";

const orderActionClass = "mt-1.5 inline-flex h-7 items-center rounded-md px-2 text-xs font-medium leading-none";

const orderDateClass =
  "h-7 w-[9.25rem] max-w-full rounded-md border border-[hsl(var(--tilo))] bg-white px-1.5 text-xs text-[hsl(var(--tilo-ink))]";

function OrderFileName({ id, name, layout }: { id: string; name: string; layout: "block" | "flex" }) {
  return (
    <OpenStoredFile
      kind="document"
      id={id}
      name={name}
      title={name}
      className={`${layout === "block" ? "block" : "flex-1"} ${orderFileNameClass}`}
    >
      {name}
    </OpenStoredFile>
  );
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
    <div className="space-y-2" data-testid="project-order-follow" data-empty="false">
      {error ? <p className="text-[13px] text-[hsl(var(--tilo-ink))]">{error}</p> : null}
      <ul className="space-y-2">
        {groups.map((group) => {
          const lines = group.confirmations.length > 0 ? group.confirmations : [{ row: null, notes: [] }];
          return (
            <li
              key={group.key}
              className="space-y-1.5 rounded-lg border border-[hsl(12_14%_82%)] bg-white p-2 shadow-[inset_0_2px_0_hsl(var(--tilo))]"
              data-order-group={group.loose ? LOS_BESTELD_LABEL : (group.supplier ?? group.order?.name ?? "")}
            >
              <div className="grid grid-cols-1 gap-1 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]">
                <p className="text-[11px] font-medium text-[hsl(var(--tilo-ink))]">Bestelling</p>
                <p className="text-[11px] font-medium text-[hsl(var(--tilo-ink))]">Orderbevestiging</p>
                <p className="text-[11px] font-medium text-[hsl(var(--tilo-ink))]">Leverbonnen</p>
              </div>
              {lines.map((line, index) => (
                <div key={line.row?.id ?? `empty-${index}`} className="grid grid-cols-1 gap-2 border-t border-[hsl(12_14%_90%)] pt-1.5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]">
                  <div data-order-column="bestelling" className="min-w-0">
                    {index === 0 ? (
                      <BestellingCell order={group.order} loose={group.loose} />
                    ) : null}
                  </div>
                  <div data-order-column="orderbevestiging" className="min-w-0">
                    {line.row ? (
                      <Confirmation
                        row={line.row}
                        linkedTo={group.loose ? "LOS" : (group.order?.id ?? "")}
                        pdfDate={line.row.pdfDate}
                        pdfPrice={line.row.pdfPrice}
                      />
                    ) : line.notes.length === 0 ? (
                      <p className="text-[13px] text-muted-foreground">Laad een orderbevestiging in Bestanden.</p>
                    ) : null}
                  </div>
                  <div data-order-column="leverbon" className="min-w-0 space-y-1.5">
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
                        onUndo={() => {
                          if (locked || note.status !== "DELIVERED") return;
                          run(() => unmarkOrderDeliveredAction(projectId, note.id));
                        }}
                      />
                    )) : line.row ? (
                      <p className="text-[13px] text-muted-foreground">Laad een leverbon in Bestanden.</p>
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
    return <p className="truncate text-[13px] font-medium text-[hsl(var(--tilo-ink))]" data-order-link="LOS">{LOS_BESTELD_LABEL}</p>;
  }
  if (!order) return null;
  return (
    <div className="min-w-0" data-order-file={order.name} data-order-kind="Bestelling" data-order-status={order.status ?? "SENT"}>
      <p className="flex min-w-0 items-baseline gap-1">
        {order.supplier ? (
          <span className="max-w-[45%] shrink-0 truncate text-[13px] font-medium" data-order-supplier={order.supplier} title={order.supplier}>
            {order.supplier}
          </span>
        ) : null}
        <OrderFileName id={order.id} name={order.name} layout="flex" />
      </p>
      <p className="mt-1 text-[13px] font-medium text-[hsl(var(--tilo-ink))]">Verstuurd</p>
      {order.sentDate ? (
        <p className="text-[13px]" data-order-sent={order.sentDate}>{shownDate(order.sentDate)}</p>
      ) : null}
    </div>
  );
}

function Confirmation({
  row,
  linkedTo,
  pdfDate,
  pdfPrice,
}: {
  row: OrderFollowRow;
  linkedTo: string;
  pdfDate: string | null;
  pdfPrice: string | null;
}) {
  const price = shownOrderPrice(pdfPrice);
  return (
    <div className="min-w-0" data-order-file={row.name} data-order-kind="Orderbevestiging" data-order-link={linkedTo}>
      <OrderFileName id={row.id} name={row.name} layout="block" />
      {pdfDate ? <p className="mt-1 text-[13px]" data-order-date={pdfDate}>Voorziene leverdatum {shownDate(pdfDate)}</p> : null}
      {price ? <p className="text-[13px]" data-order-price={pdfPrice ?? ""}>Totaal excl. btw {price}</p> : null}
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
  onUndo,
}: {
  row: OrderFollowRow;
  linkedTo: string;
  locked: boolean;
  pending: boolean;
  date: string;
  onDate: (value: string) => void;
  onSaveDate: () => void;
  onDeliver: () => void;
  onUndo: () => void;
}) {
  const delivered = row.status === "DELIVERED";
  return (
    <div className="min-w-0" data-order-file={row.name} data-order-kind="Leverbon" data-order-link={linkedTo} data-order-status={delivered ? "DELIVERED" : ""}>
      <OrderFileName id={row.id} name={row.name} layout="block" />
      <label className="mt-1 block space-y-0.5 text-xs">
        <span className="text-[hsl(var(--tilo-ink))]">Effectieve datum</span>
        {delivered ? (
          <span className="block text-[13px]" data-order-effective={date}>{date ? shownDate(date) : "—"}</span>
        ) : (
          <input
            type="date"
            value={date}
            disabled={locked || pending}
            className={orderDateClass}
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
        className={`${orderActionClass} ${delivered ? "bg-[hsl(var(--tilo))] text-white" : "border border-[hsl(var(--tilo))] bg-[hsl(var(--tilo))] text-white disabled:opacity-40"}`}
        onClick={onDeliver}
      >
        {delivered ? "Bevestigd" : "Levering bevestigen"}
      </button>
      {delivered ? (
        <button
          type="button"
          disabled={locked || pending}
          data-order-undo="true"
          className={`${orderActionClass} ml-1.5 border border-[hsl(var(--tilo))] bg-white text-[hsl(var(--tilo-ink))] disabled:opacity-40`}
          onClick={onUndo}
        >
          Bevestiging ongedaan maken
        </button>
      ) : null}
    </div>
  );
}
