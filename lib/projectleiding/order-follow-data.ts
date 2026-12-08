import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { writeAuditLog } from "@/lib/audit-log";
import type { AuthzUser } from "@/lib/authz";
import { AuthorizationError } from "@/lib/authz/errors";
import { assertCanWriteOpportunity, opportunityReadScopeWhere } from "@/lib/authz/scopes/crm";
import { readDocumentBytesById } from "@/lib/documents/read-bytes";
import { prismadb } from "@/lib/prisma";
import { dossierIsReadOnly } from "@/lib/sales/dossier-lock";
import { SalesError } from "@/lib/sales/errors";
import { projectLeaderNameForUser } from "@/lib/sales/projectbox";
import {
  ORDER_DELIVERED_STATUS,
  confirmationFactsFromText,
  deliveryHintsFromText,
  deliveryNoteDateFromText,
  deliveryUndoData,
  isDeliveryDate,
  joinPdfTextLines,
  tagsWithConfirmationFacts,
  tagsWithDeliveryDate,
  tagsWithOrderPrice,
  type PdfTextPiece,
} from "./order-follow";

function denyPartner(user: AuthzUser) {
  if (user.role === "partner") throw new SalesError("forbidden");
}

function projectReadWhere(user: AuthzUser) {
  if (projectLeaderNameForUser(user)) return { deletedAt: null };
  return opportunityReadScopeWhere(user);
}

async function guardProjectWrite(user: AuthzUser, projectId: string) {
  if (projectLeaderNameForUser(user)) return;
  try {
    await assertCanWriteOpportunity(user, projectId);
  } catch (error) {
    if (error instanceof AuthorizationError) throw new SalesError("forbidden");
    throw error;
  }
}

async function openProject(user: AuthzUser, projectId: string) {
  denyPartner(user);
  await guardProjectWrite(user, projectId);
  const project = await prismadb.crm_Opportunities.findFirst({
    where: {
      id: projectId,
      is_dossier: true,
      execution_project_number: { not: null },
      ...projectReadWhere(user),
    },
    select: { id: true, dossier_status: true },
  });
  if (!project) throw new SalesError("notFound");
  if (dossierIsReadOnly(project.dossier_status)) throw new SalesError("terminal");
  return project;
}

async function confirmationOnProject(projectId: string, documentId: string, category: "ORDERBEVESTIGING" | "LEVERBONNEN") {
  const id = documentId.trim();
  if (!id) throw new SalesError("notFound");
  const document = await prismadb.documents.findFirst({
    where: {
      id,
      deletedAt: null,
      filing_category: category,
      opportunities: { some: { opportunity_id: projectId } },
    },
    select: {
      id: true,
      document_name: true,
      document_file_mimeType: true,
      status: true,
      tags: true,
    },
  });
  if (!document) throw new SalesError("notFound");
  return document;
}

type PdfTextItem = {
  str?: string;
  transform?: number[];
};

type PdfPage = {
  getTextContent: () => Promise<{ items: PdfTextItem[] }>;
};

type PdfDocument = {
  numPages: number;
  getPage: (pageNumber: number) => Promise<PdfPage>;
  destroy: () => Promise<void>;
};

async function loadPdfjs() {
  const fromApp = createRequire(path.join(process.cwd(), "package.json"));
  const fromPdfParse = createRequire(fromApp.resolve("pdf-parse"));
  const load = new Function("specifier", "return import(specifier)") as (
    specifier: string,
  ) => Promise<{
    getDocument: (params: Record<string, unknown>) => { promise: Promise<PdfDocument> };
  }>;
  return load(pathToFileURL(fromPdfParse.resolve("pdfjs-dist/legacy/build/pdf.mjs")).href);
}

