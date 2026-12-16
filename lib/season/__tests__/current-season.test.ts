import { readFileSync } from "node:fs";
import { join } from "node:path";

import * as nextServer from "next/server";

describe("huidig seizoen", () => {
  it("gebruikt connection en roept io niet aan", () => {
    const source = readFileSync(join(__dirname, "../current-season.ts"), "utf8");
    expect(source).toContain("connection");
    expect(source).not.toMatch(/\bio\s*\(/);
    expect(typeof nextServer.connection).toBe("function");
    expect("io" in nextServer && typeof (nextServer as { io?: unknown }).io === "function").toBe(false);
  });

  it("gooit niet omdat io geen functie is", async () => {
    const { currentSeason } = await import("../current-season");
    try {
      await currentSeason();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      expect(message).not.toMatch(/io is not a function/);
      return;
    }
  });
});
