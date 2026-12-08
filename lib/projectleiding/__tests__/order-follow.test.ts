import {
  bestellingSentDate,
  deliveryDateFromTags,
  deliveryHintsFromText,
  orderFollowRows,
  statusWhenFilingBestelling,
  tagsWithDeliveryDate,
  tagsWithSentDate,
} from "../order-follow";

describe("bestelling and order confirmation on a project", () => {
  it("shows a filed bestelling as Verstuurd and keeps other files out", () => {
    expect(orderFollowRows([
      { id: "b", name: "bestelling.pdf", category: "BESTELLINGEN" },
      { id: "p", name: "gevel.pdf", category: "PLANNEN", followStatus: "PAID" },
      { id: "o", name: "bevestiging.pdf", category: "ORDERBEVESTIGING", deliveryDate: "2026-05-04" },
    ])).toEqual([
      { id: "b", name: "bestelling.pdf", kind: "Bestelling", status: "SENT", deliveryDate: null, supplier: null, orderLink: null, pdfDate: null, pdfPrice: null, sentDate: null },
      { id: "o", name: "bevestiging.pdf", kind: "Orderbevestiging", status: null, deliveryDate: "2026-05-04", supplier: null, orderLink: null, pdfDate: null, pdfPrice: null, sentDate: null },
    ]);
    expect(statusWhenFilingBestelling(null)).toBe("SENT");
    expect(statusWhenFilingBestelling("SENT")).toBeNull();
    expect(statusWhenFilingBestelling("DELIVERED")).toBeNull();
  });

  it("reads verwachte or voorziene leverdatum and ignores another date", () => {
    expect(deliveryHintsFromText("Order\nVerwachte leverdatum: 15-03-2026\nTotaal excl. BTW € 1.250,00")).toEqual({
      date: "2026-03-15",
      lines: ["Verwachte leverdatum: 15-03-2026"],
    });
    expect(deliveryHintsFromText("Voorziene leverdatum\n4 mei 2026")).toEqual({
      date: "2026-05-04",
      lines: ["Voorziene leverdatum"],
    });
    expect(deliveryHintsFromText("Leverdatum: 15-03-2026\nGewenste levering\n4 mei 2026")).toEqual({
      date: null,
      lines: [],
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
    expect(tagsWithSentDate({ orderSupplier: "Reynaers" }, "2026-12-08")).toEqual({
      orderSupplier: "Reynaers",
      orderSentDate: "2026-12-08",
    });
    expect(tagsWithSentDate({ orderSentDate: "2026-12-01" }, "2026-12-08").orderSentDate).toBe("2026-12-01");
    expect(bestellingSentDate("2026-12-08", null)).toBe("2026-12-08");
    expect(bestellingSentDate(null, new Date("2026-12-08T23:30:00.000Z"))).toBe("2026-12-09");
    expect(bestellingSentDate(null, null)).toBeNull();
    expect(bestellingSentDate("morgen", null)).toBeNull();
    expect(orderFollowRows([
      { id: "o", name: "bevestiging.pdf", category: "ORDERBEVESTIGING", followStatus: "DELIVERED", deliveryDate: "2026-06-01" },
    ])[0]?.status).toBe("DELIVERED");
  });
});
