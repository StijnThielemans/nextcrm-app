import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

(global as unknown as { React: typeof React }).React = React;

import { SidebarProvider } from "@/components/ui/sidebar";
import nl from "@/locales/nl.json";
import { partnerNavItems } from "@/lib/partner-routes";
import { NavMain } from "../nav-main";
import { buildSidebarNavItems } from "../sidebar-nav";

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ href, children, ...rest }: { href: string; children?: React.ReactNode }) =>
    React.createElement("a", { href, ...rest }, children),
}));

jest.mock("next/navigation", () => ({
  usePathname: () => "/nl/uren",
}));

const dict = {
  ...nl.ModuleMenu,
  crm: { ...nl.ModuleMenu.crm, dashboard: nl.ModuleMenu.dashboard },
};

function staffItems(role: string | null = "admin") {
  return buildSidebarNavItems({
    dict,
    role,
    pluginNav: [{ title: "Voorbeeldplug-in", url: "/p/demo/start" }],
  });
}

function urlsOf(items: ReturnType<typeof buildSidebarNavItems>) {
  return items.flatMap((item) => (item.items ? item.items.map((sub) => sub.url) : item.url ? [item.url] : []));
}

describe("TILO navigatiebalk", () => {
  it("zet Stijns volgorde, met Warehouse boven Facturatie, en schrapt geen item of route", () => {
    const items = staffItems("admin");
    expect(items.map((item) => item.title)).toEqual([
      "Verkoop",
      "Projectleiding",
      "Dienst na verkoop",
      "Planning",
      "Warehouse",
      "Facturatie",
      "Uren",
      "Broodjes",
      "E-mails",
      "Documenten",
      "Plug-ins",
      "Beheer",
    ]);
    expect(urlsOf(items)).toEqual([
      "/crm/dashboard",
      "/crm/accounts",
      "/crm/dossiers",
      "/crm/offertes",
      "/crm/offertebox",
      "/projectleiding/dashboard",
      "/projectleiding/projectbox",
      "/projectleiding/projecten",
      "/dienst-na-verkoop",
      "/dienst-na-verkoop/kaart",
      "/dienst-na-verkoop/dossiers",
      "/dienst-na-verkoop/wachtlijst",
      "/planning/binnendienst",
      "/planning/buitendienst",
      "/planning/dienst-na-verkoop",
      "/warehouse",
      "/warehouse/bestellingen",
      "/warehouse/pakbonnen",
      "/facturatie",
      "/facturatie/aanmaken",
      "/facturatie/afdrukken",
      "/facturatie/historie",
      "/facturatie/openstaand",
      "/facturatie/ouderdom",
      "/uren",
      "/broodjes",
      "/emails",
      "/documents",
      "/p/demo/start",
      "/admin",
    ]);

    const verkoper = buildSidebarNavItems({ dict, role: "user" });
    expect(verkoper.map((item) => item.title)).toEqual([
      "Verkoop",
      "Projectleiding",
      "Dienst na verkoop",
      "Planning",
      "Warehouse",
      "Facturatie",
      "Uren",
      "Broodjes",
      "E-mails",
      "Documenten",
    ]);
  });

  it("toont elke submap open op een pagina die geen van die mappen opent, zonder inklapknop", () => {
    const items = staffItems("admin");
    const markup = renderToStaticMarkup(
      <SidebarProvider>
        <NavMain items={items} dict={dict} />
      </SidebarProvider>,
    );

    const groups = items.filter((item) => item.items && item.items.length > 0);
    expect(markup.match(/data-nav-group="open"/g)?.length).toBe(groups.length);
    for (const group of groups) {
      for (const sub of group.items ?? []) {
        expect(markup).toContain(`href="${sub.url}"`);
      }
    }
    expect(markup).toContain('href="/broodjes"');
    expect(markup.match(/<ul data-sidebar="menu-sub"/g)?.length).toBe(groups.length);
    expect(markup).not.toMatch(/<ul data-sidebar="menu-sub"[^>]*\shidden/);
    expect(markup).not.toContain("aria-expanded");
    expect(markup).not.toContain("<button");

    const titles = items.map((item) => item.title);
    let cursor = -1;
    for (const title of titles) {
      const at = markup.indexOf(`>${title}<`);
      expect(at).toBeGreaterThan(cursor);
      cursor = at;
    }
  });

  it("laat een partner Broodjes en de andere modules niet zien", () => {
    const visible = partnerNavItems(staffItems("partner")).map((item) => item.title);
    expect(visible).toEqual(["Verkoop"]);
    expect(visible).not.toContain("Broodjes");
  });
});
