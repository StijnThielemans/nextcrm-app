/**
 * Documentbeheer drops a file, then uploadDocumentFile refuses unknown types
 * with "Dit bestandstype is niet toegestaan." Excel and mail must pass that
 * check and be sent on to storage.
 */
import { uploadDocumentFile } from "../upload-pdf";

const sheet = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

function dropped(name: string, bytes: string, type = ""): File {
  return new File([bytes], name, { type });
}

beforeEach(() => {
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      key: "documents/11111111-1111-4111-8111-111111111111.xlsx",
      size: 4,
      mimeType: sheet,
      fileName: "89126-WILLOCKX glas.xlsx",
    }),
  }) as unknown as typeof fetch;
});

describe("documentbeheer drop", () => {
  it("stores a dropped xlsx and eml instead of refusing the type", async () => {
    const xlsx = await uploadDocumentFile(dropped("89126-WILLOCKX glas.xlsx", "PK\u0003\u0004"));
    const eml = await uploadDocumentFile(
      dropped("offerte.eml", "From: a@example.com\r\nSubject: Offerte\r\n\r\nTekst\r\n", "message/rfc822"),
    );

    expect(xlsx).not.toHaveProperty("error");
    expect(eml).not.toHaveProperty("error");
    expect(global.fetch).toHaveBeenCalledTimes(2);
    const calls = (global.fetch as jest.Mock).mock.calls;
    expect(calls[0][0]).toBe("/api/upload/document");
    expect(calls[1][0]).toBe("/api/upload/document");
  });

  it("stores an xlsx whose browser type is empty or octet-stream", async () => {
    const empty = await uploadDocumentFile(dropped("89126-WILLOCKX glas.xlsx", "PK\u0003\u0004", ""));
    const octet = await uploadDocumentFile(
      dropped("89126-WILLOCKX glas.xlsx", "PK\u0003\u0004", "application/octet-stream"),
    );
    expect(empty).not.toHaveProperty("error", "Dit bestandstype is niet toegestaan.");
    expect(octet).not.toHaveProperty("error", "Dit bestandstype is niet toegestaan.");
    expect("error" in empty).toBe(false);
    expect("error" in octet).toBe(false);
  });

  it("stores a dropped msg with the name Outlook gave it", async () => {
    const name = "20261103_1507h_KNELSEN_JMB-muurankers_Order_123_KnelsenJmb_.msg";
    const stored = await uploadDocumentFile(dropped(name, "msg", "application/octet-stream"));
    expect(stored).not.toEqual({ error: "Dit bestandstype is niet toegestaan." });
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it("still refuses a type documentbeheer does not store", async () => {
    const stored = await uploadDocumentFile(dropped("pagina.html", "<html></html>", "text/html"));
    expect(stored).toEqual({ error: "Dit bestandstype is niet toegestaan." });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("still stores a pdf", async () => {
    const stored = await uploadDocumentFile(dropped("plan.pdf", "%PDF-1.4", "application/pdf"));
    expect(stored).not.toHaveProperty("error");
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });
});
