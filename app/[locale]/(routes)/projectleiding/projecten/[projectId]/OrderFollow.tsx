"use client";

import { useState, useTransition } from "react";
import { useRouter } from "@/i18n/navigation";
import { OpenStoredFile } from "@/components/files/OpenStoredFile";
import { setOrderFollowStatusAction } from "@/actions/crm/projectleiding/order-follow";
import {
  ORDER_FOLLOW_FLOW,
  orderFollowLabel,
  orderFollowRows,
  orderFollowStepState,
  type OrderFollowFile,
} from "@/lib/projectleiding/order-follow";

const STEP_CLASS: Record<string, string> = {
  current: "border-[hsl(var(--tilo))] bg-[hsl(var(--tilo))] text-white",
  done: "border-[hsl(var(--tilo-deep))] bg-[hsl(var(--tilo-wash))] text-[hsl(var(--tilo-ink))]",
  open: "border-[hsl(var(--tilo))] bg-white text-[hsl(var(--tilo-ink))]",
  closed: "border-[hsl(12_14%_82%)] bg-[hsl(12_20%_96%)] text-muted-foreground",
};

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
  const rows = orderFollowRows(documents);

  function choose(documentId: string, status: string) {
    setError(null);
    start(async () => {
      const result = await setOrderFollowStatusAction(projectId, documentId, status);
      if ("error" in result && result.error) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  if (rows.length === 0) {
    return (
      <p className="text-base text-muted-foreground md:text-[13px]" data-testid="project-order-follow" data-empty="true">
        Sleep een bestand in Bestanden, in de map Bestellingen of Orderbevestiging.
      </p>
    );
  }

  return (
    <div className="space-y-3" data-testid="project-order-follow" data-empty="false">
      {error ? <p className="text-base text-[hsl(var(--tilo-ink))] md:text-[13px]">{error}</p> : null}
      <ul className="space-y-3">
        {rows.map((row) => (
          <li
            key={row.id}
            className="rounded-lg border border-[hsl(12_14%_82%)] bg-white p-3 shadow-[inset_0_2px_0_hsl(var(--tilo))]"
            data-order-file={row.name}
            data-order-kind={row.kind}
            data-order-status={row.status ?? ""}
          >
            <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3">
              <OpenStoredFile kind="document" id={row.id} name={row.name} className="min-w-0 text-base font-medium underline break-all md:text-[13px]">
                {row.name}
              </OpenStoredFile>
              <span className="shrink-0 text-sm font-medium text-[hsl(var(--tilo-ink))] md:text-[11px]">{row.kind}</span>
            </div>
            <p className="mt-2 text-sm text-[hsl(var(--tilo-ink))] md:text-[11px]">
              {row.status ? orderFollowLabel(row.status) : "Kies de status"}
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3" role="group" aria-label={`Status ${row.name}`}>
              {ORDER_FOLLOW_FLOW.map((step) => {
                const state = orderFollowStepState(row.status, step);
                const enabled = !locked && !pending && state === "open";
                return (
                  <button
                    key={step}
                    type="button"
                    disabled={!enabled}
                    aria-pressed={state === "current"}
                    data-order-step={step}
                    data-step-state={state}
                    className={`min-h-11 rounded-md border px-2 text-base font-medium md:min-h-9 md:text-[13px] ${STEP_CLASS[state]} disabled:cursor-default`}
                    onClick={() => choose(row.id, step)}
                  >
                    {orderFollowLabel(step)}
                  </button>
                );
              })}
            </div>
            {row.canCancel && !locked ? (
              <button
                type="button"
                disabled={pending}
                className="mt-2 min-h-11 w-full rounded-md border border-[hsl(var(--tilo))] px-3 text-base font-medium text-[hsl(var(--tilo-ink))] md:min-h-9 md:w-auto md:text-[13px]"
                onClick={() => choose(row.id, "CANCELLED")}
              >
                {orderFollowLabel("CANCELLED")}
              </button>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
