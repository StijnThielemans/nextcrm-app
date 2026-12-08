import type { ClockPlace } from "@/lib/uren/address";
import { bookingTime } from "@/lib/uren/protocol";
import { allowedKinds, KIND_LABELS, PRESENCE_LABELS, statusFromPunches } from "@/lib/uren/state";
import type { ClockTarget } from "@/lib/uren/doel";
import type { PunchKind, PunchSource, PunchUser, StoredPunch } from "@/lib/uren/types";

export type BookingOutcome = "unknown" | "invalid" | "conflict" | "stored" | "duplicate";

export type BookingResult = {
  outcome: BookingOutcome;
  detail: string;
  user: PunchUser | null;
  punchId: string | null;
  kind: PunchKind | null;
};

export class DuplicateEventError extends Error {
  constructor() {
    super("duplicate");
    this.name = "DuplicateEventError";
  }
}

export interface PunchStore {
  userById(id: string): Promise<PunchUser | null>;
  punchesAround(userId: string, at: Date): Promise<{ kind: PunchKind; serverTime: Date }[]>;
  findEvent(userId: string, eventId: string): Promise<{ id: string; kind: PunchKind } | null>;
  insert(row: Omit<StoredPunch, "id">): Promise<{ id: string }>;
}

export async function applyBooking(
  store: PunchStore,
  input: {
    userId: string;
    kind: PunchKind | null;
    deviceTime: Date | null;
    eventId: string;
    source: PunchSource;
    note?: string | null;
    location?: ClockPlace | null;
    target?: ClockTarget | null;
    now: Date;
  },
): Promise<BookingResult> {
  const projectId = input.target?.projectId ?? null;
  const serviceDossierId = input.target?.serviceDossierId ?? null;
  if (projectId && serviceDossierId) {
    return {
      outcome: "invalid",
      detail: "Kies een project of een dienstdossier.",
      user: null,
      punchId: null,
      kind: input.kind,
    };
  }
  if (!input.kind || !input.userId) {
    return { outcome: "invalid", detail: "Ongeldige boeking", user: null, punchId: null, kind: input.kind };
  }

  const user = await store.userById(input.userId);
  if (!user) {
    return { outcome: "invalid", detail: "Ongeldige boeking", user: null, punchId: null, kind: input.kind };
  }

  const label = KIND_LABELS[input.kind];
  const eventId = input.eventId.slice(0, 64);
  const existing = await store.findEvent(user.id, eventId);
  if (existing) {
    return {
      outcome: "duplicate",
      detail: `${label} stond er al`,
      user,
      punchId: existing.id,
      kind: input.kind,
    };
  }

  const booked = bookingTime(input.deviceTime, input.now);
  const around = await store.punchesAround(user.id, booked);
  const state = statusFromPunches(around.map((row) => row.kind));
  if (!allowedKinds(state).includes(input.kind)) {
    return {
      outcome: "conflict",
      detail: `${label} kan niet: je bent ${PRESENCE_LABELS[state].toLowerCase()}`,
      user,
      punchId: null,
      kind: input.kind,
    };
  }

  const located = input.kind === "in" ? input.location ?? null : null;
  try {
    const punch = await store.insert({
      userId: user.id,
      kind: input.kind,
      serverTime: booked,
      deviceTime: input.deviceTime,
      source: input.source,
      clientEventId: eventId,
      note: input.note ?? null,
      latitude: located?.latitude ?? null,
      longitude: located?.longitude ?? null,
      address: located?.address?.trim() ? located.address.trim() : null,
      projectId,
      serviceDossierId,
    });
    return { outcome: "stored", detail: label, user, punchId: punch.id, kind: input.kind };
  } catch (error) {
    if (!(error instanceof DuplicateEventError)) throw error;
    const winner = await store.findEvent(user.id, eventId);
    return {
      outcome: "duplicate",
      detail: `${label} stond er al`,
      user,
      punchId: winner?.id ?? null,
      kind: input.kind,
    };
  }
}
