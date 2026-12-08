/** @jest-environment node */

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DoelUrenBlok } from "@/components/uren/DoelUren";
import { applyBooking, type PunchStore } from "@/lib/uren/apply";
import { prestatiesOpDoel, targetForPunch, type DoelPunch } from "@/lib/uren/doel";
import { brusselsDayStart } from "@/lib/uren/protocol";
import type { PunchKind, PunchUser, StoredPunch } from "@/lib/uren/types";

const DAY = "2026-12-08";
const PROJECT = "22222222-2222-4222-8222-222222222222";
const OTHER = "44444444-4444-4444-8444-444444444444";
const DOSSIER = "33333333-3333-4333-8333-333333333333";

const yannick: PunchUser = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Ideler Yannick",
  email: "yannick.ideler@thielemans.be",
};

function at(clock: string, day = DAY): Date {
  const [hours, minutes] = clock.split(":").map(Number);
  return new Date(brusselsDayStart(day).getTime() + (hours * 60 + minutes) * 60_000);
}

function memory() {
  const punches: StoredPunch[] = [];
  const store: PunchStore = {
    async userById(id) {
      return id === yannick.id ? yannick : null;
    },
    async punchesAround(userId) {
      return punches
        .filter((row) => row.userId === userId)
        .sort((left, right) => left.serverTime.getTime() - right.serverTime.getTime())
        .map((row) => ({ kind: row.kind, serverTime: row.serverTime }));
    },
    async findEvent(userId, eventId) {
      const hit = punches.find((row) => row.userId === userId && row.clientEventId === eventId);
      return hit ? { id: hit.id, kind: hit.kind } : null;
    },
    async insert(row) {
      const stored: StoredPunch = { ...row, id: `p${punches.length + 1}` };
      punches.push(stored);
      return { id: stored.id };
    },
  };
  return { store, punches };
}

function asDoel(punch: StoredPunch): DoelPunch {
  return {
    userId: punch.userId,
    label: "Ideler Yannick",
    kind: punch.kind,
    at: punch.serverTime,
    projectId: punch.projectId,
    serviceDossierId: punch.serviceDossierId,
  };
}

async function stamp(
  store: PunchStore,
  punches: StoredPunch[],
  kind: PunchKind,
  clock: string,
  chosen: { projectId: string | null; serviceDossierId: string | null } | null = null,
) {
  const target = targetForPunch(kind, chosen, punches);
  const result = await applyBooking(store, {
    userId: yannick.id,
    kind,
    deviceTime: null,
    eventId: `web-${punches.length + 1}`,
    source: "phone",
    location: kind === "in" ? { latitude: 50.84673, longitude: 4.35247, address: "Werfstraat 1, 1000 Brussel" } : null,
    target,
    now: at(clock),
  });
  expect(result.outcome).toBe("stored");
  return target;
}

