jest.mock("@/lib/prisma", () => ({
  prismadb: {
    crm_Opportunities: { findFirst: jest.fn(), findMany: jest.fn() },
    crm_Accounts_Tasks: { findMany: jest.fn(), findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
    crm_ExternalQuotes: { findFirst: jest.fn(), findMany: jest.fn() },
    users: { findFirst: jest.fn(), findMany: jest.fn() },
  },
}));

jest.mock("@/lib/audit-log", () => ({ writeAuditLog: jest.fn() }));

jest.mock("@/lib/authz/scopes/crm", () => ({
  opportunityReadScopeWhere: jest.fn(() => ({ deletedAt: null, seller_name: "Haegeman Robbe" })),
  assertCanWriteOpportunity: jest.fn(),
}));

import { prismadb } from "@/lib/prisma";
import { assertCanWriteOpportunity } from "@/lib/authz/scopes/crm";
import { SalesError } from "../errors";
import { createFollowUpTask, updateFollowUpTaskStatus } from "../follow-up-tasks";

const findDossier = prismadb.crm_Opportunities.findFirst as jest.Mock;
const createTask = prismadb.crm_Accounts_Tasks.create as jest.Mock;
const findTask = prismadb.crm_Accounts_Tasks.findFirst as jest.Mock;
const updateTask = prismadb.crm_Accounts_Tasks.update as jest.Mock;
const findUser = prismadb.users.findFirst as jest.Mock;
const findQuote = prismadb.crm_ExternalQuotes.findFirst as jest.Mock;
const guard = assertCanWriteOpportunity as jest.Mock;

const seller = { id: "seller-1", role: "user" as const, name: "Haegeman Robbe" };
const dossier = {
  id: "dossier-1",
  account: "account-1",
  dossier_status: "OFFERTE_VERSTUURD",
  dossier_number: "OFF-2026-0099",
  execution_project_number: null,
};

beforeEach(() => {
  jest.clearAllMocks();
  findDossier.mockResolvedValue(dossier);
  findUser.mockResolvedValue({ id: "colleague-1" });
  createTask.mockResolvedValue({ id: "task-1" });
  guard.mockResolvedValue(undefined);
});

describe("createFollowUpTask", () => {
  it("stores a task on the dossier for a colleague", async () => {
    const created = await createFollowUpTask(seller, {
      dossierId: dossier.id,
      title: "Plan het plaatsbezoek",
      assigneeId: "colleague-1",
    });
    expect(created.id).toBe("task-1");
    expect(createTask).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        title: "Plan het plaatsbezoek",
        opportunity_id: dossier.id,
        user: "colleague-1",
        createdBy: seller.id,
        taskStatus: "ACTIVE",
        dueDateAt: null,
        tags: { kind: "sales-follow-up", quoteId: null },
      }),
    }));
  });

  it("does not create a task on a dossier this seller cannot read", async () => {
    findDossier.mockResolvedValue(null);
    await expect(createFollowUpTask(seller, {
      dossierId: "other-dossier",
      title: "Plan het plaatsbezoek",
      assigneeId: "colleague-1",
    })).rejects.toMatchObject({ code: "notFound" });
    expect(createTask).not.toHaveBeenCalled();
  });

  it("refuses a new task once the dossier is Verloren", async () => {
    findDossier.mockResolvedValue({ ...dossier, dossier_status: "VERLOREN" });
    await expect(createFollowUpTask(seller, {
      dossierId: dossier.id,
      title: "Nog eens bellen",
      assigneeId: seller.id,
    })).rejects.toBeInstanceOf(SalesError);
    expect(createTask).not.toHaveBeenCalled();
  });
});

describe("updateFollowUpTaskStatus", () => {
  it("lets the assignee change status without opening someone else's dossier", async () => {
    findTask.mockResolvedValue({
      id: "task-1",
      taskStatus: "ACTIVE",
      user: "colleague-1",
      createdBy: seller.id,
      tags: { kind: "sales-follow-up", quoteId: null },
      opportunity_id: dossier.id,
    });
    findDossier.mockResolvedValue(dossier);
    await updateFollowUpTaskStatus(
      { id: "colleague-1", role: "user", name: "Van Doorslaer Merel" },
      "task-1",
      "PENDING",
    );
    expect(updateTask).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "task-1" },
      data: expect.objectContaining({ taskStatus: "PENDING", updatedBy: "colleague-1" }),
    }));
    expect(guard).not.toHaveBeenCalled();
  });

  it("does not change a task on a Verloren dossier", async () => {
    findTask.mockResolvedValue({
      id: "task-1",
      taskStatus: "ACTIVE",
      user: seller.id,
      createdBy: seller.id,
      tags: { kind: "sales-follow-up", quoteId: null },
      opportunity_id: dossier.id,
    });
    findDossier.mockResolvedValue({ ...dossier, dossier_status: "VERLOREN" });
    await expect(updateFollowUpTaskStatus(seller, "task-1", "COMPLETE")).rejects.toMatchObject({ code: "terminal" });
    expect(updateTask).not.toHaveBeenCalled();
  });

  it("ignores a quote lookup when no quote was chosen", async () => {
    await createFollowUpTask(seller, {
      dossierId: dossier.id,
      title: "Dossier opvolgen",
      assigneeId: seller.id,
      quoteId: "",
    });
    expect(findQuote).not.toHaveBeenCalled();
  });
});
