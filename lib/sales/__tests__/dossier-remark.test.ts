jest.mock("@/inngest/client", () => ({ inngest: { send: jest.fn() } }));

jest.mock("@/lib/minio", () => ({
  MINIO_BUCKET: "nextcrm",
  minioClient: { send: jest.fn() },
}));

jest.mock("@/lib/prisma", () => ({
  prismadb: {
    crm_Opportunities: { findFirst: jest.fn(), update: jest.fn() },
    crm_AuditLog: { create: jest.fn() },
    $transaction: jest.fn(),
  },
}));

import { prismadb } from "@/lib/prisma";
import { SalesError } from "../errors";
import { createProjectFromWonDossier, visibleProjectRemark } from "../projects";
import { setDossierRemark } from "../service";

const user = { id: "admin-1", role: "admin" as const, name: "Admin" };
const findDossier = prismadb.crm_Opportunities.findFirst as jest.Mock;
const updateDossier = prismadb.crm_Opportunities.update as jest.Mock;
const transaction = prismadb.$transaction as jest.Mock;
const queryRaw = jest.fn();
const updateInTx = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  transaction.mockImplementation(async (run: (tx: unknown) => Promise<unknown>) => run({
    $queryRaw: queryRaw,
    crm_Opportunities: { update: updateInTx },
  }));
});

function writable(status = "GEWONNEN") {
  findDossier
    .mockResolvedValueOnce({ id: "d1" })
    .mockResolvedValueOnce({ id: "d1", dossier_status: status, name: "Cochez", accepted_quote_id: null });
}

describe("setDossierRemark", () => {
  it("stores the dossier remark and does not touch the project copy", async () => {
    writable();
    findDossier.mockResolvedValueOnce({ dossier_remark: null });
    await setDossierRemark(user, "d1", "  Dorpel links  ");
    expect(updateDossier).toHaveBeenCalledWith({
      where: { id: "d1" },
      data: { dossier_remark: "Dorpel links", updatedBy: "admin-1" },
    });
    expect(updateDossier.mock.calls[0][0].data).not.toHaveProperty("project_remark");
  });

  it("leaves an empty remark empty and skips a write when nothing changed", async () => {
    writable("IN_BEHANDELING");
    findDossier.mockResolvedValueOnce({ dossier_remark: null });
    await setDossierRemark(user, "d1", "   ");
    expect(updateDossier).not.toHaveBeenCalled();
  });

  it("does not save a remark on a lost dossier", async () => {
    writable("VERLOREN");
    await expect(setDossierRemark(user, "d1", "Dorpel")).rejects.toMatchObject({ code: "terminal" });
    expect(updateDossier).not.toHaveBeenCalled();
  });

  it("rejects a remark that is too long", async () => {
    writable();
    await expect(setDossierRemark(user, "d1", "x".repeat(4001))).rejects.toBeInstanceOf(SalesError);
    expect(updateDossier).not.toHaveBeenCalled();
  });
});

describe("createProjectFromWonDossier remark copy", () => {
  beforeEach(() => {
    findDossier.mockResolvedValue({ id: "d1" });
  });

  it("copies the dossier remark once, when the project number is created", async () => {
    queryRaw
      .mockResolvedValueOnce([{
        id: "d1",
        dossier_status: "GEWONNEN",
        execution_project_number: null,
        dossier_remark: "  Dorpel links  ",
      }])
      .mockResolvedValueOnce([{ counter: 3 }]);
    const created = await createProjectFromWonDossier(user, "d1");
    expect(created.created).toBe(true);
    expect(created.remark).toBe("Dorpel links");
    expect(updateInTx).toHaveBeenCalledTimes(1);
    const data = updateInTx.mock.calls[0][0].data;
    expect(data.project_remark).toBe("Dorpel links");
    expect(data.execution_project_number).toMatch(/^1\d{7}26$/);
    expect(data).not.toHaveProperty("dossier_remark");
  });

  it("stores an empty project remark when the dossier remark is empty", async () => {
    queryRaw
      .mockResolvedValueOnce([{
        id: "d1",
        dossier_status: "GEWONNEN",
        execution_project_number: null,
        dossier_remark: "   ",
      }])
      .mockResolvedValueOnce([{ counter: 4 }]);
    const created = await createProjectFromWonDossier(user, "d1");
    expect(created.remark).toBeNull();
    expect(updateInTx.mock.calls[0][0].data.project_remark).toBeNull();
  });

  it("does not copy again when the project already exists", async () => {
    queryRaw.mockResolvedValueOnce([{
      id: "d1",
      dossier_status: "GEWONNEN",
      execution_project_number: "1000000226",
      dossier_remark: "Later toegevoegd",
    }]);
    const again = await createProjectFromWonDossier(user, "d1");
    expect(again).toMatchObject({ created: false, number: "1000000226", remark: null });
    expect(updateInTx).not.toHaveBeenCalled();
  });
});

describe("visibleProjectRemark", () => {
  it("shows the dossier text when the project copy is empty", () => {
    expect(visibleProjectRemark(null, "  Dorpel links  ")).toBe("Dorpel links");
    expect(visibleProjectRemark("   ", "Dorpel links")).toBe("Dorpel links");
  });

  it("keeps a project remark that was already set", () => {
    expect(visibleProjectRemark("Eigen tekst", "Later gewijzigd")).toBe("Eigen tekst");
  });

  it("stays empty when neither side has text", () => {
    expect(visibleProjectRemark(null, "  ")).toBeNull();
    expect(visibleProjectRemark(undefined, null)).toBeNull();
  });
});
