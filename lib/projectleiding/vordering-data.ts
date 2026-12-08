import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { writeAuditLog } from "@/lib/audit-log";
import type { AuthzUser } from "@/lib/authz";
import { AuthorizationError } from "@/lib/authz/errors";
import { assertCanWriteOpportunity, opportunityReadScopeWhere } from "@/lib/authz/scopes/crm";
import type { VoorbeeldFactuur } from "@/lib/facturatie/voorbeelden";
import { prismadb } from "@/lib/prisma";
import { dossierIsReadOnly } from "@/lib/sales/dossier-lock";
import { SalesError } from "@/lib/sales/errors";
import { projectLeaderNameForUser } from "@/lib/sales/projectbox";
import {
  brusselDatum,
  factuurUitStaat,
  leesBedrag,
  leesProcent,
  staatBouwen,
  staatVanInvoer,
  type MeerwerkInvoer,
  type MeerwerkInvoerRuw,
  type PercentInvoer,
  type QuoteForStaat,
  type QuotePositionBron,
  type VorderingView,
} from "./vordering";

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

function money(value: { toNumber?: () => number } | number | null | undefined): number | null {
  if (value == null) return null;
  const number = typeof value === "number" ? value : value.toNumber?.() ?? Number(value);
  return Number.isFinite(number) ? number : null;
}

function alsFactuur(value: Prisma.JsonValue, id: string): VoorbeeldFactuur | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as VoorbeeldFactuur;
  if (row.herkomst !== "vordering" || row.status !== "Concept" || !Array.isArray(row.regels)) return null;
  if (typeof row.vastBedragCent !== "number" || typeof row.nummer !== "string") return null;
  return { ...row, id };
}

async function positiesVanPdf(user: AuthzUser, projectId: string, pdfId: string): Promise<QuotePositionBron[]> {
  try {
    const { listQuotePositions } = await import("@/lib/sales/quote-position-service");
    const views = await listQuotePositions(user, projectId, pdfId);
    return views.map((position) => ({
      id: position.id,
      number: position.number,
      title: position.title,
      text: position.text,
      quantity: position.quantity,
      price: position.price,
    }));
  } catch {
    return [];
  }
}

type Geladen = {
  id: string;
  projectNumber: string;
  customerName: string | null;
  status: string | null;
  quotes: QuoteForStaat[];
  percents: Record<string, number>;
  meerwerk: MeerwerkInvoer[];
  factuur: VoorbeeldFactuur | null;
  vorderingId: string | null;
};

async function laad(user: AuthzUser, projectId: string): Promise<Geladen | null> {
  denyPartner(user);
  const row = await prismadb.crm_Opportunities.findFirst({
    where: {
      id: projectId,
      is_dossier: true,
      execution_project_number: { not: null },
      ...projectReadWhere(user),
    },
    select: {
      id: true,
      execution_project_number: true,
      dossier_status: true,
      accepted_quote_id: true,
      assigned_account: { select: { name: true } },
      quote_families: {
        select: {
          quotes: {
            where: { deletedAt: null },
            select: {
              id: true,
              pdf_document_id: true,
              total_bruto: true,
              vat_rate: true,
              won_at: true,
              pdf: { select: { document_name: true, deletedAt: true } },
            },
          },
        },
      },
      vordering: {
        select: {
          id: true,
          percents: { select: { line_key: true, percent: true } },
          meerwerk: {
            select: { id: true, sort: true, omschrijving: true, bedrag_cent: true, percent: true },
            orderBy: { sort: "asc" },
          },
          factuur: { select: { id: true, payload: true } },
        },
      },
    },
  });
  if (!row?.execution_project_number) return null;
  const quotes: QuoteForStaat[] = [];
  if (row.dossier_status !== "VERLOREN") {
    for (const family of row.quote_families) {
      for (const quote of family.quotes) {
        const won = quote.won_at != null || row.accepted_quote_id === quote.id;
        if (!won || !quote.pdf || quote.pdf.deletedAt) continue;
        quotes.push({
          id: quote.id,
          pdfId: quote.pdf_document_id,
          name: quote.pdf.document_name,
          won: true,
          gross: money(quote.total_bruto),
          vatRate: money(quote.vat_rate),
          positions: await positiesVanPdf(user, row.id, quote.pdf_document_id),
        });
      }
    }
  }
  const percents: Record<string, number> = {};
  for (const percent of row.vordering?.percents ?? []) percents[percent.line_key] = percent.percent;
  return {
    id: row.id,
    projectNumber: row.execution_project_number,
    customerName: row.assigned_account?.name ?? null,
    status: row.dossier_status,
    quotes,
    percents,
    meerwerk: (row.vordering?.meerwerk ?? []).map((item) => ({
      id: item.id,
      omschrijving: item.omschrijving,
      bedrag: item.bedrag_cent == null ? null : item.bedrag_cent / 100,
      percent: item.percent,
    })),
    factuur: row.vordering?.factuur ? alsFactuur(row.vordering.factuur.payload, row.vordering.factuur.id) : null,
    vorderingId: row.vordering?.id ?? null,
  };
}

