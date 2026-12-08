import type { CSSProperties } from "react";

/**
 * Number on situering, detail and gevel/snede.
 * The previous mark was a 24px circle with 10px type and covered the window.
 */
export function dossierPlanMarkSize(number: string): { width: number; height: number; fontSize: number } {
  const text = number.trim() || "0";
  const fontSize = 7;
  const height = 11;
  const width = Math.min(22, Math.max(height, Math.ceil(text.length * 4 + 4)));
  return { width, height, fontSize };
}

/** Circle radius when the same number is painted onto a dossier photo for the PDF. The old radius was 11–16. */
export function dossierPaintRadius(number: string): number {
  const length = Math.max(1, number.trim().length);
  return Math.max(5, Math.min(7, 4 + Math.ceil(length * 0.4)));
}

export function PlanNumberMark({
  number,
  x,
  y,
  active,
}: {
  number: string;
  x: number;
  y: number;
  active: boolean;
}) {
  const size = dossierPlanMarkSize(number);
  const style: CSSProperties = {
    left: `${x * 100}%`,
    top: `${y * 100}%`,
    width: size.width,
    height: size.height,
    fontSize: size.fontSize,
  };
  return (
    <span
      data-testid="plan-number"
      data-number={number}
      className={`pointer-events-none absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center overflow-hidden rounded-full border border-[#f23d36] bg-white font-bold leading-none text-[#f23d36] ${active ? "outline outline-1 outline-[#f23d36]/40" : ""}`}
      style={style}
    >
      {number}
    </span>
  );
}
