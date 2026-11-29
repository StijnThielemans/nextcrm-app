jest.mock("@/inngest/client", () => ({ inngest: { send: jest.fn() } }));

jest.mock("@/lib/minio", () => ({
  MINIO_BUCKET: "nextcrm",
  minioClient: { send: jest.fn() },
}));

jest.mock("@/lib/prisma", () => ({
  prismadb: {
    crm_OfferteboxItems: { findUnique: jest.fn(), update: jest.fn() },
    crm_Opportunities: { findFirst: jest.fn(), update: jest.fn() },
    users: { findMany: jest.fn() },
    $transaction: jest.fn(),
  },
}));

import { prismadb } from "@/lib/prisma";
import { SalesError } from "../errors";
import { assignOfferteboxSeller, linkOfferteboxDossier } from "../offertebox";
import { createProjectFromWonDossier } from "../projects";

const user = { id: "u", role: "user" as const, name: "Haegeman Robbe" };
const findItem = prismadb.crm_OfferteboxItems.findUnique as jest.Mock;
const findDossier = prismadb.crm_Opportunities.findFirst as jest.Mock;
const updateItem = prismadb.crm_OfferteboxItems.update as jest.Mock;
const transaction = prismadb.$transaction as jest.Mock;

beforeEach(() => jest.clearAllMocks());

describe("offertebox writes stay behind the dossier", () => {
  it("does not change the mail when the linked dossier cannot be written", async () => {
    findItem.mockResolvedValue({ id: "mail", dossier_id: "dossier" });
    findDossier.mockResolvedValue(null);
    await expect(assignOfferteboxSeller(user, "mail", "Saerens Evi")).rejects.toMatchObject({ code: "forbidden" });
    expect(updateItem).not.toHaveBeenCalled();
    expect(transaction).not.toHaveBeenCalled();
  });

  it("does not link a mail onto a dossier the user cannot write", async () => {
    findItem.mockResolvedValue({ id: "mail", dossier_id: null });
    findDossier.mockResolvedValueOnce({ id: "dossier", seller_name: "Saerens Evi" }).mockResolvedValueOnce(null);
    await expect(linkOfferteboxDossier(user, "mail", "dossier")).rejects.toBeInstanceOf(SalesError);
    expect(updateItem).not.toHaveBeenCalled();
  });
});

describe("createProjectFromWonDossier", () => {
  it("does not number a dossier the user cannot write", async () => {
    findDossier.mockResolvedValue(null);
    await expect(createProjectFromWonDossier(user, "dossier")).rejects.toMatchObject({ code: "forbidden" });
    expect(transaction).not.toHaveBeenCalled();
  });
});
