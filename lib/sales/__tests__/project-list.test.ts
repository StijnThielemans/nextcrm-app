jest.mock("@/inngest/client", () => ({ inngest: { send: jest.fn() } }));

jest.mock("@/lib/prisma", () => ({
  prismadb: {
    crm_Opportunities: { findMany: jest.fn() },
  },
}));

jest.mock("@/lib/audit-log", () => ({ writeAuditLog: jest.fn() }));

import { prismadb } from "@/lib/prisma";
import { SalesError } from "../errors";
import { listProjects } from "../projects";

const findMany = prismadb.crm_Opportunities.findMany as jest.Mock;
const seller = { id: "seller-1", role: "user" as const, name: "Haegeman Robbe" };
const leader = { id: "leader-1", role: "user" as const, name: "Van Holder Jens" };

const cochez = {
  id: "proj-cochez",
  dossier_number: "OFF-2026-0003",
  execution_project_number: "1000000026",
  name: "Cochez Marc-Renovatie",
  dossier_status: "GEWONNEN",
  request_date: new Date("2026-03-01T00:00:00.000Z"),
  price_request_date: new Date("2026-03-02T00:00:00.000Z"),
  follow_up_date: new Date("2026-03-16T00:00:00.000Z"),
  seller_name: "Haegeman Robbe",
  architect_name: "Walravens Weets Architecten",
  architect_external_id: "B910543",
  project_group: "RENOVATIE",
  project_street: "Kerkstraat 1",
  project_postal_code: "9300",
  project_city: "Aalst",
  project_country: "BE",
  project_leader: "  Van Holder Jens  ",
  project_created_at: new Date("2026-04-01T08:00:00.000Z"),
  assigned_account: {
    name: "Cochez Marc",
    account_role: "CUSTOMER",
    email: "marc@example.com",
    office_phone: "053 11 22 33",
    mobile_phone: "0477 11 22 33",
    vat: "BE0123456789",
    billing_street: "Kerkstraat 1",
    billing_postal_code: "9300",
    billing_city: "Aalst",
  },
  assigned_to_user: { name: "Iemand Anders" },
  quote_sends: [{ sent_at: new Date("2026-03-10T08:00:00.000Z") }],
  documents: [{ document_id: "doc-1" }],
};

beforeEach(() => {
  jest.clearAllMocks();
});

describe("listProjects", () => {
  it("returns the offertedossier cells and the stored project leader", async () => {
    findMany.mockResolvedValue([cochez, { ...cochez, id: "proj-empty", project_leader: "   ", execution_project_number: "1000000126" }]);

    const rows = await listProjects(seller);

    expect(rows).toEqual([
      expect.objectContaining({
        id: "proj-cochez",
        projectNumber: "1000000026",
        dossierNumber: "OFF-2026-0003",
        number: "OFF-2026-0003",
        executionProjectNumber: "1000000026",
        name: "Cochez Marc-Renovatie",
        customer: "Cochez Marc",
        contactType: "CUSTOMER",
        email: "marc@example.com",
        phone: "053 11 22 33",
        mobile: "0477 11 22 33",
        vat: "BE0123456789",
        street: "Kerkstraat 1",
        postalCode: "9300",
        city: "Aalst",
        seller: "Haegeman Robbe",
        architectName: "Walravens Weets Architecten",
        architectExternalId: "B910543",
        projectGroup: "RENOVATIE",
        requestDate: "2026-03-01",
        priceRequestDate: "2026-03-02",
        followUpDate: "2026-03-16",
        projectStreet: "Kerkstraat 1",
        projectPostalCode: "9300",
        projectCity: "Aalst",
        projectCountry: "BE",
        stepLabel: "Project",
        projectLeader: "Van Holder Jens",
      }),
      expect.objectContaining({
        id: "proj-empty",
        projectNumber: "1000000126",
        projectLeader: null,
      }),
    ]);
  });

  it("keeps a verkoper on their own dossiers and a projectleider on every project", async () => {
    findMany.mockResolvedValue([]);
    await listProjects(seller);
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        is_dossier: true,
        execution_project_number: { not: null },
        deletedAt: null,
        seller_name: "Haegeman Robbe",
      }),
    }));

    findMany.mockClear();
    await listProjects(leader);
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        is_dossier: true,
        execution_project_number: { not: null },
        deletedAt: null,
      },
    }));
  });

  it("refuses a partner", async () => {
    await expect(listProjects({ id: "p", role: "partner" })).rejects.toBeInstanceOf(SalesError);
    expect(findMany).not.toHaveBeenCalled();
  });
});
