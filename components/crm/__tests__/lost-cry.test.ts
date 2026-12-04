import { readFileSync } from "node:fs";
import { join } from "node:path";
import { LOST_CRY_MS, LOST_CRY_SRC, playLostCry } from "../lost-cry";

function gifFacts(bytes: Buffer) {
  const frames: { delayCs: number; transparent: boolean }[] = [];
  let index = 0;
  while (index < bytes.length) {
    const at = bytes.indexOf(Buffer.from([0x21, 0xf9, 0x04]), index);
    if (at < 0) break;
    const packed = bytes[at + 3] ?? 0;
    const delayCs = (bytes[at + 4] ?? 0) | ((bytes[at + 5] ?? 0) << 8);
    frames.push({ delayCs, transparent: (packed & 1) === 1 });
    index = at + 1;
  }
  return frames;
}

describe("lost cry", () => {
  it("is one transparent gif of the crying dachshund, long enough to see and not looped", () => {
    const bytes = readFileSync(join(__dirname, "../../../public/crm/lost-cry.gif"));
    expect(bytes.subarray(0, 6).toString("ascii")).toBe("GIF89a");
    expect(bytes.includes(Buffer.from("NETSCAPE"))).toBe(false);
    const frames = gifFacts(bytes);
    expect(frames.length).toBeGreaterThan(8);
    expect(frames.every((frame) => frame.transparent)).toBe(true);
    const durationMs = frames.reduce((sum, frame) => sum + frame.delayCs, 0) * 10;
    expect(durationMs).toBe(LOST_CRY_MS);
    expect(LOST_CRY_SRC).toBe("/crm/lost-cry.gif");
  });

  it("does nothing when there is no document, so a reload cannot replay it", () => {
    expect(playLostCry).not.toThrow();
    playLostCry();
  });

  it("shows the gif on the screen once, then removes it", () => {
    const img = {
      style: {} as Record<string, string>,
      alt: "keep",
      src: "",
      draggable: true,
      setAttribute: jest.fn(),
      remove: jest.fn(),
    };
    const body = { appendChild: jest.fn() };
    const previous = {
      document: global.document,
      window: global.window,
      requestAnimationFrame: global.requestAnimationFrame,
      now: performance.now,
    };
    let clock = 4_000;
    const queued: FrameRequestCallback[] = [];
    global.document = { createElement: () => img, body } as unknown as Document;
    global.window = {} as Window & typeof globalThis;
    global.requestAnimationFrame = (callback: FrameRequestCallback) => {
      queued.push(callback);
      return queued.length;
    };
    performance.now = () => clock;

    try {
      playLostCry();
      expect(body.appendChild).toHaveBeenCalledWith(img);
      expect(img.src).toBe(LOST_CRY_SRC);
      expect(img.alt).toBe("");
      expect(img.draggable).toBe(false);
      expect(img.style.position).toBe("fixed");
      expect(img.style.pointerEvents).toBe("none");
      expect(img.style.zIndex).toBe("80");
      expect(img.setAttribute).toHaveBeenCalledWith("data-lost-cry", "");
      expect(img.setAttribute).toHaveBeenCalledWith("aria-hidden", "true");
      expect(img.remove).not.toHaveBeenCalled();

      queued[0]?.(clock);
      expect(img.remove).not.toHaveBeenCalled();
      expect(img.style.opacity).toBe("1");

      const fadeAt = clock + LOST_CRY_MS * 0.9;
      queued.at(-1)?.(fadeAt);
      expect(img.remove).not.toHaveBeenCalled();
      expect(Number(img.style.opacity)).toBeLessThan(1);

      queued.at(-1)?.(clock + LOST_CRY_MS);
      expect(img.remove).toHaveBeenCalledTimes(1);
    } finally {
      global.document = previous.document;
      global.window = previous.window;
      global.requestAnimationFrame = previous.requestAnimationFrame;
      performance.now = previous.now;
    }
  });

  it("starts only after a successful change to Verloren", () => {
    const source = readFileSync(
      join(__dirname, "../../../app/[locale]/(routes)/crm/dossiers/[dossierId]/DossierPanel.tsx"),
      "utf8",
    );
    const calls = source.match(/playLostCry\(/g) ?? [];
    expect(calls).toHaveLength(1);
    expect(source).toContain('if (mode === "lost") playLostCry();');
    expect(source).toContain('if (mode === "won") playWinConfetti();');
    expect(source).not.toMatch(/useEffect\([\s\S]*playLostCry/);
  });
});
