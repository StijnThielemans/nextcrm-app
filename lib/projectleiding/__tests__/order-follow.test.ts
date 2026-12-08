import {
  bestellingSentDate,
  canMarkOrderDelivered,
  confirmationFactsFromText,
  deliveryDateFromTags,
  deliveryHintsFromText,
  deliveryNoteDateFromText,
  deliveryUndoData,
  documentAfterDeliveryUndo,
  joinPdfTextLines,
  orderFollowRows,
  orderMetaFromTags,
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
    expect(deliveryHintsFromText("Geplande leverdatum: 10-11-2026\nOrderdatum: 15-09-2026")).toEqual({
      date: "2026-11-10",
      lines: ["Geplande leverdatum: 10-11-2026"],
    });
    expect(deliveryHintsFromText("Leverdatum: 15-03-2026\nGewenste levering\n4 mei 2026")).toEqual({
      date: null,
      lines: [],
    });
    expect(deliveryHintsFromText("Totaal € 1.250,00\nReferentie 12.50")).toEqual({ date: null, lines: [] });
  });

  it("keeps a column value with its own label", () => {
    const ceyssens = joinPdfTextLines([
      { text: "Orderdatum", x: 40, y: 700 },
      { text: "15-09-2026", x: 160, y: 700 },
      { text: "Totaal exclusief BTW", x: 414, y: 500 },
      { text: "3.386,68", x: 500, y: 500 },
      { text: "€", x: 540, y: 500 },
      { text: "Geplande leverdatum", x: 57, y: 430 },
      { text: "10-11-2026", x: 155, y: 429 },
    ]);
    expect(confirmationFactsFromText(ceyssens)).toEqual({ date: "2026-11-10", price: "3386.68" });

    const alu = joinPdfTextLines([
      { text: "Orderdatum", x: 20, y: 715 },
      { text: "20-08-2026", x: 125, y: 714 },
      { text: "Voorziene leverdatum", x: 20, y: 700 },
      { text: "29-10-2026", x: 125, y: 699 },
      { text: "Prijs", x: 80, y: 400 },
      { text: "350.16 €", x: 400, y: 400 },
      { text: "Totaal excl. BTW", x: 284, y: 248 },
      { text: "921.02 €", x: 515, y: 248.5 },
      { text: "1110.57 €", x: 515, y: 201 },
      { text: "Totaal incl. BTW", x: 284, y: 195 },
    ]);
    expect(confirmationFactsFromText(alu)).toEqual({ date: "2026-10-29", price: "921.02" });
  });

  it("reads the leverbon date into the delivery column and ignores another date", () => {
    expect(deliveryNoteDateFromText("Orderdatum: 01-09-2026\nLeverdatum: 08-12-2026\nFactuurdatum: 09-12-2026")).toBe("2026-12-08");
    expect(deliveryNoteDateFromText("Leveringsdatum\n10-11-2026")).toBe("2026-11-10");
    expect(deliveryNoteDateFromText("Geplande leverdatum: 10-11-2026")).toBe("2026-11-10");
    expect(deliveryNoteDateFromText("Gewenste levering\n4 mei 2026\nDatum: 8 december 2026")).toBeNull();
    expect(deliveryNoteDateFromText("")).toBeNull();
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

  it("undoes a confirmed delivery and leaves every stored order date in place", () => {
    const otherDates = {
      orderPdfDate: "2026-05-04",
      orderSentDate: "2026-12-08",
      orderPdfPrice: "1250.00",
      orderLink: "22222222-2222-4222-8222-222222222222",
      orderSupplier: "Reynaers",
      offerteboxAttachmentId: "a1",
    };
    const confirmed = {
      status: "DELIVERED" as string | null,
      tags: tagsWithDeliveryDate(otherDates, "2026-05-06"),
    };
    expect(confirmed.tags).toMatchObject({ ...otherDates, orderDeliveryDate: "2026-05-06" });
    expect(canMarkOrderDelivered("2026-05-06", true)).toBe(false);
    expect(deliveryUndoData("DELIVERED")).toEqual({ status: null });
    expect(Object.keys(deliveryUndoData("DELIVERED") ?? {})).toEqual(["status"]);

    const undone = documentAfterDeliveryUndo(confirmed);
    expect(undone.status).toBeNull();
    expect(undone.tags).toBe(confirmed.tags);
    expect(deliveryDateFromTags(undone.tags)).toBe("2026-05-06");
    expect(orderMetaFromTags(undone.tags)).toMatchObject({
      pdfDate: "2026-05-04",
      sentDate: "2026-12-08",
      pdfPrice: "1250.00",
      deliveryDate: "2026-05-06",
      orderLink: "22222222-2222-4222-8222-222222222222",
      supplier: "Reynaers",
    });
    expect(canMarkOrderDelivered(deliveryDateFromTags(undone.tags), undone.status === "DELIVERED")).toBe(true);
    expect(deliveryUndoData(null)).toBeNull();
    expect(deliveryUndoData("SENT")).toBeNull();
    const untouched = { status: null, tags: { orderDeliveryDate: "2026-04-01", orderPdfDate: "2026-03-01" } };
    expect(documentAfterDeliveryUndo(untouched)).toBe(untouched);
  });
});
