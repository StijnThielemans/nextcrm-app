import { canonicalUploadType } from "@/lib/upload-content-types";
import { isHeicDocument, jpegFileName, looksLikeHeic } from "../heic";

describe("HEIC uploads and display", () => {
  it("accepts a .HEIC file when the browser sends no type", () => {
    expect(canonicalUploadType("20260112_IOS.HEIC", "")).toBe("image/heic");
    expect(canonicalUploadType("foto.heif", "application/octet-stream")).toBe("image/heif");
    expect(canonicalUploadType("foto.heic", "image/heic")).toBe("image/heic");
    expect(canonicalUploadType("plan.pdf", "")).toBeNull();
    expect(canonicalUploadType("page.html", "text/html")).toBeNull();
  });

  it("treats an iPhone file as a photo the browser should see as JPEG", () => {
    expect(isHeicDocument("20260112_IOS.HEIC", "application/octet-stream")).toBe(true);
    expect(isHeicDocument("foto.jpg", "image/jpeg")).toBe(false);
    expect(jpegFileName("20260112_IOS.HEIC")).toBe("20260112_IOS.jpg");
    const bytes = Buffer.alloc(24);
    bytes.write("ftypheic", 4, "ascii");
    bytes.writeUInt32BE(24, 0);
    expect(looksLikeHeic(bytes)).toBe(true);
    expect(looksLikeHeic(Buffer.from("not an image"))).toBe(false);
  });
});
