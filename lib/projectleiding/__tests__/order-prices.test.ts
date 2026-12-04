import { priceMaskRects } from "../order-prices";

describe("price mask rects", () => {
  it("covers an amount on a priced line and leaves a dimension alone", () => {
    const rects = priceMaskRects([
      { text: "Breedte", x: 40, y: 700, w: 50, h: 10 },
      { text: "1200", x: 100, y: 700, w: 30, h: 10 },
      { text: "Totaal", x: 40, y: 680, w: 40, h: 10 },
      { text: "1.250,00", x: 120, y: 680, w: 50, h: 10 },
      { text: "EUR", x: 180, y: 680, w: 24, h: 10 },
      { text: "2,40", x: 40, y: 640, w: 24, h: 10 },
      { text: "m", x: 70, y: 640, w: 10, h: 10 },
      { text: "Prijs", x: 40, y: 600, w: 30, h: 10 },
      { text: "€1.250,00", x: 90, y: 600, w: 60, h: 10 },
      { text: "€", x: 40, y: 560, w: 10, h: 10 },
      { text: "12,50", x: 60, y: 560, w: 30, h: 10 },
      { text: "Aantal", x: 40, y: 520, w: 40, h: 10 },
      { text: "12", x: 90, y: 520, w: 16, h: 10 },
    ], 595, 842);
    expect(rects).toHaveLength(3);
    expect(rects[0]?.x).toBeLessThanOrEqual(120);
    expect((rects[0]?.x ?? 0) + (rects[0]?.w ?? 0)).toBeGreaterThan(120);
    expect(rects.some((rect) => rect.x <= 100 && rect.x + rect.w >= 110 && rect.y > 690)).toBe(false);
  });
});
