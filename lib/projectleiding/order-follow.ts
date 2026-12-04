import { nextStatuses } from "@/lib/orders/transitions";
import { ORDER_FLOW, type OrderStatus } from "@/lib/orders/types";

/** Purchase documents already filed on a project. The file stays the record. */
export const ORDER_FOLLOW_CATEGORIES = ["BESTELLINGEN", "ORDERBEVESTIGING"] as const;

export type OrderFollowCategory = (typeof ORDER_FOLLOW_CATEGORIES)[number];

/** The forward path from the NextCRM order flow. Steps may be skipped. */
export const ORDER_FOLLOW_FLOW = ORDER_FLOW;

const FOLLOW_TARGETS = new Set<string>([...ORDER_FLOW, "CANCELLED"]);

const ORDER_FOLLOW_LABELS: Record<string, string> = {
  READY: "Gereed",
  SENT: "Verstuurd",
  CONFIRMED: "Bevestigd",
  DELIVERED: "Geleverd",
  INVOICED: "Gefactureerd",
  PAID: "Betaald",
  CANCELLED: "Geannuleerd",
};

export function orderFollowLabel(status: string): string {
  return ORDER_FOLLOW_LABELS[status] ?? status;
}

export function isOrderFollowCategory(category: string | null | undefined): category is OrderFollowCategory {
  return category === "BESTELLINGEN" || category === "ORDERBEVESTIGING";
}

export function orderFollowKind(category: OrderFollowCategory): string {
  return category === "BESTELLINGEN" ? "Bestelling" : "Orderbevestiging";
}

export type OrderFollowStatus = (typeof ORDER_FLOW)[number] | "CANCELLED";

/** A stored document status counts only when it is a step of this flow. */
export function orderFollowStatus(value: string | null | undefined): OrderFollowStatus | null {
  if (!value || !FOLLOW_TARGETS.has(value)) return null;
  return value as OrderFollowStatus;
}

export function orderFollowChoices(current: OrderFollowStatus | null): OrderStatus[] {
  if (current === "CANCELLED" || current === "PAID") return [];
  if (!current || !ORDER_FLOW.includes(current)) return [...ORDER_FLOW];
  return nextStatuses(current);
}

export function canSetOrderFollowStatus(current: OrderFollowStatus | null, next: string): next is OrderStatus {
  if (!FOLLOW_TARGETS.has(next)) return false;
  if (next === "CANCELLED") {
    return current !== null && ORDER_FLOW.includes(current) && current !== "PAID";
  }
  return orderFollowChoices(current).includes(next as OrderStatus);
}

export type OrderFollowStepState = "current" | "done" | "open" | "closed";

export function orderFollowStepState(current: OrderFollowStatus | null, step: OrderStatus): OrderFollowStepState {
  if (current === "CANCELLED") return "closed";
  if (current === step) return "current";
  if (!current || !ORDER_FLOW.includes(current)) return "open";
  const at = ORDER_FLOW.indexOf(current);
  const to = ORDER_FLOW.indexOf(step);
  if (to < at) return "done";
  return "open";
}

export type OrderFollowFile = {
  id: string;
  name: string;
  category: string | null;
  followStatus?: string | null;
};

export type OrderFollowRow = {
  id: string;
  name: string;
  category: OrderFollowCategory;
  kind: string;
  status: OrderFollowStatus | null;
  canCancel: boolean;
};

/** Bestellingen and orderbevestigingen already on the project. Other files stay out. */
export function orderFollowRows(documents: readonly OrderFollowFile[]): OrderFollowRow[] {
  return documents.flatMap((document) => {
    if (!isOrderFollowCategory(document.category)) return [];
    const status = orderFollowStatus(document.followStatus);
    return [{
      id: document.id,
      name: document.name,
      category: document.category,
      kind: orderFollowKind(document.category),
      status,
      canCancel: canSetOrderFollowStatus(status, "CANCELLED"),
    }];
  });
}
