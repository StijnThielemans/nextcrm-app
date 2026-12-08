jest.mock("@/lib/prisma", () => ({
  prismadb: {
    crm_Opportunities: { findMany: jest.fn() },
  },
}));

import { prismadb } from "@/lib/prisma";
import type { OrderFollowFile } from "@/lib/projectleiding/order-follow";
import { loadWarehouseProjects, warehouseOrderCounts, warehouseOrderFile } from "@/lib/warehouse/orders";

const findMany = prismadb.crm_Opportunities.findMany as jest.Mock;

const bestelling = "11111111-1111-4111-8111-111111111111";
const confirmation = "22222222-2222-4222-8222-222222222222";
const note = "33333333-3333-4333-8333-333333333333";
const openOrder = "44444444-4444-4444-8444-444444444444";

function file(partial: OrderFollowFile): OrderFollowFile {
  return partial;
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe("warehouse order counts", () => {
  it("counts orders that have no confirmation or delivery note and ignores prices", () => {
    const counts = warehouseOrderCounts([
      {
        documents: [
          file({ id: bestelling, name: "bestelling.pdf", category: "BESTELLINGEN" }),
          file({ id: confirmation, name: "bevestiging.pdf", category: "ORDERBEVESTIGING", orderLink: bestelling, pdfPrice: "120.00" }),
          file({ id: note, name: "leverbon.pdf", category: "LEVERBONNEN", orderLink: confirmation }),
          file({ id: openOrder, name: "open.pdf", category: "BESTELLINGEN" }),
        ],
      },
    ]);
    expect(counts).toEqual({
      bestellingen: 2,
      orderbevestigingen: 1,
      leverbonnen: 1,
      zonderOrderbevestiging: 1,
      zonderLeverbon: 1,
    });
    expect(counts).not.toHaveProperty("pdfPrice");
    expect(JSON.stringify(counts)).not.toMatch(/€|prijs|120/i);
  });

  it("counts a confirmation without a leverbon as open", () => {
    const counts = warehouseOrderCounts([
      {
        documents: [
          file({ id: bestelling, name: "bestelling.pdf", category: "BESTELLINGEN" }),
          file({ id: confirmation, name: "bevestiging.pdf", category: "ORDERBEVESTIGING", orderLink: bestelling }),
        ],
      },
    ]);
    expect(counts.zonderOrderbevestiging).toBe(0);
    expect(counts.zonderLeverbon).toBe(1);
    expect(counts.leverbonnen).toBe(0);
  });
});

describe("warehouse project documents", () => {
  it("reads the same order fields the project block uses", () => {
    const mapped = warehouseOrderFile({
      id: bestelling,
      document_name: "bestelling.pdf",
      filing_category: "BESTELLINGEN",
      document_system_type: null,
      status: "SENT",
      tags: { orderSupplier: "Reynaers", orderSentDate: "2026-12-08", orderPdfPrice: "10.00" },
      createdAt: new Date("2026-12-01T10:00:00.000Z"),
    });
    expect(mapped).toMatchObject({
      id: bestelling,
      name: "bestelling.pdf",
      category: "BESTELLINGEN",
      supplier: "Reynaers",
      sentDate: "2026-12-08",
      pdfPrice: "10.00",
    });
  });

  it("loads each project the viewer may see", async () => {
    findMany.mockResolvedValue([
      {
        id: "proj-1",
        name: "Renovatie",
        execution_project_number: "1000000126",
        dossier_status: "GEWONNEN",
        assigned_account: { name: "Cochez" },
        documents: [{
          document: {
            id: bestelling,
            document_name: "bestelling.pdf",
            filing_category: "BESTELLINGEN",
            document_system_type: null,
            status: "SENT",
            tags: {},
            createdAt: new Date("2026-12-08T08:00:00.000Z"),
          },
        }],
      },
    ]);
    const projects = await loadWarehouseProjects({ id: "admin-1", role: "admin", name: "Admin" });
    expect(projects).toEqual([
      expect.objectContaining({
        id: "proj-1",
        projectNumber: "1000000126",
        name: "Renovatie",
        customerName: "Cochez",
        locked: false,
      }),
    ]);
    expect(projects[0]?.documents[0]).toMatchObject({ id: bestelling, category: "BESTELLINGEN", name: "bestelling.pdf" });
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ is_dossier: true, execution_project_number: { not: null }, deletedAt: null }),
    }));
  });
});
