/**
 * The documentbeheer drop posts the file here. Excel and mail must be stored
 * under their own extension. Other types stay as they were.
 */
jest.mock("@/lib/auth-server", () => ({
  getSession: jest.fn().mockResolvedValue({ user: { id: "u1" } }),
}));
jest.mock("@/lib/minio", () => ({
  MINIO_BUCKET: "nextcrm",
  minioClient: { send: jest.fn().mockResolvedValue({}) },
}));

import { NextRequest } from "next/server";
import { minioClient } from "@/lib/minio";
import { POST } from "../route";

const send = minioClient.send as jest.Mock;

function upload(name: string, bytes: string, type = "") {
  const form = new FormData();
  form.set("file", new File([bytes], name, { type }));
  return POST(
    new NextRequest("http://localhost:3000/api/upload/document", {
      method: "POST",
      body: form,
    }),
  );
}

beforeEach(() => {
  send.mockClear();
});

describe("POST /api/upload/document", () => {
  it("stores a dropped xlsx under the spreadsheet type", async () => {
    const res = await upload("89126-WILLOCKX glas.xlsx", "PK\u0003\u0004");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.mimeType).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    expect(body.fileName).toBe("89126-WILLOCKX glas.xlsx");
    expect(body.key).toMatch(/^documents\/[0-9a-f-]{36}\.xlsx$/);
    expect(JSON.stringify(body)).not.toContain("Dit bestandstype is niet toegestaan");
    expect(send.mock.calls[0][0].input).toMatchObject({
      ContentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      Key: body.key,
    });
  });

  it("stores a dropped eml as message/rfc822", async () => {
    const res = await upload(
      "offerte.eml",
      "From: a@example.com\r\nSubject: Offerte\r\n\r\nTekst\r\n",
      "message/rfc822",
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.mimeType).toBe("message/rfc822");
    expect(body.fileName).toBe("offerte.eml");
    expect(body.key).toMatch(/\.eml$/);
    expect(send.mock.calls[0][0].input.ContentType).toBe("message/rfc822");
  });

  it("stores an Outlook msg when the browser type is octet-stream", async () => {
    const name = "20261103_1507h_KNELSEN_JMB-muurankers_Order_123_KnelsenJmb_.msg";
    const res = await upload(name, "msg-bytes", "application/octet-stream");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.mimeType).toBe("application/vnd.ms-outlook");
    expect(body.fileName).toBe(name);
    expect(body.key).toMatch(/\.msg$/);
  });

  it("still stores a pdf and still refuses html", async () => {
    const pdf = await upload("plan.pdf", "%PDF-1.4", "application/pdf");
    expect(pdf.status).toBe(200);
    expect((await pdf.json()).mimeType).toBe("application/pdf");

    const html = await upload("pagina.html", "<html></html>", "text/html");
    expect(html.status).toBe(400);
    expect(send).toHaveBeenCalledTimes(1);
  });
});
