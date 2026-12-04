import { priceMaskRects, type PriceWord } from "../order-prices";

function word(text: string, x: number, y = 100): PriceWord {
  return { text, x, y, w: text.length * 5, h: 10 };
}

describe("order price mask", () => {
  it("covers a decimal amount on a price line and leaves a dimension alone", () => {
    const priced = priceMaskRects([word("Totaal", 10), word("1.250,00", 80)], 500, 800);
    expect(priced).toHaveLength(1);
    expect(priced[0]?.x).toBeGreaterThan(70);
    const size = priceMaskRects([word("Raam", 10), word("1200", 50), word("x", 80), word("1400", 100)], 500, 800);
    expect(size).toEqual([]);
    const count = priceMaskRects([word("Aantal", 10), word("12", 70)], 500, 800);
    expect(count).toEqual([]);
  });

  it("covers the amount next to a currency sign", () => {
    const rects = priceMaskRects([word("€", 10), word("12,50", 30)], 500, 800);
    expect(rects).toHaveLength(1);
    expect(rects[0]?.x).toBeGreaterThan(20);
  });
});