describe("uren op een project of dienstdossier", () => {
  it("zet de uren van inklok en uitklok op dat project", async () => {
    const { store, punches } = memory();
    await stamp(store, punches, "in", "08:00", { projectId: PROJECT, serviceDossierId: null });
    await stamp(store, punches, "out", "10:30");

    expect(punches[0].address).toBe("Werfstraat 1, 1000 Brussel");
    expect(punches[0].projectId).toBe(PROJECT);
    expect(punches[0].serviceDossierId).toBeNull();
    expect(punches[1].projectId).toBe(PROJECT);
    expect(punches[1].address).toBeNull();

    const uren = prestatiesOpDoel(punches.map(asDoel), { projectId: PROJECT });
    expect(uren.totalMinutes).toBe(150);
    expect(uren.totalLabel).toBe("2 u 30");
    expect(uren.open).toEqual([]);
    expect(uren.spans).toEqual([
      expect.objectContaining({
        label: "Ideler Yannick",
        from: "08:00",
        to: "10:30",
        minutes: 150,
        minutesLabel: "2 u 30",
      }),
    ]);
    expect(prestatiesOpDoel(punches.map(asDoel), { projectId: OTHER }).spans).toEqual([]);
    expect(prestatiesOpDoel(punches.map(asDoel), { serviceDossierId: DOSSIER }).spans).toEqual([]);

    const html = renderToStaticMarkup(createElement(DoelUrenBlok, { uren, testId: "project-uren" }));
    expect(html).toContain("data-testid=\"project-uren\"");
    expect(html).toContain("Ideler Yannick");
    expect(html).toContain("08:00–10:30");
    expect(html).toContain("2 u 30");
    expect(html).not.toContain("Nog geen uren.");
  });

  it("zet de uren van inklok en uitklok op dat dienstdossier", async () => {
    const { store, punches } = memory();
    await stamp(store, punches, "in", "13:00", { projectId: null, serviceDossierId: DOSSIER });
    await stamp(store, punches, "out", "14:15");

    const uren = prestatiesOpDoel(punches.map(asDoel), { serviceDossierId: DOSSIER });
    expect(uren.totalMinutes).toBe(75);
    expect(uren.totalLabel).toBe("1 u 15");
    expect(uren.spans[0]).toEqual(expect.objectContaining({ from: "13:00", to: "14:15", minutes: 75 }));
    expect(prestatiesOpDoel(punches.map(asDoel), { projectId: PROJECT }).spans).toEqual([]);

    const html = renderToStaticMarkup(createElement(DoelUrenBlok, { uren, testId: "service-uren" }));
    expect(html).toContain("data-testid=\"service-uren\"");
    expect(html).toContain("13:00–14:15");
    expect(html).toContain("1 u 15");
  });

  it("verzint geen einduur voor een open inklok", async () => {
    const { store, punches } = memory();
    await stamp(store, punches, "in", "08:00", { projectId: PROJECT, serviceDossierId: null });
    const uren = prestatiesOpDoel(punches.map(asDoel), { projectId: PROJECT });
    expect(uren.spans).toEqual([]);
    expect(uren.totalLabel).toBeNull();
    expect(uren.totalMinutes).toBeNull();
    expect(uren.open).toEqual([
      expect.objectContaining({ label: "Ideler Yannick", since: "08:00" }),
    ]);
    const html = renderToStaticMarkup(createElement(DoelUrenBlok, { uren, testId: "project-uren" }));
    expect(html).toContain("Bezig sinds");
    expect(html).toContain("08:00");
    expect(html).not.toContain("–");
    expect(html).not.toContain("Gewerkt");
  });

  it("houdt projecturen en dossieruren uit elkaar, en telt een pauze niet mee", async () => {
    const { store, punches } = memory();
    await stamp(store, punches, "in", "08:00", { projectId: PROJECT, serviceDossierId: null });
    await stamp(store, punches, "break_start", "09:00");
    await stamp(store, punches, "break_end", "09:30");
    await stamp(store, punches, "out", "10:00");
    await stamp(store, punches, "in", "10:00", { projectId: null, serviceDossierId: DOSSIER });
    await stamp(store, punches, "out", "11:00");

    expect(punches.map((row) => row.projectId)).toEqual([PROJECT, PROJECT, PROJECT, PROJECT, null, null]);
    expect(punches.map((row) => row.serviceDossierId)).toEqual([null, null, null, null, DOSSIER, DOSSIER]);

    const project = prestatiesOpDoel(punches.map(asDoel), { projectId: PROJECT });
    const dossier = prestatiesOpDoel(punches.map(asDoel), { serviceDossierId: DOSSIER });
    expect(project.totalMinutes).toBe(90);
    expect(project.spans).toHaveLength(1);
    expect(project.spans[0]).toEqual(expect.objectContaining({ from: "08:00", to: "10:00", minutes: 90 }));
    expect(dossier.totalMinutes).toBe(60);
    expect(dossier.spans[0]).toEqual(expect.objectContaining({ from: "10:00", to: "11:00", minutes: 60 }));
  });
});