/** Reads each page by position, so a label and the value beside it stay on one line. */
async function pdfText(buffer: Buffer): Promise<string> {
  const pdfjs = await loadPdfjs();
  const fontRoot = path.dirname(fromPdfParseRoot());
  const doc = await pdfjs.getDocument({
    data: new Uint8Array(buffer),
    disableWorker: true,
    isEvalSupported: false,
    standardFontDataUrl: pathToFileURL(path.join(fontRoot, "standard_fonts") + path.sep).href,
  }).promise;
  try {
    const pages: string[] = [];
    for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
      const page = await doc.getPage(pageNumber);
      const content = await page.getTextContent();
      const items: PdfTextPiece[] = [];
      for (const item of content.items) {
        const transform = item.transform;
        if (!item.str || !transform || transform.length < 6) continue;
        items.push({ text: item.str, x: transform[4] ?? 0, y: transform[5] ?? 0 });
      }
      pages.push(joinPdfTextLines(items));
    }
    return pages.join("\n");
  } finally {
    await doc.destroy().catch(() => undefined);
  }
}

function fromPdfParseRoot(): string {
  const fromApp = createRequire(path.join(process.cwd(), "package.json"));
  return createRequire(fromApp.resolve("pdf-parse")).resolve("pdfjs-dist/package.json");
}

function isPdf(document: { document_file_mimeType: string; document_name: string }) {
  return document.document_file_mimeType === "application/pdf" || document.document_name.toLowerCase().endsWith(".pdf");
}

async function confirmationText(document: { id: string; document_name: string; document_file_mimeType: string }) {
  if (!isPdf(document)) return null;
  let bytes: Buffer | null;
  try {
    bytes = await readDocumentBytesById(document.id);
  } catch (error) {
    console.error("[order-follow] read", error);
    throw new SalesError("file");
  }
  if (!bytes) throw new SalesError("notFound");
  try {
    return await pdfText(bytes);
  } catch (error) {
    console.error("[order-follow] pdf", error);
    return "";
  }
}

async function persistConfirmationFacts(
  document: { id: string; tags: unknown },
  text: string,
) {
  const facts = confirmationFactsFromText(text);
  const tags = tagsWithConfirmationFacts(document.tags, facts);
  await prismadb.documents.update({
    where: { id: document.id },
    data: { tags },
  });
  return facts;
}

/**
 * Reads date and price from the order confirmation PDF and stores only what the
 * file states. A failed read leaves the document, and any other tag, as it was.
 */
export async function rememberConfirmationFacts(documentId: string) {
  const empty = { date: null as string | null, price: null as string | null };
  try {
    const document = await prismadb.documents.findFirst({
      where: { id: documentId, deletedAt: null, filing_category: "ORDERBEVESTIGING" },
      select: { id: true, document_name: true, document_file_mimeType: true, tags: true },
    });
    if (!document) return empty;
    const text = await confirmationText(document);
    if (text == null) return empty;
    return persistConfirmationFacts(document, text);
  } catch (error) {
    console.error("[order-follow] facts", error);
    return empty;
  }
}

/**
 * Reads totaal excl. btw from a bestelling and stores it only when the file states one.
 * A missing label leaves the document, including its cost category, as it was.
 */
export async function rememberBestellingPrice(documentId: string) {
  try {
    const document = await prismadb.documents.findFirst({
      where: { id: documentId, deletedAt: null, filing_category: "BESTELLINGEN" },
      select: { id: true, document_name: true, document_file_mimeType: true, tags: true },
    });
    if (!document) return null;
    const text = await confirmationText(document);
    if (!text) return null;
    const price = confirmationFactsFromText(text).price;
    if (!price) return null;
    await prismadb.documents.update({
      where: { id: document.id },
      data: { tags: tagsWithOrderPrice(document.tags, price) },
    });
    return price;
  } catch (error) {
    console.error("[order-follow] bestelling price", error);
    return null;
  }
}

/**
 * Reads the leverdatum from a leverbon and stores it when the file states one.
 * A missing label leaves the document unchanged.
 */
