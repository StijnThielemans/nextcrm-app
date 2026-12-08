import { applyBooking, DuplicateEventError, type PunchStore } from "@/lib/uren/apply";
import { bookingTime, brusselsDayKey, sourceFromUserAgent } from "@/lib/uren/protocol";
import { allowedKinds, statusFromPunches } from "@/lib/uren/state";
import type { PunchKind, PunchUser, StoredPunch } from "@/lib/uren/types";

const NOW = new Date("2026-07-01T06:00:00.000Z");

function memory(users: PunchUser[]) {
  const punches: StoredPunch[] = [];
  const store: PunchStore = {
    async userById(id) {
      const hit = users.find((user) => user.id === id);
      return hit ?? null;
    },
    async punchesAround(userId) {
      return punches
        .filter((row) => row.userId === userId)
        .sort((a, b) => a.serverTime.getTime() - b.serverTime.getTime())
        .map((row) => ({ kind: row.kind, serverTime: row.serverTime }));
    },
    async findEvent(userId, eventId) {
      const hit = punches.find((row) => row.userId === userId && row.clientEventId === eventId);
      return hit ? { id: hit.id, kind: hit.kind } : null;
    },
    async insert(row) {
      if (punches.some((item) => item.userId === row.userId && item.clientEventId === row.clientEventId)) {
        throw new DuplicateEventError();
      }
      const stored: StoredPunch = { ...row, id: `p${punches.length + 1}` };
      punches.push(stored);
      return { id: stored.id };
    },
  };
  return { store, punches };
}

const yannick: PunchUser = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Ideler Yannick",
  email: "yannick.ideler@thielemans.be",
};

describe("tijd", () => {
  it("neemt de servertijd als er geen toesteltijd is", () => {
    expect(bookingTime(null, NOW)).toBe(NOW);
    expect(bookingTime(new Date("2026-07-01T06:10:00.000Z"), NOW).toISOString()).toBe(NOW.toISOString());
  });

  it("telt de dag in Brussel", () => {
    expect(brusselsDayKey(new Date("2026-12-04T22:30:00.000Z"))).toBe("2026-12-04");
    expect(brusselsDayKey(new Date("2026-12-04T23:30:00.000Z"))).toBe("2026-12-05");
  });

  it("herkent een gsm", () => {
    expect(sourceFromUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)")).toBe("phone");
    expect(sourceFromUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64)")).toBe("desktop");
  });
});

describe("aanwezigheid", () => {
  it("volgt komen, pauze en gaan", () => {
    expect(statusFromPunches([])).toBe("away");
    expect(allowedKinds("away")).toEqual(["in"]);
    expect(statusFromPunches(["in"])).toBe("in");
    expect(allowedKinds("in")).toEqual(["out", "break_start"]);
    expect(statusFromPunches(["in", "break_start"])).toBe("break");
    expect(allowedKinds("break")).toEqual(["break_end"]);
    expect(statusFromPunches(["in", "break_start", "break_end", "out"])).toBe("away");
  });

  it("negeert een stap die nu niet mag", () => {
    expect(statusFromPunches(["out", "break_end"])).toBe("away");
  });
});

describe("boeking", () => {
  it("weigert een tweede keer inklokken", async () => {
    const { store, punches } = memory([yannick]);
    const first = await applyBooking(store, {
      userId: yannick.id,
      kind: "in",
      deviceTime: null,
      eventId: "web-1",
      source: "phone",
      now: NOW,
    });
    expect(first.outcome).toBe("stored");
    const again = await applyBooking(store, {
      userId: yannick.id,
      kind: "in" as PunchKind,
      deviceTime: null,
      eventId: "web-2",
      source: "desktop",
      now: NOW,
    });
    expect(again.outcome).toBe("conflict");
    expect(punches).toHaveLength(1);
    expect(punches[0].serverTime.toISOString()).toBe(NOW.toISOString());
  });

  it("bewaart dezelfde boeking niet twee keer", async () => {
    const { store, punches } = memory([yannick]);
    const input = {
      userId: yannick.id,
      kind: "in" as const,
      deviceTime: null,
      eventId: "web-1",
      source: "phone" as const,
      now: NOW,
    };
    expect((await applyBooking(store, input)).outcome).toBe("stored");
    expect((await applyBooking(store, input)).outcome).toBe("duplicate");
    expect(punches).toHaveLength(1);
    expect(punches[0].source).toBe("phone");
  });

  it("bewaart het adres van een inklok met coördinaten", async () => {
    const { store, punches } = memory([yannick]);
    const result = await applyBooking(store, {
      userId: yannick.id,
      kind: "in",
      deviceTime: null,
      eventId: "web-loc",
      source: "phone",
      location: { latitude: 50.84673, longitude: 4.35247, address: "Grote Markt 29, 1000 Brussel" },
      now: NOW,
    });
    expect(result.outcome).toBe("stored");
    expect(punches[0].latitude).toBe(50.84673);
    expect(punches[0].longitude).toBe(4.35247);
    expect(punches[0].address).toBe("Grote Markt 29, 1000 Brussel");
  });

  it("bewaart geen adres zonder locatie", async () => {
    const { store, punches } = memory([yannick]);
    await applyBooking(store, {
      userId: yannick.id,
      kind: "in",
      deviceTime: null,
      eventId: "web-noloc",
      source: "desktop",
      now: NOW,
    });
    expect(punches[0].latitude).toBeNull();
    expect(punches[0].longitude).toBeNull();
    expect(punches[0].address).toBeNull();
  });
});
