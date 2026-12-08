/** Leveranciers die Stijn op 8 december 2026 vastlegde. De spelling blijft exact zo. */
export const ORDER_SUPPLIERS = [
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
] as const;

export type OrderSupplier = (typeof ORDER_SUPPLIERS)[number];

/** Orderbevestiging zonder bestelling in dit dossier. */
export const LOS_BESTELD = "LOS";
export const LOS_BESTELD_LABEL = "LOS besteld";

const SUPPLIER_SET = new Set<string>(ORDER_SUPPLIERS);

export function isOrderSupplier(value: string | null | undefined): value is OrderSupplier {
  return !!value && SUPPLIER_SET.has(value);
}

export type OrderUploadDecision =
  | { upload: false; reason: "supplier" | "link" | "note" }
  | { upload: true; supplier: OrderSupplier | null; orderLink: string | null };

/**
 * A bestelling is not stored until a supplier from the list is chosen.
 * An order confirmation is not stored until it points at a bestelling on this
 * dossier, or at LOS besteld. A leverbon is not stored until it points at an
 * order confirmation on this dossier. Other files stay as they were.
 */
export function orderUploadDecision(input: {
  category: string;
  supplier?: string | null;
  orderLink?: string | null;
  bestellingIds: readonly string[];
  confirmationIds?: readonly string[];
}): OrderUploadDecision {
  if (input.category === "BESTELLINGEN") {
    if (!isOrderSupplier(input.supplier)) return { upload: false, reason: "supplier" };
    return { upload: true, supplier: input.supplier, orderLink: null };
  }
  if (input.category === "ORDERBEVESTIGING") {
    const link = input.orderLink?.trim() ?? "";
    if (link === LOS_BESTELD) return { upload: true, supplier: null, orderLink: LOS_BESTELD };
    if (link && input.bestellingIds.includes(link)) return { upload: true, supplier: null, orderLink: link };
    return { upload: false, reason: "link" };
  }
  if (input.category === "LEVERBONNEN") {
    const link = input.orderLink?.trim() ?? "";
    if (link && link !== LOS_BESTELD && (input.confirmationIds ?? []).includes(link)) {
      return { upload: true, supplier: null, orderLink: link };
    }
    return { upload: false, reason: "note" };
  }
  return { upload: true, supplier: null, orderLink: null };
}

export function orderUploadMessage(reason: "supplier" | "link" | "note"): string {
  if (reason === "supplier") return "Kies eerst een leverancier.";
  if (reason === "note") return "Koppel de leverbon aan een orderbevestiging.";
  return "Koppel de orderbevestiging aan een bestelling, of duid LOS besteld aan.";
}

type PrefixedFile = {
  id: string;
  name: string;
  category: string | null;
  supplier?: string | null;
  orderLink?: string | null;
};

/** Supplier before a bestelling. Linked bestelling, or LOS besteld, before a confirmation. Confirmation before a leverbon. */
export function documentOrderPrefix(doc: PrefixedFile, documents: readonly PrefixedFile[]): string | null {
  if (doc.category === "BESTELLINGEN") return isOrderSupplier(doc.supplier) ? doc.supplier : null;
  if (doc.category === "LEVERBONNEN") {
    if (!doc.orderLink) return null;
    const confirmation = documents.find((item) => item.id === doc.orderLink && item.category === "ORDERBEVESTIGING");
    if (!confirmation) return null;
    const prefix = documentOrderPrefix(confirmation, documents);
    return [prefix, confirmation.name].filter(Boolean).join(" ");
  }
  if (doc.category !== "ORDERBEVESTIGING") return null;
  if (doc.orderLink === LOS_BESTELD) return LOS_BESTELD_LABEL;
  if (!doc.orderLink) return null;
  const order = documents.find((item) => item.id === doc.orderLink && item.category === "BESTELLINGEN");
  if (!order) return null;
  const supplier = isOrderSupplier(order.supplier) ? order.supplier : null;
  return [supplier, order.name].filter(Boolean).join(" ");
}
