import { SalesError } from "./errors";

/** Marker on crm_Accounts_Tasks.tags so a sales follow-up stays out of the old task lists. */
export const FOLLOW_UP_TASK_KIND = "sales-follow-up";

/** Existing taskStatus values. No new status is added. */
export const FOLLOW_UP_TASK_STATUSES = ["ACTIVE", "PENDING", "COMPLETE"] as const;

export type FollowUpTaskStatus = (typeof FOLLOW_UP_TASK_STATUSES)[number];

const QUOTE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseFollowUpTitle(value: string | null | undefined): string {
  const text = (value ?? "").trim();
  if (!text || text.length > 200) throw new SalesError("taskTitle");
  return text;
}

export function parseFollowUpStatus(value: string | null | undefined): FollowUpTaskStatus {
  if (value && (FOLLOW_UP_TASK_STATUSES as readonly string[]).includes(value)) {
    return value as FollowUpTaskStatus;
  }
  throw new SalesError("taskStatus");
}

export function parseFollowUpQuoteId(value: string | null | undefined): string | null {
  const text = (value ?? "").trim();
  if (!text) return null;
  if (!QUOTE_ID.test(text)) throw new SalesError("quoteRequired");
  return text;
}

export function followUpTags(quoteId: string | null): { kind: typeof FOLLOW_UP_TASK_KIND; quoteId: string | null } {
  return { kind: FOLLOW_UP_TASK_KIND, quoteId };
}

export function isFollowUpTask(tags: unknown): boolean {
  if (!tags || typeof tags !== "object" || Array.isArray(tags)) return false;
  return (tags as { kind?: unknown }).kind === FOLLOW_UP_TASK_KIND;
}

export function quoteIdFromTags(tags: unknown): string | null {
  if (!isFollowUpTask(tags)) return null;
  const quoteId = (tags as { quoteId?: unknown }).quoteId;
  return typeof quoteId === "string" && QUOTE_ID.test(quoteId) ? quoteId : null;
}
