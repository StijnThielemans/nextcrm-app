import {
  LOS_BESTELD,
  LOS_BESTELD_LABEL,
  ORDER_SUPPLIERS,
  documentOrderPrefix,
  orderUploadDecision,
} from "../order-suppliers";
import {
  canMarkOrderDelivered,
  confirmationFactsFromText,
  orderFollowGroups,
  shownOrderPrice,
  tagsWithConfirmationFacts,
} from "../order-follow";

const bestellingId = "11111111-1111-4111-8111-111111111111";

describe("leverancier en orderbevestiging", () => {
  it("keeps the supplier names exactly as given", () => {
    expect(ORDER_SUPPLIERS).toEqual([
      "Alu coating",
      "ASSA ABLOY",
      "BERNER",
      "FENEKO",
      "Gebroeders hermans",
      "Gewi",
      "Ceyssens",
      "HSM",
      "Harol",
      "HDD Design",
      "IQ Panel",
      "Larob",
      "Lecot",
      "Mapeco",
      "Plastiek Hofstade",
      "Railingcompany",
      "Reynaers",
      "Roma",
      "Saint Gobain",
      "Sobinco",
      "Sprimoglass",
      "TVH",
      "URSUS",
      "Van Langendonck",
    ]);
  });

  it("does not upload a bestelling until a supplier from that list is chosen", () => {
    const blocked = orderUploadDecision({
      category: "BESTELLINGEN",
      supplier: "",
      bestellingIds: [],
    });
    expect(blocked).toEqual({ upload: false, reason: "supplier" });
    expect(orderUploadDecision({
      category: "BESTELLINGEN",
      supplier: "reynaers",
      bestellingIds: [],
    }).upload).toBe(false);
    expect(orderUploadDecision({
      category: "BESTELLINGEN",
      supplier: "Onbekend",
      bestellingIds: [],
    }).upload).toBe(false);

    expect(orderUploadDecision({
      category: "BESTELLINGEN",
      supplier: "Reynaers",
      bestellingIds: [],
    })).toEqual({ upload: true, supplier: "Reynaers", orderLink: null });
    expect(orderUploadDecision({
      category: "BESTELLINGEN",
      supplier: "Gebroeders hermans",
      bestellingIds: [],
    }).upload).toBe(true);
  });

  it("does not upload an order confirmation until it is linked or marked LOS besteld", () => {
    expect(orderUploadDecision({
      category: "ORDERBEVESTIGING",
      orderLink: "",
      bestellingIds: [bestellingId],
    })).toEqual({ upload: false, reason: "link" });
    expect(orderUploadDecision({
      category: "ORDERBEVESTIGING",
      orderLink: "00000000-0000-4000-8000-000000000000",
      bestellingIds: [bestellingId],
    }).upload).toBe(false);

    expect(orderUploadDecision({
      category: "ORDERBEVESTIGING",
      orderLink: bestellingId,
      bestellingIds: [bestellingId],
    })).toEqual({ upload: true, supplier: null, orderLink: bestellingId });
    expect(orderUploadDecision({
      category: "ORDERBEVESTIGING",
      orderLink: LOS_BESTELD,
      bestellingIds: [],
    })).toEqual({ upload: true, supplier: null, orderLink: LOS_BESTELD });
  });

  it("still uploads pdf, excel and mail without a supplier", () => {
    for (const category of ["PLANNEN", "MAILS", "CALCULATIE", "OFFERTE"]) {
      expect(orderUploadDecision({ category, supplier: "", orderLink: "", bestellingIds: [] })).toEqual({
        upload: true,
        supplier: null,
        orderLink: null,
      });
    }
  });

  it("puts the supplier before the bestelling and the link before the confirmation", () => {
    const documents = [
      { id: bestellingId, name: "bestelling.pdf", category: "BESTELLINGEN", supplier: "Reynaers" },
      { id: "22222222-2222-4222-8222-222222222222", name: "bevestiging.pdf", category: "ORDERBEVESTIGING", orderLink: bestellingId },
      { id: "33333333-3333-4333-8333-333333333333", name: "los.pdf", category: "ORDERBEVESTIGING", orderLink: LOS_BESTELD },
      { id: "44444444-4444-4444-8444-444444444444", name: "glas.xlsx", category: "CALCULATIE" },
    ];
    expect(documentOrderPrefix(documents[0]!, documents)).toBe("Reynaers");
    expect(documentOrderPrefix(documents[1]!, documents)).toBe("Reynaers bestelling.pdf");
    expect(documentOrderPrefix(documents[2]!, documents)).toBe(LOS_BESTELD_LABEL);
    expect(documentOrderPrefix(documents[3]!, documents)).toBeNull();
    expect(documentOrderPrefix(
      { id: "55555555-5555-4555-8555-555555555555", name: "oud.pdf", category: "BESTELLINGEN" },
      documents,
    )).toBeNull();
  });

  it("reads a date and a price only when the order confirmation states them", () => {
    expect(confirmationFactsFromText("Orderdatum: 08-12-2026\nTotaal € 1.250,00")).toEqual({
      date: "2026-12-08",
      price: "1250.00",
    });
    expect(confirmationFactsFromText("Datum: 8 december 2026\nTotaal incl. BTW\n€ 2.400,50")).toEqual({
      date: "2026-12-08",
      price: "2400.50",
    });
    expect(confirmationFactsFromText("Totaal excl. BTW 1.000,00\nTotaal incl. BTW 1.210,00")).toEqual({
      date: null,
      price: "1210.00",
    });
    expect(confirmationFactsFromText("Orderdatum: 15/03/2026\nArtikel 4 stuks à 40,00")).toEqual({
      date: "2026-03-15",
      price: null,
    });
    expect(confirmationFactsFromText("Artikel 4 stuks à 40,00\nReferentie 12.50")).toEqual({
      date: null,
      price: null,
    });
    expect(confirmationFactsFromText("Totaal\nPrijs op aanvraag")).toEqual({ date: null, price: null });
    expect(confirmationFactsFromText("")).toEqual({ date: null, price: null });
    expect(shownOrderPrice("1250.00")).toContain("1.250,00");
    expect(shownOrderPrice(null)).toBeNull();
    expect(shownOrderPrice("")).toBeNull();
  });

  it("keeps other document tags and does not store a made-up price", () => {
    expect(tagsWithConfirmationFacts(
      { offerteboxAttachmentId: "a1", customerName: "Jan" },
      { date: null, price: null },
    )).toEqual({ offerteboxAttachmentId: "a1", customerName: "Jan" });
    expect(tagsWithConfirmationFacts(
      { offerteboxAttachmentId: "a1" },
      { date: "2026-12-08", price: "1250.00" },
    )).toEqual({
      offerteboxAttachmentId: "a1",
      orderPdfDate: "2026-12-08",
      orderPdfPrice: "1250.00",
    });
    expect(tagsWithConfirmationFacts(
      { orderPdfPrice: "9.99", offerteboxAttachmentId: "a1" },
      { date: "2026-12-08", price: null },
    )).toEqual({ offerteboxAttachmentId: "a1", orderPdfDate: "2026-12-08" });
  });

  it("shows the link in Bestellingen and allows a delivery date afterwards", () => {
    const groups = orderFollowGroups([
      { id: bestellingId, name: "bestelling.pdf", category: "BESTELLINGEN", supplier: "Reynaers" },
      {
        id: "22222222-2222-4222-8222-222222222222",
        name: "bevestiging.pdf",
        category: "ORDERBEVESTIGING",
        orderLink: bestellingId,
        pdfDate: "2026-12-08",
        pdfPrice: "1250.00",
      },
      {
        id: "33333333-3333-4333-8333-333333333333",
        name: "los.pdf",
        category: "ORDERBEVESTIGING",
        orderLink: LOS_BESTELD,
        pdfDate: "2026-04-01",
      },
      { id: "44444444-4444-4444-8444-444444444444", name: "mail.eml", category: "MAILS" },
    ]);
    expect(groups).toHaveLength(2);
    expect(groups[0]).toMatchObject({
      supplier: "Reynaers",
      loose: false,
      order: { name: "bestelling.pdf", supplier: "Reynaers", kind: "Bestelling", status: "SENT" },
      confirmations: [{ name: "bevestiging.pdf", pdfDate: "2026-12-08", pdfPrice: "1250.00", orderLink: bestellingId }],
    });
    expect(groups[1]).toMatchObject({
      loose: true,
      order: null,
      confirmations: [{ name: "los.pdf", pdfPrice: null, pdfDate: "2026-04-01" }],
    });
    expect(canMarkOrderDelivered("", false)).toBe(false);
    expect(canMarkOrderDelivered("morgen", false)).toBe(false);
    expect(canMarkOrderDelivered("2026-06-01", false)).toBe(true);
    expect(canMarkOrderDelivered("2026-06-01", true)).toBe(false);
  });
});