export async function rememberDeliveryNoteDate(documentId: string) {
  try {
    const document = await prismadb.documents.findFirst({
      where: { id: documentId, deletedAt: null, filing_category: "LEVERBONNEN" },
      select: { id: true, document_name: true, document_file_mimeType: true, tags: true },
    });
    if (!document) return null;
    const text = await confirmationText(document);
    if (!text) return null;
    const date = deliveryNoteDateFromText(text);
    if (!date) return null;
    await prismadb.documents.update({
      where: { id: document.id },
      data: { tags: tagsWithDeliveryDate(document.tags, date) },
    });
    return date;
  } catch (error) {
    console.error("[order-follow] leverbon", error);
    return null;
  }
}

/** Reads a delivery date from the order confirmation itself. */
export async function analyzeOrderConfirmation(user: AuthzUser, projectId: string, documentId: string) {
  await openProject(user, projectId);
  const document = await confirmationOnProject(projectId, documentId, "ORDERBEVESTIGING");
  let text: string | null;
  try {
    text = await confirmationText(document);
  } catch (error) {
    if (error instanceof SalesError) throw error;
    throw new SalesError("file");
  }
  if (text == null) return { date: null, lines: [] as string[], price: null, pdfDate: null };
  const hints = deliveryHintsFromText(text);
  const facts = await persistConfirmationFacts(document, text);
  return { date: hints.date, lines: hints.lines, price: facts.price, pdfDate: facts.date };
}

export async function saveOrderDeliveryDate(user: AuthzUser, projectId: string, documentId: string, date: string) {
  await openProject(user, projectId);
  if (!isDeliveryDate(date)) throw new SalesError("invalid");
  const document = await confirmationOnProject(projectId, documentId, "LEVERBONNEN");
  if (document.status === ORDER_DELIVERED_STATUS) return;
  const tags = tagsWithDeliveryDate(document.tags, date);
  const saved = await prismadb.documents.updateMany({
    where: { id: document.id, status: document.status },
    data: { tags },
  });
  if (saved.count === 0) throw new SalesError("changed");
  await writeAuditLog({
    entityType: "opportunity",
    entityId: projectId,
    action: "updated",
    changes: [{ field: `orderDeliveryDate:${document.document_name}`, old: null, new: date }],
    userId: user.id,
  });
}

/** Last step: the order confirmation is Geleverd on the date that was filled in. */
export async function markOrderDelivered(user: AuthzUser, projectId: string, documentId: string, date: string) {
  await openProject(user, projectId);
  if (!isDeliveryDate(date)) throw new SalesError("invalid");
  const document = await confirmationOnProject(projectId, documentId, "LEVERBONNEN");
  if (document.status === ORDER_DELIVERED_STATUS) return;
  const tags = tagsWithDeliveryDate(document.tags, date);
  const saved = await prismadb.documents.updateMany({
    where: { id: document.id, status: document.status },
    data: { status: ORDER_DELIVERED_STATUS, tags },
  });
  if (saved.count === 0) throw new SalesError("changed");
  await writeAuditLog({
    entityType: "opportunity",
    entityId: projectId,
    action: "updated",
    changes: [{ field: `orderFollowStatus:${document.document_name}`, old: document.status, new: ORDER_DELIVERED_STATUS }],
    userId: user.id,
  });
}

/** Clears Geleverd on this leverbon only. Tags, including every stored date, are left as they are. */
export async function unmarkOrderDelivered(user: AuthzUser, projectId: string, documentId: string) {
  await openProject(user, projectId);
  const document = await confirmationOnProject(projectId, documentId, "LEVERBONNEN");
  const data = deliveryUndoData(document.status);
  if (!data) return;
  const saved = await prismadb.documents.updateMany({
    where: { id: document.id, status: ORDER_DELIVERED_STATUS },
    data,
  });
  if (saved.count === 0) throw new SalesError("changed");
  await writeAuditLog({
    entityType: "opportunity",
    entityId: projectId,
    action: "updated",
    changes: [{ field: `orderFollowStatus:${document.document_name}`, old: ORDER_DELIVERED_STATUS, new: null }],
    userId: user.id,
  });
}
