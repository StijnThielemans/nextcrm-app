import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

(global as unknown as { React: typeof React }).React = React;

import { PhotoNumberBadges } from "@/app/[locale]/(routes)/projectleiding/werffotos/PhotoWithNumbers";
import { PlanNumberMark, dossierPaintRadius, dossierPlanMarkSize } from "@/lib/projectleiding/dossier-number-mark";
import { photoBadgeSize } from "@/lib/projectleiding/werffoto-numbering";

/** The mark on situering, detail and gevel was a size-6 circle with 10px type. */
const PREVIOUS_PLAN = { width: 24, height: 24, fontSize: 10 };

/** Painted PDF numbers used radius Math.max(11, Math.min(16, 10 + length)). */
function previousPaintRadius(number: string): number {
  return Math.max(11, Math.min(16, 10 + number.length));
}

const NUMBERS = ["1", "0.1", "0.12", "10.12", "2.10"];

function styleOf(html: string, testId: string) {
  const at = html.indexOf(`data-testid="${testId}"`);
  const open = html.lastIndexOf("<", at);
  const element = html.slice(open, html.indexOf(">", at));
  const style = /style="([^"]*)"/.exec(element)?.[1] ?? "";
  const px = (name: string) => Number(new RegExp(`${name}:(\\d+(?:\\.\\d+)?)px`).exec(style)?.[1]);
  return { width: px("width"), height: px("height"), fontSize: px("font-size") };
}

describe("dossier window numbers", () => {
  it("draws situering, detail and gevel numbers smaller than the 24px circle", () => {
    for (const number of NUMBERS) {
      const size = dossierPlanMarkSize(number);
      expect(size.width).toBeLessThan(PREVIOUS_PLAN.width);
      expect(size.height).toBeLessThan(PREVIOUS_PLAN.height);
      expect(size.height).toBeLessThanOrEqual(PREVIOUS_PLAN.height / 2);
      expect(size.fontSize).toBeLessThan(PREVIOUS_PLAN.fontSize);
      const html = renderToStaticMarkup(React.createElement(PlanNumberMark, { number, x: 0.4, y: 0.5, active: number === "0.1" }));
      expect(styleOf(html, "plan-number")).toEqual(size);
      expect(html).toContain(number);
    }
  });

  it("draws the werffoto number smaller than the numbering-editor badge", () => {
    for (const number of NUMBERS) {
      const before = photoBadgeSize(number);
      const after = photoBadgeSize(number, "dossier");
      expect(before).toEqual(photoBadgeSize(number, "editor"));
      expect(after.width).toBeLessThan(before.width);
      expect(after.height).toBeLessThan(before.height);
      expect(after.height).toBeLessThanOrEqual(before.height / 2);
      expect(after.fontSize).toBeLessThan(before.fontSize);
      const marks = [{ number, x: 40, y: 30 }];
      const box = { naturalWidth: 200, naturalHeight: 120, displayWidth: 200, displayHeight: 120 };
      const dossier = renderToStaticMarkup(React.createElement(PhotoNumberBadges, { ...box, marks, preset: "dossier" }));
      const editor = renderToStaticMarkup(React.createElement(PhotoNumberBadges, { ...box, marks }));
      const shown = styleOf(dossier, "photo-number");
      const kept = styleOf(editor, "photo-number");
      expect(shown).toEqual(after);
      expect(kept).toEqual(before);
      expect(shown.width).toBeLessThan(kept.width);
      expect(shown.height).toBeLessThan(kept.height);
      expect(shown.fontSize).toBeLessThan(kept.fontSize);
    }
  });

  it("keeps the numbering editor badge at its current size", () => {
    expect(photoBadgeSize("0.1")).toEqual({ width: 37, height: 22, fontSize: 12 });
    expect(photoBadgeSize("10.12")).toEqual({ width: 52, height: 22, fontSize: 10 });
  });

  it("paints a smaller number on the dossier photo than the old 11px radius", () => {
    for (const number of NUMBERS) {
      const radius = dossierPaintRadius(number);
      expect(radius).toBeLessThan(previousPaintRadius(number));
      expect(radius).toBeLessThan(11);
    }
  });
});
