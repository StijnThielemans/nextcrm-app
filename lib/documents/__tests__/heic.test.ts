import { heicToJpeg, isHeicDocument, jpegFileName, looksLikeHeic } from "@/lib/documents/heic";

function ftyp(brand: string): Uint8Array {
  const body = Buffer.concat([Buffer.from("ftyp"), Buffer.from(brand), Buffer.alloc(4)]);
  const size = Buffer.alloc(4);
  size.writeUInt32BE(body.length + 4, 0);
  return Buffer.concat([size, body]);
}

describe("heic display conversion", () => {
  it("recognises an iPhone major brand and leaves AVIF alone", () => {
    expect(looksLikeHeic(ftyp("heic"))).toBe(true);
    expect(looksLikeHeic(ftyp("HEIC"))).toBe(true);
    expect(looksLikeHeic(ftyp("mif1"))).toBe(true);
    expect(looksLikeHeic(ftyp("avif"))).toBe(false);
    expect(looksLikeHeic(Uint8Array.from([0xff, 0xd8, 0xff]))).toBe(false);
    expect(isHeicDocument("20260112_IOS.HEIC", "")).toBe(true);
    expect(isHeicDocument("foto.jpg", "image/heif")).toBe(true);
    expect(isHeicDocument("foto.jpg", "image/jpeg")).toBe(false);
    expect(jpegFileName("20260112_IOS.heic")).toBe("20260112_IOS.jpg");
    expect(jpegFileName("foto.HEIF")).toBe("foto.jpg");
  });

  it("does not turn a non-HEIC buffer into a JPEG", async () => {
    const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xd9]);
    await expect(heicToJpeg(jpeg)).resolves.toBeNull();
    await expect(heicToJpeg(ftyp("heic"))).resolves.toBeNull();
    await expect(heicToJpeg(ftyp("avif"))).resolves.toBeNull();
  });
});
