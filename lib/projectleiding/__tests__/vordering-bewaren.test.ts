import type { AuthzUser } from "@/lib/authz";
import { SalesError } from "@/lib/sales/errors";

jest.mock("@prisma/client", () => ({
  Prisma: {
    Decimal: class Decimal {
      n: number;
      constructor(value: unknown) {
        this.n = Number(value);
      }
      gt(other: { n?: number }) {
        return this.n > Number(other?.n ?? other);
      }
      toFixed(digits: number) {
        return this.n.toFixed(digits);
      }
    },
  },
}));

import { staatBouwen } from "../vordering";

type PercentRow = { line_key: string; percent: number };
type MeerwerkRow = {
  id: string;
  sort: number;
  omschrijving: string;
  bedrag_cent: number | null;
  percent: number | null;
};
type Mem = {
  vorderingId: string | null;
  percents: PercentRow[];
  meerwerk: MeerwerkRow[];
  upserts: { keys: string[] }[];
  status: string;
  won: boolean;
};

function mem(): Mem {
  return (globalThis as { __vorderingMem?: Mem }).__vorderingMem!;
}

jest.mock("@/lib/prisma", () => {
  const state: Mem = {
    vorderingId: null,
    percents: [],
    meerwerk: [{ id: "mw-1", sort: 0, omschrijving: "Dorpel", bedrag_cent: 15000, percent: null }],
    upserts: [],
    status: "GEWONNEN",
    won: true,
  };
  (globalThis as { __vorderingMem?: Mem }).__vorderingMem = state;
  const opportunity = () => ({
    id: "p1",
    execution_project_number: "1000000126",
    dossier_status: state.status,
    accepted_quote_id: null,
    assigned_account: { name: "Ramenshop" },
    quote_families: [{
      quotes: [{
        id: "q1",
        pdf_document_id: "pdf-1",
        total_bruto: 4000,
        vat_rate: 21,
        won_at: state.won ? new Date("2026-12-01T00:00:00Z") : null,
        pdf: { document_name: "offerte.pdf", deletedAt: null },
      }],
    }],
    vordering: state.vorderingId
      ? {
          id: state.vorderingId,
          percents: state.percents.map((row) => ({ ...row })),
          meerwerk: state.meerwerk.map((row) => ({ ...row })),
          factuur: null,
        }
      : null,
  });
  return {
    prismadb: {
      crm_Opportunities: { findFirst: async () => opportunity() },
      crm_Vorderingen: {
        upsert: async () => {
          state.vorderingId = state.vorderingId ?? "vord-1";
          return { id: state.vorderingId };
        },
      },
      crm_VorderingPercents: {
        upsert: async (args: {
          where: { vordering_id_line_key: { line_key: string } };
          create: { vordering_id: string; line_key: string; percent: number };
          update: { percent: number };
        }) => {
          state.upserts.push({ keys: Object.keys(args.create) });
          const key = args.where.vordering_id_line_key.line_key;
          const existing = state.percents.find((row) => row.line_key === key);
          if (existing) existing.percent = args.update.percent;
          else state.percents.push({ line_key: key, percent: args.create.percent });
        },
        deleteMany: async (args: { where: { line_key?: string } }) => {
          if (args.where.line_key) {
            state.percents = state.percents.filter((row) => row.line_key !== args.where.line_key);
          }
        },
      },
      $transaction: async (ops: Promise<unknown>[]) => Promise.all(ops),
    },
  };
});

jest.mock("@/lib/sales/quote-position-service", () => ({
  listQuotePositions: async () => [
    { id: "0", pageNumber: 1, number: "11", title: "Raam", text: "vast raam", quantity: "1,00 stuk(s)", price: 1160.09 },
    { id: "1", pageNumber: 1, number: "12", title: "Deur", text: "zonder prijs", quantity: "1,00 stuk(s)", price: null },
  ],
}));

import { getVordering, saveVorderingPercent, saveVorderingPercents } from "../vordering-data";

const user = { id: "user-1", role: "user", name: "Jens Van Holder" } as AuthzUser;

function reset() {
  const state = mem();
  state.vorderingId = null;
  state.percents = [];
  state.meerwerk = [{ id: "mw-1", sort: 0, omschrijving: "Dorpel", bedrag_cent: 15000, percent: null }];
  state.upserts = [];
  state.status = "GEWONNEN";
  state.won = true;
}

describe("vordering onthouden", () => {
  beforeEach(reset);

  it("één knop zet alle procenten en herladen houdt ze", async () => {
    await saveVorderingPercents(user, "p1", 50);
    const vers = await getVordering(user, "p1");
    expect(vers?.percents).toEqual({ "q1:0": 50, "q1:1": 50 });
    expect(vers?.meerwerk).toEqual([
      expect.objectContaining({ omschrijving: "Dorpel", bedrag: 150, percent: null }),
    ]);
    expect(vers?.factuur).toBeNull();
    expect(mem().upserts.every((row) => row.keys.sort().join() === "line_key,percent,vordering_id")).toBe(true);

    const staat = staatBouwen(vers?.status, vers?.quotes ?? [], vers?.percents ?? {}, vers?.meerwerk ?? []);
    expect(staat.contract.map((line) => line.bronEuro)).toEqual([1160.09, null]);
    expect(staat.contract.map((line) => line.gevorderdCent)).toEqual([58005, null]);

    const opnieuw = await getVordering(user, "p1");
    expect(opnieuw?.percents).toEqual({ "q1:0": 50, "q1:1": 50 });

    await saveVorderingPercent(user, "p1", "q1:1", 15);
    const apart = await getVordering(user, "p1");
    expect(apart?.percents).toEqual({ "q1:0": 50, "q1:1": 15 });
    expect(apart?.meerwerk[0]?.bedrag).toBe(150);
    const naApart = staatBouwen(apart?.status, apart?.quotes ?? [], apart?.percents ?? {}, apart?.meerwerk ?? []);
    expect(naApart.contract[1].gevorderdCent).toBeNull();
    expect(naApart.contract[1].bronEuro).toBeNull();
  });

  it("weigert een ongelijk procent en een verloren dossier zonder te schrijven", async () => {
    await expect(saveVorderingPercents(user, "p1", 101)).rejects.toBeInstanceOf(SalesError);
    await expect(saveVorderingPercents(user, "p1", 40.5)).rejects.toMatchObject({ code: "percent" });
    expect(mem().percents).toEqual([]);

    mem().status = "VERLOREN";
    await expect(saveVorderingPercents(user, "p1", 40)).rejects.toMatchObject({ code: "terminal" });
    expect(mem().vorderingId).toBeNull();

    mem().status = "GEWONNEN";
    mem().won = false;
    await expect(saveVorderingPercents(user, "p1", 40)).rejects.toMatchObject({ code: "percent" });
    expect(mem().percents).toEqual([]);

    await expect(saveVorderingPercents({ ...user, role: "partner" }, "p1", 40)).rejects.toMatchObject({ code: "forbidden" });
  });
});
