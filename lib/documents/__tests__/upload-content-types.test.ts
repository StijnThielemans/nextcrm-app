import { canonicalUploadType, isAvatarImage, uploadExtension } from "@/lib/upload-content-types";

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

  it("keeps avatars to types a browser can draw", () => {
    expect(isAvatarImage("image/jpeg")).toBe(true);
    expect(isAvatarImage("image/png")).toBe(true);
    expect(isAvatarImage("image/heic")).toBe(false);
    expect(isAvatarImage("image/heif")).toBe(false);
  });
});
