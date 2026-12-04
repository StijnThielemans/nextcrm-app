import { inflateRawSync } from "node:zlib";
import { detectOpening, openingFromMask, type Raster } from "../opening-detect";
import { photoAssetName, photoProjectArchive, werffotoArchiveTarget } from "../werffoto-archive";
import { numberedPdfName, pdfProjectLabel, photoPageBox } from "../werffoto-pdf";

function paint(width: number, height: number, colour: (x: number, y: number) => [number, number, number]): Raster {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [r, g, b] = colour(x, y);
      const offset = (y * width + x) * 4;
      data[offset] = r;
      data[offset + 1] = g;
      data[offset + 2] = b;
      data[offset + 3] = 255;
    }
  }
  return { width, height, data };
}

function near(points: [number, number][] | null, expected: [number, number][], slack: number) {
  expect(points).toHaveLength(4);
  for (const corner of expected) {
    expect(points?.some(([x, y]) => Math.abs(x - corner[0]) <= slack && Math.abs(y - corner[1]) <= slack)).toBe(true);
  }
}

describe("opening from one click", () => {
  it("finds the four corners of a dark opening", () => {
    const raster = paint(220, 160, (x, y) => (
      x >= 40 && x <= 160 && y >= 30 && y <= 120 ? [18, 22, 28] : [236, 236, 232]
    ));
    near(detectOpening(raster, 100, 75), [[40, 30], [160, 30], [160, 120], [40, 120]], 3);
  });

  it("stays inside a closed frame when the glass matches the wall", () => {
    const raster = paint(220, 160, (x, y) => {
      const frame = x >= 50 && x <= 150 && y >= 40 && y <= 110
        && (x <= 54 || x >= 146 || y <= 44 || y >= 106);
      return frame ? [12, 12, 12] : [240, 240, 240];
    });
    near(detectOpening(raster, 100, 75), [[54, 44], [146, 44], [146, 106], [54, 106]], 6);
  });

  it("returns nothing on a flat wall or a click outside the opening", () => {
    const flat = paint(80, 80, () => [180, 180, 180]);
    expect(detectOpening(flat, 40, 40)).toBeNull();
    const raster = paint(220, 160, (x, y) => (
      x >= 40 && x <= 160 && y >= 30 && y <= 120 ? [18, 22, 28] : [236, 236, 232]
    ));
    expect(detectOpening(raster, 10, 10)).toBeNull();
  });
});

describe("opening from a segmentation mask", () => {
  it("uses the box of the mask when the click is inside", () => {
    const width = 220;
    const height = 160;
    const mask = new Uint8Array(width * height);
    for (let y = 30; y <= 120; y += 1) {
      for (let x = 40; x <= 160; x += 1) mask[y * width + x] = 1;
    }
    near(openingFromMask(mask, width, height, 100, 75), [[40, 30], [160, 30], [160, 120], [40, 120]], 0);
    expect(openingFromMask(mask, width, height, 10, 10)).toBeNull();
  });
});

describe("fotoproject en pdf-naam", () => {
  it("uses the desktop project file name and the calculatie project label", () => {
    expect(photoAssetName(1, "Voor.jpg")).toBe("assets/photo_0001.jpg");
    expect(pdfProjectLabel("Nieuwbouw_Project - Van Aerschot")).toBe("Van Aerschot");
    expect(numberedPdfName("Nieuwbouw_Project - Van Aerschot", "26-001")).toBe("Fotos genummerd-Van Aerschot.pdf");
    expect(numberedPdfName("", "26-001")).toBe("Fotos genummerd-26-001.pdf");
  });

  it("fits a landscape photo on the same page as the desktop export", () => {
    const box = photoPageBox(1000, 500);
    expect(box.pw).toBe(842);
    expect(box.ph).toBe(595);
    expect(box.margin).toBe(22);
    expect(box.scale).toBeCloseTo(0.798);
    expect(box.dw).toBeCloseTo(798);
    expect(box.dh).toBeCloseTo(399);
    expect(box.ox).toBeCloseTo(22);
    expect(box.oy).toBeCloseTo(100);
  });

  it("stores project.json and the photo bytes in the zip", () => {
    const zip = photoProjectArchive({
      floorCode: "0",
      nextNumber: "0.2",
      photos: [{
        name: "werf.jpg",
        bytes: Buffer.from("foto"),
        annotations: [],
      }],
    });
    const nameLen = zip.readUInt16LE(26);
    const name = zip.subarray(30, 30 + nameLen).toString("utf8");
    const compressed = zip.readUInt32LE(18);
    const json = inflateRawSync(zip.subarray(30 + nameLen, 30 + nameLen + compressed)).toString("utf8");
    expect(name).toBe("project.json");
    expect(werffotoArchiveTarget("offerte")).toMatchObject({
      fileName: "Thielemans_RaamStudio_Offerte.tc-foto",
      category: "FOTOS_OFFERTE",
    });
    expect(werffotoArchiveTarget("projectleiding")).toMatchObject({
      fileName: "Thielemans_RaamStudio_Projectleiding.tc-foto",
      category: "FOTOS_PROJECTLEIDING",
    });
    expect(werffotoArchiveTarget("offerte").fileName).not.toBe(werffotoArchiveTarget("projectleiding").fileName);
    expect(JSON.parse(json)).toMatchObject({
      format: "thielemans-raamstudio-photo-project",
      floor_code: "0",
      next_number: "0.2",
      photos: [{ name: "werf.jpg", asset: "assets/photo_0001.jpg", annotations: [] }],
    });
  });
});
