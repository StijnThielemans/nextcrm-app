import { ORDER_FLOW } from "@/lib/orders/types";
import { nextStatuses } from "@/lib/orders/transitions";
import {
  canSetOrderFollowStatus,
  orderFollowRows,
  orderFollowStatus,
  orderFollowStepState,
} from "../order-follow";

describe("order follow on a project", () => {
  it("keeps bestellingen and orderbevestigingen and leaves other files out", () => {
    expect(orderFollowRows([
      { id: "b", name: "bestelling.pdf", category: "BESTELLINGEN", followStatus: "SENT" },
      { id: "p", name: "gevel.pdf", category: "PLANNEN" },
      { id: "o", name: "bevestiging.pdf", category: "ORDERBEVESTIGING" },
      { id: "k", name: "kost.xlsx", category: "CALCULATIE", followStatus: "PAID" },
    ])).toEqual([
      {
        id: "b",
        name: "bestelling.pdf",
        category: "BESTELLINGEN",
        kind: "Bestelling",
        status: "SENT",
        canCancel: true,
      },
      {
        id: "o",
        name: "bevestiging.pdf",
        category: "ORDERBEVESTIGING",
        kind: "Orderbevestiging",
        status: null,
        canCancel: false,
      },
    ]);
  });

  it("follows the NextCRM order flow and allows a later step to be skipped to", () => {
    expect(orderFollowStatus("SENT")).toBe("SENT");
    expect(orderFollowStatus("Active")).toBeNull();
    expect(orderFollowStatus(null)).toBeNull();
    expect(canSetOrderFollowStatus(null, "CONFIRMED")).toBe(true);
    expect(canSetOrderFollowStatus("SENT", "PAID")).toBe(true);
    expect(canSetOrderFollowStatus("SENT", "PAID")).toBe(nextStatuses("SENT").includes("PAID"));
    expect(canSetOrderFollowStatus("SENT", "READY")).toBe(false);
    expect(canSetOrderFollowStatus("SENT", "DRAFT")).toBe(false);
    expect(canSetOrderFollowStatus("PAID", "CANCELLED")).toBe(false);
    expect(canSetOrderFollowStatus("DELIVERED", "CANCELLED")).toBe(true);
    expect(canSetOrderFollowStatus("CANCELLED", "SENT")).toBe(false);
    expect(ORDER_FLOW).toEqual(["READY", "SENT", "CONFIRMED", "DELIVERED", "INVOICED", "PAID"]);
  });

  it("marks earlier steps done and later steps open", () => {
    expect(orderFollowStepState("CONFIRMED", "SENT")).toBe("done");
    expect(orderFollowStepState("CONFIRMED", "CONFIRMED")).toBe("current");
    expect(orderFollowStepState("CONFIRMED", "DELIVERED")).toBe("open");
    expect(orderFollowStepState(null, "READY")).toBe("open");
    expect(orderFollowStepState("CANCELLED", "SENT")).toBe("closed");
  });
});
