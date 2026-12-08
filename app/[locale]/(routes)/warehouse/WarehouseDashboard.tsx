import type { WarehouseOrderCounts } from "@/lib/warehouse/orders";

const ROWS: { key: keyof WarehouseOrderCounts; label: string }[] = [
  { key: "bestellingen", label: "Bestellingen" },
  { key: "orderbevestigingen", label: "Orderbevestigingen" },
  { key: "leverbonnen", label: "Leverbonnen" },
  { key: "zonderOrderbevestiging", label: "Open zonder orderbevestiging" },
  { key: "zonderLeverbon", label: "Open zonder leverbon" },
];

/** Counts only. A missing file is a count, never a made-up price. */
export function WarehouseDashboard({ counts }: { counts: WarehouseOrderCounts }) {
  return (
    <dl data-testid="warehouse-dashboard" className="tilo-frame grid gap-4 p-4 sm:grid-cols-2">
      {ROWS.map((row) => (
        <div key={row.key}>
          <dt className="text-sm text-muted-foreground">{row.label}</dt>
          <dd className="text-2xl font-medium tabular-nums" data-count={row.key}>{counts[row.key]}</dd>
        </div>
      ))}
    </dl>
  );
}
