import { paneSheetSize } from "../pane-sheet";

describe("grondplan pane", () => {
  it("fills a wide pane and keeps the whole plan visible", () => {
    const fitted = paneSheetSize(900, 700, 1.4, 1);
    expect(fitted.width).toBeCloseTo(868);
    expect(fitted.height).toBeCloseTo(868 / 1.4);
    expect(fitted.height).toBeLessThanOrEqual(700 - 32 + 0.01);
  });

  it("fills the height of a tall plan without leaving it as a sliver", () => {
    const fitted = paneSheetSize(900, 700, 0.7, 1);
    expect(fitted.height).toBeCloseTo(668);
    expect(fitted.width).toBeCloseTo(668 * 0.7);
  });

  it("zooms in and out from that fitted size", () => {
    const fitted = paneSheetSize(900, 700, 1.4, 1);
    const closer = paneSheetSize(900, 700, 1.4, 2);
    const farther = paneSheetSize(900, 700, 1.4, 0.5);
    expect(closer.width).toBeCloseTo(fitted.width * 2);
    expect(farther.width).toBeCloseTo(fitted.width * 0.5);
  });

  it("does not collapse to a pixel before the pane is measured", () => {
    const waiting = paneSheetSize(0, 0, null, 1);
    expect(waiting.width).toBeGreaterThanOrEqual(1);
    expect(waiting.height).toBeGreaterThanOrEqual(1);
  });
});
