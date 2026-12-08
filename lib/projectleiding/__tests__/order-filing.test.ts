import {
  LOS_BESTELD,
  LOS_BESTELD_LABEL,
  ORDER_SUPPLIERS,
  documentOrderPrefix,
  orderUploadDecision,
  orderUploadMessage,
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
    })).toEqual({ upload: false, reason: "category" });
    expect(orderUploadMessage("category")).toBe("Kies een kostcategorie.");
    expect(orderUploadDecision({
      category: "BESTELLINGEN",
      supplier: "Reynaers",
      costCategory: "Profielen",
      bestellingIds: [],
    }).upload).toBe(false);
    expect(orderUploadDecision({
      category: "BESTELLINGEN",
      supplier: "Reynaers",
      costCategory: "profielen",
      bestellingIds: [],
    })).toEqual({ upload: true, supplier: "Reynaers", orderLink: null, costCategory: "profielen" });
    expect(orderUploadDecision({
      category: "BESTELLINGEN",
      supplier: "Gebroeders hermans",
      costCategory: "zonder winst",
      bestellingIds: [],
    })).toEqual({ upload: true, supplier: "Gebroeders hermans", orderLink: null, costCategory: "zonder winst" });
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
    })).toEqual({ upload: true, supplier: null, orderLink: bestellingId, costCategory: null });
    expect(orderUploadDecision({
      category: "ORDERBEVESTIGING",
      orderLink: LOS_BESTELD,
      bestellingIds: [],
    })).toEqual({ upload: true, supplier: null, orderLink: LOS_BESTELD, costCategory: null });
  });

  it("does not upload a leverbon until it points at an order confirmation", () => {
    const confirmationId = "22222222-2222-4222-8222-222222222222";
    expect(orderUploadDecision({
      category: "LEVERBONNEN",
      orderLink: "",
      bestellingIds: [bestellingId],
      confirmationIds: [confirmationId],
    })).toEqual({ upload: false, reason: "note" });
    expect(orderUploadDecision({
      category: "LEVERBONNEN",
      orderLink: bestellingId,
      bestellingIds: [bestellingId],
      confirmationIds: [confirmationId],
    }).upload).toBe(false);
    expect(orderUploadDecision({
      category: "LEVERBONNEN",
      orderLink: LOS_BESTELD,
      bestellingIds: [],
      confirmationIds: [confirmationId],
    }).upload).toBe(false);
    expect(orderUploadMessage("note")).toBe("Koppel de leverbon aan een orderbevestiging.");
    expect(orderUploadDecision({
      category: "LEVERBONNEN",
      orderLink: confirmationId,
      bestellingIds: [bestellingId],
      confirmationIds: [confirmationId],
    })).toEqual({ upload: true, supplier: null, orderLink: confirmationId, costCategory: null });
  });

  it("still uploads pdf, excel and mail without a supplier", () => {
    for (const category of ["PLANNEN", "MAILS", "CALCULATIE", "OFFERTE"]) {
      expect(orderUploadDecision({ category, supplier: "", orderLink: "", bestellingIds: [] })).toEqual({
        upload: true,
        supplier: null,
        orderLink: null,
        costCategory: null,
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
    const withNote = [
      ...documents,
      { id: "66666666-6666-4666-8666-666666666666", name: "bon.pdf", category: "LEVERBONNEN", orderLink: "22222222-2222-4222-8222-222222222222" },
    ];
    expect(documentOrderPrefix(withNote[4]!, withNote)).toBe("Reynaers bestelling.pdf bevestiging.pdf");
    expect(documentOrderPrefix(
      { id: "55555555-5555-4555-8555-555555555555", name: "oud.pdf", category: "BESTELLINGEN" },
      documents,
    )).toBeNull();
  });

  it("reads totaal excl. btw and verwachte or voorziene leverdatum from the confirmation", () => {
    expect(confirmationFactsFromText(
      "Orderdatum: 01-01-2026\nVerwachte leverdatum: 08-12-2026\nArtikel 4 stuks à 40,00\nTotaal incl. BTW 1.210,00\nTotaal excl. BTW 1.000,00",
    )).toEqual({
      date: "2026-12-08",
      price: "1000.00",
    });
    expect(confirmationFactsFromText(
      "Voorziene leverdatum\n8 december 2026\nTotaal exclusief btw\n€ 2.400,50\nTotaal incl. BTW € 2.904,61",
    )).toEqual({
      date: "2026-12-08",
      price: "2400.50",
    });
    expect(confirmationFactsFromText("Totaal excl BTW\n1.250,00\nVerwachte leverdatum: 15/03/2026")).toEqual({
      date: "2026-03-15",
      price: "1250.00",
    });
    expect(confirmationFactsFromText("excl. btw 800,00\nVoorziene leverdatum 1.4.2026")).toEqual({
      date: "2026-04-01",
      price: "800.00",
    });
    expect(confirmationFactsFromText("Raam excl. btw 40,00\nTotaal excl. BTW 1.000,00")).toEqual({
      date: null,
      price: "1000.00",
    });
    expect(confirmationFactsFromText(
      "Orderdatum: 15-09-2026\nGeplande leverdatum: 10-11-2026\nTotaal exclusief BTW 3.386,68 €",
    )).toEqual({
      date: "2026-11-10",
      price: "3386.68",
    });
    expect(confirmationFactsFromText(
      "Orderdatum: 20-08-2026\nVoorziene leverdatum: 29-10-2026\nPrijs 350.16 €\nTotaal excl. BTW 921.02 €\nBTW 21 % over 921.02 € 189.55 €\nTotaal incl. BTW 1110.57 €",
    )).toEqual({
      date: "2026-10-29",
      price: "921.02",
    });
  });

  it("does not invent a price or a date when those labels are missing", () => {
    expect(confirmationFactsFromText(
      "Orderdatum: 08-12-2026\nLeverdatum: 15-03-2026\nDatum: 8 december 2026\nTotaal € 1.250,00\nTotaal incl. BTW\n€ 2.400,50\nArtikel 4 stuks à 40,00",
    )).toEqual({
      date: null,
      price: null,
    });
    expect(confirmationFactsFromText("Artikel 4 stuks à 40,00\nReferentie 12.50")).toEqual({
      date: null,
      price: null,
    });
    expect(confirmationFactsFromText("Totaal\nPrijs op aanvraag")).toEqual({ date: null, price: null });
    expect(confirmationFactsFromText("Gewenste levering\n4 mei 2026")).toEqual({ date: null, price: null });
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

  it("shows the chain in Bestellingen and allows a delivery date afterwards", () => {
    const confirmationId = "22222222-2222-4222-8222-222222222222";
    const groups = orderFollowGroups([
      { id: bestellingId, name: "bestelling.pdf", category: "BESTELLINGEN", supplier: "Reynaers", sentDate: "2026-12-08" },
      {
        id: confirmationId,
        name: "bevestiging.pdf",
        category: "ORDERBEVESTIGING",
        orderLink: bestellingId,
        pdfDate: "2026-12-08",
        pdfPrice: "1250.00",
      },
      {
        id: "66666666-6666-4666-8666-666666666666",
        name: "bon.pdf",
        category: "LEVERBONNEN",
        orderLink: confirmationId,
        deliveryDate: "2026-12-18",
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
      order: { name: "bestelling.pdf", supplier: "Reynaers", kind: "Bestelling", status: "SENT", sentDate: "2026-12-08" },
      confirmations: [{
        row: { name: "bevestiging.pdf", pdfDate: "2026-12-08", pdfPrice: "1250.00", orderLink: bestellingId },
        notes: [{ name: "bon.pdf", kind: "Leverbon", orderLink: confirmationId, deliveryDate: "2026-12-18", pdfDate: null, pdfPrice: null }],
      }],
    });
    expect(groups[1]).toMatchObject({
      loose: true,
      order: null,
      confirmations: [{ row: { name: "los.pdf", pdfPrice: null, pdfDate: "2026-04-01" }, notes: [] }],
    });
    expect(canMarkOrderDelivered("", false)).toBe(false);
    expect(canMarkOrderDelivered("morgen", false)).toBe(false);
    expect(canMarkOrderDelivered("2026-06-01", false)).toBe(true);
    expect(canMarkOrderDelivered("2026-06-01", true)).toBe(false);
  });
});
