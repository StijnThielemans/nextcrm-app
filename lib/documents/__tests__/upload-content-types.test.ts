import { canonicalUploadType, isAvatarImage, uploadExtension } from "@/lib/upload-content-types";

/** Same line documentbeheer shows when a dropped file is refused. */
function dropRejection(name: string, type: string): string | null {
  if (!canonicalUploadType(name, type)) return `${name}: Dit bestandstype is niet toegestaan.`;
  return null;
}

describe("upload content types", () => {
  it("stores HEIC and HEIF from their image types", () => {
    expect(canonicalUploadType("a.heic", "image/heic")).toEqual("image/heic");
    expect(uploadExtension("image/heic")).toBe("heic");
    expect(canonicalUploadType("a.heif", "image/heif")).toEqual("image/heif");
    expect(uploadExtension("image/heif")).toBe("heif");
    expect(canonicalUploadType("a.heic", "image/heic; charset=binary")).toBe("image/heic");
    expect(canonicalUploadType("burst.heic", "image/heic-sequence")).toBe("image/heic");
    expect(uploadExtension("image/heic-sequence")).toBe("heic");
  });

  it("sniffs a HEIC name only when the browser type is empty, octet-stream, or already HEIC", () => {
    expect(canonicalUploadType("20260112_IOS.HEIC", "")).toBe("image/heic");
    expect(canonicalUploadType("dir/a.heif", "application/octet-stream")).toBe("image/heif");
    expect(canonicalUploadType("a.heif", "image/heic")).toBe("image/heif");
    expect(canonicalUploadType("a.jpg", "")).toBeNull();
    expect(canonicalUploadType("a.pdf", "application/octet-stream")).toBeNull();
    expect(canonicalUploadType("a.heic", "text/html")).toBeNull();
    expect(canonicalUploadType("a.heic", "image/svg+xml")).toBeNull();
    expect(canonicalUploadType("a.heic", "image/jpeg")).toBe("image/jpeg");
    expect(uploadExtension("image/jpeg")).toBe("jpg");
  });

  it("accepts Excel and mail drops, including the names documentbeheer rejected", () => {
    const xlsx = "89126-WILLOCKX glas.xlsx";
    const msg = "20261103_1507h_KNELSEN_JMB-muurankers_Order_123_KnelsenJmb_.msg";
    const sheet = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    const outlook = "application/vnd.ms-outlook";
    for (const type of ["", "application/octet-stream", sheet]) {
      expect(canonicalUploadType(xlsx, type)).toBe(sheet);
      expect(dropRejection(xlsx, type)).toBeNull();
    }
    expect(uploadExtension(sheet)).toBe("xlsx");
    for (const type of ["", "application/octet-stream", outlook]) {
      expect(canonicalUploadType(msg, type)).toBe(outlook);
      expect(dropRejection(msg, type)).toBeNull();
    }
    expect(uploadExtension(outlook)).toBe("msg");
    expect(canonicalUploadType("offerte.eml", "")).toBe("message/rfc822");
    expect(canonicalUploadType("offerte.eml", "message/rfc822")).toBe("message/rfc822");
    expect(canonicalUploadType("offerte.EML", "application/octet-stream")).toBe("message/rfc822");
    expect(dropRejection("offerte.eml", "")).toBeNull();
    expect(uploadExtension("message/rfc822")).toBe("eml");
    expect(canonicalUploadType("kost.xls", "")).toBe("application/vnd.ms-excel");
    expect(canonicalUploadType("kost.XLS", "application/vnd.ms-excel")).toBe("application/vnd.ms-excel");
    expect(uploadExtension("application/vnd.ms-excel")).toBe("xls");
    expect(canonicalUploadType(xlsx, "application/vnd.ms-excel")).toBe(sheet);
    expect(canonicalUploadType("plan.pdf", "application/pdf")).toBe("application/pdf");
    expect(canonicalUploadType("brief.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document")).toBe(
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    );
    expect(canonicalUploadType("notities.txt", "text/plain")).toBe("text/plain");
    expect(canonicalUploadType(xlsx, "text/html")).toBeNull();
    expect(dropRejection(xlsx, "text/html")).toBe(`${xlsx}: Dit bestandstype is niet toegestaan.`);
    expect(canonicalUploadType("a.pdf", "application/octet-stream")).toBeNull();
  });

  it("keeps avatars to types a browser can draw", () => {
    expect(isAvatarImage("image/jpeg")).toBe(true);
    expect(isAvatarImage("image/png")).toBe(true);
    expect(isAvatarImage("image/heic")).toBe(false);
    expect(isAvatarImage("image/heif")).toBe(false);
  });
});
