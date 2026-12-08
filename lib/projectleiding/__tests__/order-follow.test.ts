import {
  deliveryDateFromTags,
  deliveryHintsFromText,
  orderFollowRows,
  statusWhenFilingBestelling,
  tagsWithDeliveryDate,
} from "../order-follow";

describe("bestelling and order confirmation on a project", () => {
  it("shows a filed bestelling as Verstuurd and keeps other files out", () => {
    expect(orderFollowRows([
      { id: "b", name: "bestelling.pdf", category: "BESTELLINGEN" },
      { id: "p", name: "gevel.pdf", category: "PLANNEN", followStatus: "PAID" },
      { id: "o", name: "bevestiging.pdf", category: "ORDERBEVESTIGING", deliveryDate: "2026-05-04" },
    ])).toEqual([
      { id: "b", name: "bestelling.pdf", kind: "Bestelling", status: "SENT", deliveryDate: null, supplier: null, orderLink: null, pdfDate: null, pdfPrice: null },
      { id: "o", name: "bevestiging.pdf", kind: "Orderbevestiging", status: null, deliveryDate: "2026-05-04", supplier: null, orderLink: null, pdfDate: null, pdfPrice: null },
    ]);
    expect(statusWhenFilingBestelling(null)).toBe("SENT");
    expect(statusWhenFilingBestelling("SENT")).toBeNull();
    expect(statusWhenFilingBestelling("DELIVERED")).toBeNull();
  });

  it("reads a delivery date from the confirmation text and ignores a price", () => {
    expect(deliveryHintsFromText("Order\nLeverdatum: 15-03-2026\nTotaal € 1.250,00")).toEqual({
      date: "2026-03-15",
      lines: ["Leverdatum: 15-03-2026"],
    });
    expect(deliveryHintsFromText("Gewenste levering\n4 mei 2026")).toEqual({
      date: "2026-05-04",
      lines: ["Gewenste levering"],
    });
    expect(deliveryHintsFromText("Totaal € 1.250,00\nReferentie 12.50")).toEqual({ date: null, lines: [] });
  });

  it("keeps an existing tag when the delivery date is stored", () => {
    expect(tagsWithDeliveryDate({ offerteboxAttachmentId: "a1" }, "2026-06-01")).toEqual({
      offerteboxAttachmentId: "a1",
      orderDeliveryDate: "2026-06-01",
    });
    expect(deliveryDateFromTags({ orderDeliveryDate: "2026-06-01" })).toBe("2026-06-01");
    expect(deliveryDateFromTags({ orderDeliveryDate: "morgen" })).toBeNull();
    expect(orderFollowRows([
      { id: "o", name: "bevestiging.pdf", category: "ORDERBEVESTIGING", followStatus: "DELIVERED", deliveryDate: "2026-06-01" },
    ])[0]?.status).toBe("DELIVERED");
  });
});
