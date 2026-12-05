import { serviceBucketWhere } from "../data";

describe("service bucket query", () => {
  const today = "2026-12-05";

  it("keeps late follow-up on every open dossier, not a capped page", () => {
    expect(serviceBucketWhere("telaat", today)).toEqual({
      AND: [
        { status: { notIn: ["AFGEROND", "GESLOTEN"] } },
        { follow_up_date: { lt: new Date("2026-12-05T00:00:00.000Z") } },
      ],
    });
  });

  it("counts waiting dossiers and today's interventions without a row cap", () => {
    expect(serviceBucketWhere("wacht", today)).toEqual({
      OR: [
        { status: "WACHT_OP_PLANNING" },
        { interventions: { some: { status: "WACHTLIJST" } } },
      ],
    });
    expect(serviceBucketWhere("vandaag-interventie", today)).toEqual({
      interventions: {
        some: {
          plan_day: new Date("2026-12-05T00:00:00.000Z"),
          status: { in: ["GEPLAND", "IN_UITVOERING"] },
        },
      },
    });
    expect(serviceBucketWhere("beoordelen", today)).toEqual({ status: "TE_BEOORDELEN" });
    expect(serviceBucketWhere("onbekend", today)).toBeNull();
  });
});
