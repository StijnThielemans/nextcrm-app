import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import en from "@/locales/en.json";
import fr from "@/locales/fr.json";
import nl from "@/locales/nl.json";

import { SeasonMark } from "../SeasonMark";
import type { Season } from "@/lib/season/season";

(global as unknown as { React: typeof React }).React = React;

jest.mock("next-intl", () => ({
  useTranslations: () => (key: string) => {
    const copy: Record<string, string> = {
      christmasGreeting: "Fijne feestdagen",
      christmasLabel: "Kerst",
      winterLabel: "Winter",
      springLabel: "Lente",
      summerLabel: "Zomer",
      autumnLabel: "Herfst",
    };
    return copy[key] ?? key;
  },
}));

function markup(season: Season, showGreeting = true) {
  return renderToStaticMarkup(<SeasonMark season={season} showGreeting={showGreeting} />);
}

describe("seizoensmotief", () => {
  it("zet naast kerst een stille groet en geen animatie", () => {
    const html = markup("christmas");
    expect(html).toContain("Fijne feestdagen");
    expect(html).toContain('data-season-mark="christmas"');
    expect(html).toContain('data-season-icon="christmas"');
    expect(html).not.toContain("tilo-logo");
    expect(html).not.toMatch(/animate|blink|<animate/i);
  });

  it("laat de groet weg buiten kerst en bij een smalle zijbalk", () => {
    for (const season of ["winter", "spring", "summer", "autumn"] as const) {
      const html = markup(season);
      expect(html).not.toContain("Fijne feestdagen");
      expect(html).toContain(`data-season-icon="${season}"`);
    }
    expect(markup("spring")).toContain('aria-label="Lente"');
    expect(markup("summer")).toContain('aria-label="Zomer"');
    expect(markup("autumn")).toContain('aria-label="Herfst"');
    expect(markup("winter")).toContain('aria-label="Winter"');
    expect(markup("christmas", false)).not.toContain("Fijne feestdagen");
    expect(markup("christmas", false)).toContain('aria-label="Kerst"');
  });

  it("houdt de groet in het Nederlands, Frans en Engels, zonder de merknaam te vertalen", () => {
    expect(nl.Season.christmasGreeting).toBe("Fijne feestdagen");
    expect(fr.Season.christmasGreeting).toBe("Joyeuses fêtes");
    expect(en.Season.christmasGreeting).toBe("Happy holidays");
    expect(nl.Season.springLabel).toBe("Lente");
    expect(fr.Season.springLabel).toBe("Printemps");
    expect(en.Season.summerLabel).toBe("Summer");
    expect(nl.Season.autumnLabel).toBe("Herfst");
    expect(fr.Season.autumnLabel).toBe("Automne");
    expect(en.Season.winterLabel).toBe("Winter");

    for (const copy of [nl.Season, fr.Season, en.Season]) {
      for (const value of Object.values(copy)) {
        expect(value).not.toMatch(/tilo/i);
      }
    }
  });
});