function naarView(bron: Geladen): VorderingView {
  return {
    projectId: bron.id,
    projectNumber: bron.projectNumber,
    customerName: bron.customerName,
    status: bron.status ?? "",
    locked: bron.status === "VERLOREN",
    quotes: bron.status === "VERLOREN" ? [] : bron.quotes,
    percents: bron.percents,
    meerwerk: bron.status === "VERLOREN" ? [] : bron.meerwerk,
    factuur: bron.status === "VERLOREN" ? null : bron.factuur,
  };
}

export async function getVordering(user: AuthzUser, projectId: string): Promise<VorderingView | null> {
  const bron = await laad(user, projectId);
  return bron ? naarView(bron) : null;
}

async function openVoorSchrijven(user: AuthzUser, projectId: string) {
  denyPartner(user);
  await guardProjectWrite(user, projectId);
  const bron = await laad(user, projectId);
  if (!bron) throw new SalesError("notFound");
  if (dossierIsReadOnly(bron.status)) throw new SalesError("terminal");
  return bron;
}

async function zorgStaat(projectId: string, userId: string) {
  return prismadb.crm_Vorderingen.upsert({
    where: { opportunity_id: projectId },
    create: { opportunity_id: projectId, createdBy: userId },
    update: {},
    select: { id: true },
  });
}

export async function saveVorderingPercent(user: AuthzUser, projectId: string, key: string, percent: number | null) {
  const bron = await openVoorSchrijven(user, projectId);
  const staat = staatBouwen(bron.status, bron.quotes, {}, []);
  if (!staat.contract.some((line) => line.key === key)) throw new SalesError("percent");
  if (percent != null && leesProcent(percent) == null) throw new SalesError("percent");
  const sheet = await zorgStaat(projectId, user.id);
  if (percent == null) {
    await prismadb.crm_VorderingPercents.deleteMany({ where: { vordering_id: sheet.id, line_key: key } });
    return;
  }
  await prismadb.crm_VorderingPercents.upsert({
    where: { vordering_id_line_key: { vordering_id: sheet.id, line_key: key } },
    create: { vordering_id: sheet.id, line_key: key, percent },
    update: { percent },
  });
}

