import { Prisma } from "@prisma/client";

import { readDocumentBytesById } from "@/lib/documents/read-bytes";
import { prismadb } from "@/lib/prisma";
import {
  parseCalculatieOverzicht,
  type CalculatieBedrag,
  type CalculatieMateriaal,
  type CalculatieOverzicht,
  type CalculatieUur,
} from "./calculatie-overzicht";
import type { CalculatieMetBestand } from "./nacalculatie";

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const SLEUTEL = "calculatieOverzicht";

export type CalculatieLezing =
  | { status: "ok"; overzicht: CalculatieOverzicht }
  | { status: "geen" }
  | { status: "onleesbaar" };

export function isCalculatieDocx(file: { mimeType?: string | null; fileName?: string | null }): boolean {
  const mime = file.mimeType?.split(";")[0]?.trim().toLowerCase() ?? "";
  if (mime === DOCX) return true;
  return (file.fileName ?? "").toLowerCase().endsWith(".docx");
}

/** Reads the stored docx and keeps the figures on the file. A file that is not an overview is left untouched. */
export async function rememberCalculatieOverzicht(documentId: string): Promise<CalculatieLezing> {
  try {
    const document = await prismadb.documents.findFirst({
      where: { id: documentId, deletedAt: null },
      select: { id: true, document_name: true, document_file_mimeType: true, filing_category: true, tags: true },
    });
    if (!document || document.filing_category !== "CALCULATIE") return { status: "geen" };
    if (!isCalculatieDocx({ mimeType: document.document_file_mimeType, fileName: document.document_name })) {
      return { status: "geen" };
    }
    const bytes = await readDocumentBytesById(document.id);
    if (!bytes) return { status: "onleesbaar" };
    const overzicht = parseCalculatieOverzicht(bytes);
    if (!overzicht) return { status: "geen" };
    const tags = { ...tagObject(document.tags), [SLEUTEL]: { v: 1, ...overzicht } };
    await prismadb.documents.update({
      where: { id: document.id },
      data: { tags: tags as Prisma.InputJsonValue },
    });
    return { status: "ok", overzicht };
  } catch (error) {
    console.error("[calculatie]", error);
    return { status: "onleesbaar" };
  }
}

/** Newest calculatie-overzicht on this dossier or project. */
export async function laatsteCalculatieOverzicht(dossierId: string): Promise<CalculatieMetBestand | null> {
  const documents = await prismadb.documents.findMany({
    where: {
      deletedAt: null,
      filing_category: "CALCULATIE",
      opportunities: { some: { opportunity_id: dossierId } },
    },
    orderBy: { createdAt: "desc" },
    select: { document_name: true, tags: true },
  });
  for (const document of documents) {
    const overzicht = overzichtUitTags(document.tags);
    if (overzicht) return { ...overzicht, bestand: document.document_name };
  }
  return null;
}

export function overzichtUitTags(tags: unknown): CalculatieOverzicht | null {
  if (!tags || typeof tags !== "object" || Array.isArray(tags)) return null;
  const raw = (tags as Record<string, unknown>)[SLEUTEL];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const body = raw as Record<string, unknown>;
  if (body.v !== 1) return null;
  const materiaal = materiaalLijst(body.materiaal);
  const uren = urenGroep(body.uren);
  if (!materiaal || !uren) return null;
  const verkoopTotaal = body.verkoopTotaal == null ? null : bedrag(body.verkoopTotaal);
  if (body.verkoopTotaal != null && !verkoopTotaal) return null;
  const urenHonderdsten = body.urenHonderdsten == null ? null : heelGetal(body.urenHonderdsten);
  if (body.urenHonderdsten != null && urenHonderdsten == null) return null;
  const netto = heelGetal(body.materiaalNettoCenten);
  if (netto == null) return null;
  return {
    projectnaam: tekstOfNull(body.projectnaam),
    bron: tekstOfNull(body.bron),
    materiaal,
    materiaalNettoCenten: netto,
    uren,
    urenHonderdsten,
    verkoopTotaal,
  };
}

function tagObject(tags: unknown): Record<string, unknown> {
  if (tags && typeof tags === "object" && !Array.isArray(tags)) return { ...(tags as Record<string, unknown>) };
  return {};
}

function tekstOfNull(value: unknown): string | null {
  if (value == null) return null;
  return typeof value === "string" ? value : null;
}

function heelGetal(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) ? value : null;
}

function bedrag(value: unknown): CalculatieBedrag | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  const centen = heelGetal(body.centen);
  if (centen == null || typeof body.tekst !== "string" || !body.tekst.trim()) return null;
  return { tekst: body.tekst, centen };
}

function materiaalLijst(value: unknown): CalculatieMateriaal[] | null {
  if (!Array.isArray(value)) return null;
  const uit: CalculatieMateriaal[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const body = item as Record<string, unknown>;
    const netto = bedrag(body.netto);
    if (typeof body.naam !== "string" || !netto || typeof body.teltMee !== "boolean") return null;
    const verkoop = body.verkoop == null ? null : bedrag(body.verkoop);
    if (body.verkoop != null && !verkoop) return null;
    uit.push({
      naam: body.naam,
      toelichting: tekstOfNull(body.toelichting),
      netto,
      verkoop,
      teltMee: body.teltMee,
    });
  }
  return uit;
}

function uur(value: unknown): CalculatieUur | null {
  if (value == null) return null;
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  const label = body.label;
  if (label !== "productie" && label !== "montage" && label !== "werf") return null;
  const honderdsten = heelGetal(body.urenHonderdsten);
  const tariefCenten = body.tariefCenten == null ? null : heelGetal(body.tariefCenten);
  if (typeof body.naam !== "string" || typeof body.urenTekst !== "string" || honderdsten == null) return null;
  if (body.tariefCenten != null && tariefCenten == null) return null;
  const bedragWaarde = body.bedrag == null ? null : bedrag(body.bedrag);
  const verkoop = body.verkoop == null ? null : bedrag(body.verkoop);
  if ((body.bedrag != null && !bedragWaarde) || (body.verkoop != null && !verkoop)) return null;
  return {
    naam: body.naam,
    label,
    toelichting: tekstOfNull(body.toelichting),
    urenTekst: body.urenTekst,
    urenHonderdsten: honderdsten,
    tariefTekst: tekstOfNull(body.tariefTekst),
    tariefCenten,
    bedrag: bedragWaarde,
    verkoop,
  };
}

function urenGroep(value: unknown): CalculatieOverzicht["uren"] | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  const productie = uur(body.productie);
  const montage = uur(body.montage);
  const werf = uur(body.werf);
  if ((body.productie != null && !productie) || (body.montage != null && !montage) || (body.werf != null && !werf)) return null;
  return { productie, montage, werf };
}
