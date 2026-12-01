jest.mock("@/lib/auth-server", () => ({ getSession: jest.fn() }));
jest.mock("@/lib/prisma", () => ({
  prismadb: {
    users: { findUnique: jest.fn() },
    documents: { findFirst: jest.fn() },
  },
}));
// Raw row (stored URL as written), not the client-facing mapped one.
jest.mock("@/lib/prisma-base", () => ({
  prismaBase: { documents: { findUnique: jest.fn() } },
}));
jest.mock("@/lib/documents/heic", () => {
  const actual = jest.requireActual("@/lib/documents/heic");
  return {
    ...actual,
    heicToJpeg: jest.fn(async () => Buffer.from([0xff, 0xd8, 0xff, 0xd9])),
  };
});
jest.mock("@/lib/minio", () => ({
  MINIO_BUCKET: "nextcrm",
  MINIO_PUBLIC_URL: "https://files.example",
  MINIO_ENDPOINT: "http://minio:9000",
  minioClient: { send: jest.fn() },
}));

import { NextRequest } from "next/server";
import { getSession } from "@/lib/auth-server";
import { prismadb } from "@/lib/prisma";
import { prismaBase } from "@/lib/prisma-base";
import { minioClient } from "@/lib/minio";
import { heicToJpeg } from "@/lib/documents/heic";
import { GET } from "../route";
import { signOpenToken } from "@/lib/documents/open-token";

const gs = getSession as jest.MockedFunction<typeof getSession>;
const fu = prismadb.users.findUnique as jest.MockedFunction<typeof prismadb.users.findUnique>;
const scopeCheck = prismadb.documents.findFirst as jest.MockedFunction<
  typeof prismadb.documents.findFirst
>;
const fd = prismaBase.documents.findUnique as jest.MockedFunction<
  typeof prismaBase.documents.findUnique
>;

/** Object key the route asked S3 to read (the external storage boundary). */
function fetchedKey() {
  const calls = (minioClient.send as jest.Mock).mock.calls;
  return calls.length ? calls[0][0].input.Key : undefined;
}

function storedBytes(bytes: string) {
  const buffer = Buffer.from(bytes);
  (minioClient.send as jest.Mock).mockResolvedValue({
    ContentLength: buffer.length,
    Body: {
      transformToByteArray: async () => Uint8Array.from(buffer),
      transformToWebStream: () =>
        new ReadableStream({
          start(controller) {
            controller.enqueue(buffer);
            controller.close();
          },
        }),
    },
  });
}

function call(open?: string, query?: Record<string, string>) {
  const url = new URL("http://localhost/api/documents/d1/file");
  if (open) url.searchParams.set("open", open);
  for (const [key, value] of Object.entries(query ?? {})) url.searchParams.set(key, value);
  return GET(new NextRequest(url), {
    params: Promise.resolve({ documentId: "d1" }),
  });
}

function signedIn(role = "user") {
  gs.mockResolvedValue({ user: { id: "u" } } as any);
  fu.mockResolvedValue({ id: "u", role } as any);
}

beforeEach(() => jest.clearAllMocks());

