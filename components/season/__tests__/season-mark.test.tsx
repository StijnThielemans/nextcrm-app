import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import en from "@/locales/en.json";
import fr from "@/locales/fr.json";
import nl from "@/locales/nl.json";

import { SeasonBand, SeasonMark } from "../SeasonMark";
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
      winterLine: "Een rustige winter",
      springLine: "De lente is er",
      summerLine: "Een warme zomer",
      autumnLine: "De herfst is er",
    };
    return copy[key] ?? key;
  },
}));

function markup(season: Season, showGreeting = true) {
  return renderToStaticMarkup(<SeasonMark season={season} showGreeting={showGreeting} />);
}

describe("seizoensband onderaan", () => {
  it("zet per seizoen een stille regel, zonder animatie", () => {
    const lines: Record<Season, string> = {
      christmas: "Fijne feestdagen",
      winter: "Een rustige winter",
      spring: "De lente is er",
      summer: "Een warme zomer",
      autumn: "De herfst is er",
    };
    for (const season of Object.keys(lines) as Season[]) {
      const html = renderToStaticMarkup(<SeasonBand season={season} />);
      expect(html).toContain(`data-season-band="${season}"`);
      expect(html).toContain(lines[season]);
      expect(html).not.toMatch(/animate|blink|<animate/i);
      expect(html).not.toContain("tilo-logo");
    }
  });
});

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
    expect(nl.Season.winterLine).toBe("Een rustige winter");
    expect(nl.Season.springLine).toBe("De lente is er");
    expect(nl.Season.summerLine).toBe("Een warme zomer");
    expect(nl.Season.autumnLine).toBe("De herfst is er");
    expect(fr.Season.winterLine).toBe("Un hiver calme");
    expect(fr.Season.springLine).toBe("Le printemps est là");
    expect(fr.Season.summerLine).toBe("Un été doux");
    expect(fr.Season.autumnLine).toBe("L'automne est là");
    expect(en.Season.winterLine).toBe("A quiet winter");
    expect(en.Season.springLine).toBe("Spring is here");
    expect(en.Season.summerLine).toBe("A warm summer");
    expect(en.Season.autumnLine).toBe("Autumn is here");

    for (const copy of [nl.Season, fr.Season, en.Season]) {
      for (const value of Object.values(copy)) {
        expect(value).not.toMatch(/tilo/i);
      }
    }
  });
});
