jest.mock("@/inngest/client", () => ({ inngest: { send: jest.fn() } }));

jest.mock("@/lib/prisma", () => ({
  prismadb: {
    crm_Opportunities: { findMany: jest.fn() },
  },
}));

jest.mock("@/lib/audit-log", () => ({ writeAuditLog: jest.fn() }));

import { prismadb } from "@/lib/prisma";
import { SalesError } from "../errors";
import { listProjectsForAccount } from "../projects";

const findMany = prismadb.crm_Opportunities.findMany as jest.Mock;
const seller = { id: "seller-1", role: "user" as const, name: "Haegeman Robbe" };
const leader = { id: "leader-1", role: "user" as const, name: "Van Holder Jens" };

beforeEach(() => {
  jest.clearAllMocks();
});

describe("listProjectsForAccount", () => {
  it("returns the projects already stored on that customer", async () => {
    findMany.mockResolvedValue([
      {
        id: "proj-1",
        execution_project_number: "2026000001",
        name: "Ramen Londerzeel",
        dossier_status: "GEWONNEN",
        quote_sends: [{ sent_at: new Date("2026-10-01T08:00:00.000Z") }],
        documents: [{ document_id: "doc-1" }],
      },
    ]);

    const rows = await listProjectsForAccount(seller, "account-1");

    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        is_dossier: true,
        account: "account-1",
        execution_project_number: { not: null },
        deletedAt: null,
        seller_name: "Haegeman Robbe",
      }),
    }));
    expect(rows).toEqual([
      {
        id: "proj-1",
        projectNumber: "2026000001",
        name: "Ramen Londerzeel",
        status: "PROJECT_MAKEN",
      },
    ]);
  });

  it("returns nothing when the customer has no project number yet", async () => {
    findMany.mockResolvedValue([]);
    await expect(listProjectsForAccount(seller, "account-1")).resolves.toEqual([]);
  });

  it("lets a project leader read every project of the customer", async () => {
    findMany.mockResolvedValue([]);
    await listProjectsForAccount(leader, "account-9");
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        is_dossier: true,
        account: "account-9",
        execution_project_number: { not: null },
        deletedAt: null,
      },
    }));
  });

  it("refuses a partner", async () => {
    await expect(listProjectsForAccount({ id: "p", role: "partner" }, "account-1")).rejects.toBeInstanceOf(SalesError);
    expect(findMany).not.toHaveBeenCalled();
  });
});