describe("GET /api/documents/[documentId]/file", () => {
  it("401 when not signed in", async () => {
    gs.mockResolvedValue(null as any);
    const res = await call();
    expect(res.status).toBe(401);
  });

  it("404 when the user may not read the document", async () => {
    signedIn("user");
    scopeCheck.mockResolvedValue(null);
    fd.mockResolvedValue({ key: "documents/a.pdf", document_file_url: "" } as any);
    const res = await call();
    expect(res.status).toBe(404);
    expect(res.headers.get("location")).toBeNull();
  });

  it("readable PDF: returns the file inline from its key", async () => {
    signedIn("user");
    scopeCheck.mockResolvedValue({ id: "d1" } as any);
    fd.mockResolvedValue({
      key: "documents/a.pdf",
      document_name: "Offerte.pdf",
      document_file_mimeType: "application/pdf",
      document_file_url: "https://files.example/nextcrm/documents/a.pdf",
    } as any);
    storedBytes("%PDF-1.4 offerte");
    const res = await call();
    expect(res.status).toBe(200);
    expect(res.headers.get("location")).toBeNull();
    expect(res.headers.get("content-type")).toBe("application/pdf");
    expect(res.headers.get("content-disposition")).toContain("inline");
    expect(res.headers.get("content-disposition")).toContain('filename="Offerte.pdf"');
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await res.text()).toBe("%PDF-1.4 offerte");
    expect(fetchedKey()).toBe("documents/a.pdf");
  });

  it("open token: a PDF is inline without a session, and Word is not an attachment", async () => {
    gs.mockResolvedValue(null as any);
    fd.mockResolvedValue({
      key: "documents/a.pdf",
      document_name: "Offerte.pdf",
      document_file_mimeType: "application/pdf",
      document_file_url: "https://files.example/nextcrm/documents/a.pdf",
    } as any);
    storedBytes("%PDF-1.4 offerte");
    const pdf = await call(signOpenToken("document", "d1"));
    expect(pdf.status).toBe(200);
    expect(pdf.headers.get("content-type")).toBe("application/pdf");
    expect(pdf.headers.get("content-disposition")?.startsWith("inline")).toBe(true);
    expect(fetchedKey()).toBe("documents/a.pdf");

    fd.mockResolvedValue({
      key: "documents/plan.docx",
      document_name: "plan.docx",
      document_file_mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      document_file_url: "https://files.example/nextcrm/documents/plan.docx",
    } as any);
    storedBytes("docx");
    const word = await call(signOpenToken("document", "d1"));
    expect(word.status).toBe(200);
    expect(word.headers.get("content-type")).toBe(
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    );
    expect(word.headers.get("content-disposition")?.startsWith("inline")).toBe(true);
    expect(word.headers.get("content-disposition")).not.toContain("attachment;");
  });

  it("open token for another file, or a bad token, still requires a login", async () => {
    gs.mockResolvedValue(null as any);
    const other = await call(signOpenToken("document", "d2"));
    expect(other.status).toBe(401);
    const attachment = await call(signOpenToken("attachment", "d1"));
    expect(attachment.status).toBe(401);
    const bogus = await call("not-a-token");
    expect(bogus.status).toBe(401);
    expect(minioClient.send).not.toHaveBeenCalled();
  });

  it("image: opens inline; a word file downloads under its name", async () => {
    signedIn("user");
    scopeCheck.mockResolvedValue({ id: "d1" } as any);
    fd.mockResolvedValue({
      key: "images/foto.png",
      document_name: "foto.png",
      document_file_mimeType: "image/png",
      document_file_url: "https://files.example/nextcrm/images/foto.png",
    } as any);
    storedBytes("png");
    const image = await call();
    expect(image.headers.get("content-type")).toBe("image/png");
    expect(image.headers.get("content-disposition")).toContain("inline");

    fd.mockResolvedValue({
      key: "documents/plan.docx",
      document_name: "plan.docx",
      document_file_mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      document_file_url: "https://files.example/nextcrm/documents/plan.docx",
    } as any);
    storedBytes("docx");
    const word = await call();
    expect(word.status).toBe(200);
    expect(word.headers.get("content-type")).toBe("application/octet-stream");
    expect(word.headers.get("content-disposition")).toContain("attachment");
    expect(word.headers.get("content-disposition")).toContain('filename="plan.docx"');
  });

  it("keeps the stored HEIC, and display=jpeg is the numbering page JPEG", async () => {
    signedIn("user");
    scopeCheck.mockResolvedValue({ id: "d1" } as any);
    fd.mockResolvedValue({
      key: "documents/site.heic",
      document_name: "20260112_IOS.HEIC",
      document_file_mimeType: "image/heic",
      document_file_url: "https://files.example/nextcrm/documents/site.heic",
    } as any);
    (heicToJpeg as jest.Mock).mockResolvedValue(Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
    storedBytes("heic-bytes");
    const raw = await call();
    expect(raw.status).toBe(200);
    expect(raw.headers.get("content-type")).toBe("application/octet-stream");
    expect(raw.headers.get("content-disposition")).toContain("attachment");
    expect(raw.headers.get("content-disposition")).toContain("20260112_IOS.HEIC");
    expect(await raw.text()).toBe("heic-bytes");
    expect(heicToJpeg).not.toHaveBeenCalled();

    storedBytes("heic-bytes");
    const shown = await call(undefined, { display: "jpeg" });
    expect(shown.status).toBe(200);
    expect(shown.headers.get("content-type")).toBe("image/jpeg");
    expect(shown.headers.get("content-disposition")).toContain("inline");
    expect(shown.headers.get("content-disposition")).toContain('filename="20260112_IOS.jpg"');
    expect(new Uint8Array(await shown.arrayBuffer())).toEqual(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]));

    (heicToJpeg as jest.Mock).mockResolvedValueOnce(null);
    storedBytes("heic-bytes");
    const failed = await call(undefined, { display: "jpeg" });
    expect(failed.status).toBe(415);
  });

  it("legacy row without key: key comes from the stored public URL", async () => {
    signedIn("user");
    scopeCheck.mockResolvedValue({ id: "d1" } as any);
    fd.mockResolvedValue({
      key: null,
      document_name: "b c.png",
      document_file_mimeType: "image/png",
      document_file_url: "https://files.example/nextcrm/images/b%20c.png",
    } as any);
    storedBytes("png");
    const res = await call();
    expect(res.status).toBe(200);
    expect(fetchedKey()).toBe("images/b c.png");
  });

  it("legacy row holding the internal MINIO_ENDPOINT URL: key derived too", async () => {
    signedIn("user");
    scopeCheck.mockResolvedValue({ id: "d1" } as any);
    fd.mockResolvedValue({
      key: null,
      document_name: "old.pdf",
      document_file_mimeType: "application/pdf",
      document_file_url: "http://minio:9000/nextcrm/documents/old.pdf",
    } as any);
    storedBytes("%PDF");
    await call();
    expect(fetchedKey()).toBe("documents/old.pdf");
  });

  it("legacy row with a foreign-host URL: no key derived, 404", async () => {
    signedIn("user");
    scopeCheck.mockResolvedValue({ id: "d1" } as any);
    fd.mockResolvedValue({
      key: null,
      document_file_url: "https://other.example/nextcrm/documents/victim.pdf",
    } as any);
    const res = await call();
    expect(res.status).toBe(404);
    expect(minioClient.send).not.toHaveBeenCalled();
  });

  it.each([
    "https://utfs.io/f/abc123-offer.pdf",
    "https://uploadthing.com/f/abc123-offer.pdf",
    "https://x1y2z3.ufs.sh/f/abc123-offer.pdf",
  ])("old UploadThing file (%s): redirects to the stored URL", async (url) => {
    signedIn("user");
    scopeCheck.mockResolvedValue({ id: "d1" } as any);
    fd.mockResolvedValue({ key: "abc123-offer.pdf", document_file_url: url } as any);
    const res = await call();
    expect([302, 307]).toContain(res.status);
    expect(res.headers.get("location")).toBe(url);
    expect(minioClient.send).not.toHaveBeenCalled();
  });

  it.each(["https://evil.example/phish", "https://utfs.io.evil.example/f/x"])(
    "any other stored host (%s): 404, no open redirect",
    async (url) => {
      signedIn("user");
      scopeCheck.mockResolvedValue({ id: "d1" } as any);
      fd.mockResolvedValue({ key: null, document_file_url: url } as any);
      const res = await call();
      expect(res.status).toBe(404);
      expect(res.headers.get("location")).toBeNull();
    },
  );

  // key and url come from the client at upload time; a document must not
  // become a way to read invoices or other objects in the same bucket.
  it.each([
    ["invoices/i1.pdf", ""],
    ["documents/../invoices/i1.pdf", ""],
    [null, "https://files.example/nextcrm/invoices/i1.pdf"],
  ])("404 for a key outside the upload folders (key=%s url=%s)", async (key, url) => {
    signedIn("admin");
    scopeCheck.mockResolvedValue({ id: "d1" } as any);
    fd.mockResolvedValue({ key, document_file_url: url } as any);
    const res = await call();
    expect(res.status).toBe(404);
    expect(minioClient.send).not.toHaveBeenCalled();
  });

});