/** Eén procent op elke lijn van het basiscontract. Bedragen blijven de offerteprijzen. */
export async function saveVorderingPercents(user: AuthzUser, projectId: string, percent: unknown) {
  const bron = await openVoorSchrijven(user, projectId);
  const waarde = leesProcent(percent);
  if (waarde == null) throw new SalesError("percent");
  const staat = staatBouwen(bron.status, bron.quotes, {}, []);
  if (staat.contract.length === 0) throw new SalesError("percent");
  const sheet = await zorgStaat(projectId, user.id);
  await prismadb.$transaction(
    staat.contract.map((line) =>
      prismadb.crm_VorderingPercents.upsert({
        where: { vordering_id_line_key: { vordering_id: sheet.id, line_key: line.key } },
        create: { vordering_id: sheet.id, line_key: line.key, percent: waarde },
        update: { percent: waarde },
      }),
    ),
  );
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function saveVorderingMeerwerk(
  user: AuthzUser,
  projectId: string,
  rows: readonly { id: string; omschrijving: unknown; bedrag: unknown; percent: unknown }[],
) {
  await openVoorSchrijven(user, projectId);
  const schoon: { id: string; omschrijving: string; bedrag_cent: number | null; percent: number | null }[] = [];
  for (const row of rows) {
    const id = String(row.id ?? "").trim();
    if (!UUID.test(id)) throw new SalesError("percent");
    const ruwProcent = row.percent;
    const percent = leesProcent(ruwProcent);
    if (ruwProcent != null && String(ruwProcent).trim() !== "" && percent == null) throw new SalesError("percent");
    const ruwBedrag = row.bedrag;
    const bedrag = leesBedrag(ruwBedrag);
    if (ruwBedrag != null && String(ruwBedrag).trim() !== "" && bedrag == null) throw new SalesError("price");
    schoon.push({
      id,
      omschrijving: String(row.omschrijving ?? "").trim().slice(0, 500),
      bedrag_cent: bedrag == null ? null : Math.round(bedrag * 100),
      percent,
    });
  }
  const sheet = await zorgStaat(projectId, user.id);
  await prismadb.$transaction([
    prismadb.crm_VorderingMeerwerk.deleteMany({ where: { vordering_id: sheet.id } }),
    ...(schoon.length === 0 ? [] : [prismadb.crm_VorderingMeerwerk.createMany({
      data: schoon.map((row, index) => ({
        id: row.id,
        vordering_id: sheet.id,
        sort: index,
        omschrijving: row.omschrijving,
        bedrag_cent: row.bedrag_cent,
        percent: row.percent,
      })),
    })]),
  ]);
}

export async function createVorderingFactuur(
  user: AuthzUser,
  projectId: string,
  input: { percents: readonly PercentInvoer[]; meerwerk: readonly MeerwerkInvoerRuw[] },
): Promise<VoorbeeldFactuur> {
  const bron = await openVoorSchrijven(user, projectId);
  const toegepast = staatVanInvoer(bron.status, bron.quotes, input.percents, input.meerwerk);
  if (toegepast.error) throw new SalesError(toegepast.error);
  const sheet = await zorgStaat(projectId, user.id);
  const bestaand = await prismadb.crm_VorderingFacturen.findUnique({
    where: { vordering_id: sheet.id },
    select: { id: true },
  });
  const factuur = factuurUitStaat(toegepast.staat, {
    id: bestaand?.id ?? randomUUID(),
    projectNumber: bron.projectNumber,
    customerName: bron.customerName,
    datum: brusselDatum(),
  });
  if (!factuur) throw new SalesError("noAmount");
  const percents = toegepast.staat.contract.flatMap((line) =>
    line.percent == null ? [] : [{ vordering_id: sheet.id, line_key: line.key, percent: line.percent }],
  );
  const meerwerk = toegepast.staat.meerwerk.map((line, index) => ({
    id: line.key.slice("meerwerk:".length),
    vordering_id: sheet.id,
    sort: index,
    omschrijving: line.titel,
    bedrag_cent: line.bronEuro == null ? null : Math.round(line.bronEuro * 100),
    percent: line.percent,
  }));
  await prismadb.$transaction([
    prismadb.crm_VorderingPercents.deleteMany({ where: { vordering_id: sheet.id } }),
    ...(percents.length === 0 ? [] : [prismadb.crm_VorderingPercents.createMany({ data: percents })]),
    prismadb.crm_VorderingMeerwerk.deleteMany({ where: { vordering_id: sheet.id } }),
    ...(meerwerk.length === 0 ? [] : [prismadb.crm_VorderingMeerwerk.createMany({ data: meerwerk })]),
    prismadb.crm_VorderingFacturen.upsert({
      where: { vordering_id: sheet.id },
      create: {
        id: factuur.id,
        vordering_id: sheet.id,
        nummer: factuur.nummer,
        status: "Concept",
        payload: factuur as unknown as Prisma.InputJsonValue,
      },
      update: {
        nummer: factuur.nummer,
        status: "Concept",
        payload: factuur as unknown as Prisma.InputJsonValue,
      },
    }),
  ]);
  await writeAuditLog({
    entityType: "opportunity",
    entityId: projectId,
    action: "updated",
    userId: user.id,
    changes: [
      { field: "vorderingFactuur", old: bestaand ? factuur.nummer : null, new: factuur.nummer },
      { field: "vorderingBedragCent", old: null, new: factuur.vastBedragCent ?? null },
    ],
  });
  return factuur;
}

export async function listVorderingConcepten(user: AuthzUser): Promise<VoorbeeldFactuur[]> {
  denyPartner(user);
  const rows = await prismadb.crm_VorderingFacturen.findMany({
    where: {
      status: "Concept",
      vordering: {
        opportunity: {
          is_dossier: true,
          dossier_status: { not: "VERLOREN" },
          ...projectReadWhere(user),
        },
      },
    },
    select: { id: true, payload: true },
    orderBy: { updatedAt: "desc" },
  });
  return rows.flatMap((row) => {
    const factuur = alsFactuur(row.payload, row.id);
    return factuur ? [factuur] : [];
  });
}
