import { applyBooking, DuplicateEventError, type PunchStore } from "@/lib/uren/apply";
import {
  badgesMatch,
  bookingTime,
  brusselsDayKey,
  parseBadge,
  parseKind,
  parseTimestamp,
  quoteDatafox,
  sourceFromUserAgent,
} from "@/lib/uren/protocol";
import { allowedKinds, statusFromPunches } from "@/lib/uren/state";
import { decideTerminal } from "@/lib/uren/terminal";
import type { PunchKind, PunchUser, StoredPunch } from "@/lib/uren/types";

const NOW = new Date("2026-07-01T06:00:00.000Z");

function memory(users: Array<PunchUser & { badge: string }>) {
  const punches: StoredPunch[] = [];
  const store: PunchStore = {
    async userByBadge(badge) {
      const hit = users.find((user) => badgesMatch(user.badge, badge));
      return hit ? { id: hit.id, name: hit.name, email: hit.email } : null;
    },
    async userById(id) {
      const hit = users.find((user) => user.id === id);
      return hit ? { id: hit.id, name: hit.name, email: hit.email } : null;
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

const yannick: PunchUser & { badge: string } = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Ideler Yannick",
  email: "yannick.ideler@thielemans.be",
  badge: "000123",
};

describe("Datafox-protocol", () => {
  it("leest Booking zoals Opentakt: fn 1 is inklokken", () => {
    const params = { df_table: "Booking", df_col_badge: "000123", df_col_fn: "1", df_col_timestamp: "2026-07-01T08:00:00" };
    expect(parseBadge(params)).toBe("000123");
    expect(parseKind(params)).toBe("in");
    expect(parseTimestamp(params)?.toISOString()).toBe("2026-07-01T06:00:00.000Z");
  });

  it("leest een bestaande klok met Ausweis en Kennung", () => {
    const params = { df_table: "Clocking", df_col_Ausweis_NR: "AB-12", df_col_Kennung: "G", df_col_Datum: "2026-01-15T08:00:00" };
    expect(parseBadge(params)).toBe("AB-12");
    expect(parseKind(params)).toBe("out");
    expect(parseTimestamp(params)?.toISOString()).toBe("2026-01-15T07:00:00.000Z");
  });

  it("leest Stempelung anders dan HTTP-fn: 0 is komen", () => {
    expect(parseKind({ df_table: "Stempelung", df_col_Kennzeichen: "0", df_col_fn: "2" })).toBe("in");
  });

  it("zet een decimale en een hex badge gelijk", () => {
    expect(badgesMatch("000123", "7B")).toBe(true);
    expect(badgesMatch("123", "0123")).toBe(true);
    expect(badgesMatch("", "1")).toBe(false);
  });

  it("houdt de toesteltijd binnen het venster van Opentakt", () => {
    expect(bookingTime(new Date("2026-07-01T05:00:00.000Z"), NOW).toISOString()).toBe("2026-07-01T05:00:00.000Z");
    expect(bookingTime(new Date("2026-07-01T06:10:00.000Z"), NOW).toISOString()).toBe(NOW.toISOString());
    expect(bookingTime(new Date("2026-06-27T05:00:00.000Z"), NOW).toISOString()).toBe(NOW.toISOString());
    expect(bookingTime(null, NOW)).toBe(NOW);
  });

  it("telt de dag in Brussel", () => {
    expect(brusselsDayKey(new Date("2026-12-04T22:30:00.000Z"))).toBe("2026-12-04");
    expect(brusselsDayKey(new Date("2026-12-04T23:30:00.000Z"))).toBe("2026-12-05");
  });

  it("laat een komma in df_msg staan en codeert de tijd", () => {
    expect(quoteDatafox("08:00")).toBe("08%3A00");
    expect(quoteDatafox("A,4")).toBe("A,4");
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
  it("bewaart een stempel van een bekende badge en weigert een tweede keer inklokken", async () => {
    const { store, punches } = memory([yannick]);
    const first = await applyBooking(store, {
      badge: "7B",
      kind: "in",
      deviceTime: new Date("2026-07-01T06:00:00.000Z"),
      eventId: "df-1",
      source: "terminal",
      now: NOW,
    });
    expect(first.outcome).toBe("stored");
    expect(punches).toHaveLength(1);
    expect(punches[0].serverTime.toISOString()).toBe("2026-07-01T06:00:00.000Z");

    const again = await applyBooking(store, {
      badge: "123",
      kind: "in" as PunchKind,
      deviceTime: NOW,
      eventId: "df-2",
      source: "terminal",
      now: NOW,
    });
    expect(again.outcome).toBe("conflict");
    expect(punches).toHaveLength(1);
  });

  it("schrijft geen stempel voor een onbekende badge", async () => {
    const { store, punches } = memory([yannick]);
    const result = await applyBooking(store, {
      badge: "999",
      kind: "in",
      deviceTime: NOW,
      eventId: "df-x",
      source: "terminal",
      now: NOW,
    });
    expect(result.outcome).toBe("unknown");
    expect(punches).toHaveLength(0);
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
    expect(punches[0].serverTime.toISOString()).toBe(NOW.toISOString());
  });
});

describe("klok", () => {
  it("weigert de klok zolang er geen geheim is", async () => {
    const { store, punches } = memory([yannick]);
    const result = await decideTerminal({
      params: { k: "x", df_table: "Booking", df_col_badge: "123", df_col_fn: "1" },
      store,
      secret: "",
      providedKey: "x",
      now: NOW,
    });
    expect(result.status).toBe(503);
    expect(result.body.startsWith("df_api=1")).toBe(true);
    expect(punches).toHaveLength(0);
  });

  it("beantwoordt een alive en een onbekende badge zonder stempel", async () => {
    const { store, punches } = memory([yannick]);
    const alive = await decideTerminal({
      params: { k: "geheim", df_table: "Alive" },
      store,
      secret: "geheim",
      providedKey: "geheim",
      now: NOW,
    });
    expect(alive.status).toBe(200);
    expect(alive.body.startsWith("df_api=1")).toBe(true);
    const unknown = await decideTerminal({
      params: { df_table: "Booking", df_col_badge: "999", df_col_fn: "1", df_col_timestamp: "2026-07-01T08:00:00" },
      store,
      secret: "geheim",
      providedKey: "geheim",
      now: NOW,
    });
    expect(unknown.body).toContain("Onbekende%20badge");
    expect(punches).toHaveLength(0);
  });

  it("bewaart een Booking en toont de naam", async () => {
    const { store, punches } = memory([yannick]);
    const result = await decideTerminal({
      params: {
        df_table: "Booking",
        df_col_badge: "123",
        df_col_fn: "1",
        df_col_timestamp: "2026-07-01T08:00:00",
        df_id: "42",
      },
      store,
      secret: "geheim",
      providedKey: "geheim",
      now: NOW,
    });
    expect(result.status).toBe(200);
    expect(result.body).toContain("df_beep=1");
    expect(result.body).toContain("Ideler");
    expect(punches).toHaveLength(1);
    expect(punches[0].clientEventId).toBe("df-42");
    expect(punches[0].source).toBe("terminal");
  });

  it("weigert een fout geheim en schrijft niets", async () => {
    const { store, punches } = memory([yannick]);
    const result = await decideTerminal({
      params: { df_table: "Booking", df_col_badge: "123", df_col_fn: "1" },
      store,
      secret: "geheim",
      providedKey: "fout",
      now: NOW,
    });
    expect(result.body).toContain("Toegang%20geweigerd");
    expect(punches).toHaveLength(0);
  });
});
