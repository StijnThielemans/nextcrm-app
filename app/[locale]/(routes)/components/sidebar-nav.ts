import { Puzzle, Sandwich } from "lucide-react";
import type { NavItem } from "./nav-main";
import getAdministrationMenuItem from "./menu-items/Administration";
import getCrmMenuItem from "./menu-items/Crm";
import getDienstNaVerkoopMenuItem from "./menu-items/DienstNaVerkoop";
import getDocumentsMenuItem from "./menu-items/Documents";
import getEmailsMenuItem from "./menu-items/Emails";
import getFacturatieMenuItem from "./menu-items/Facturatie";
import getPlanningMenuItem from "./menu-items/Planning";
import getProjectleidingMenuItem from "./menu-items/Projectleiding";
import getUrenMenuItem from "./menu-items/Uren";
import getWarehouseMenuItem from "./menu-items/Warehouse";

/**
 * TILO sidebar, in the order Stijn set on 8 Dec 2026.
 * Warehouse sits after Planning and before Facturatie. Nothing else is dropped.
 */
export function buildSidebarNavItems(input: {
  dict: {
    crm: {
      title: string;
      dashboard: string;
      customers: string;
      dossiers: string;
      quotes: string;
      offertebox: string;
    };
    projectleiding?: Parameters<typeof getProjectleidingMenuItem>[0];
    planning?: Parameters<typeof getPlanningMenuItem>[0];
    hours?: string;
    service?: Parameters<typeof getDienstNaVerkoopMenuItem>[0];
    billing?: { title?: string } & Partial<Record<string, string>>;
    emails?: string;
    documents?: string;
    plugins?: string;
    settings?: string;
  };
  role?: string | null;
  pluginNav?: { title: string; url: string }[];
}): NavItem[] {
  const { dict, role, pluginNav } = input;
  const items: NavItem[] = [
    getCrmMenuItem({ localizations: dict.crm }),
    getProjectleidingMenuItem(dict.projectleiding),
    getDienstNaVerkoopMenuItem(dict.service),
    getPlanningMenuItem(dict.planning),
    getWarehouseMenuItem(),
    getFacturatieMenuItem({
      title: dict.billing?.title,
      screens: dict.billing,
    }),
    getUrenMenuItem(dict.hours),
    { title: "Broodjes", url: "/broodjes", icon: Sandwich },
    getEmailsMenuItem({ title: dict.emails || "E-mails" }),
    getDocumentsMenuItem({ title: dict.documents || "Documenten" }),
  ];

  if (pluginNav?.length) {
    items.push({ title: dict.plugins || "Plugins", icon: Puzzle, items: pluginNav });
  }

  if (role === "admin") {
    items.push(getAdministrationMenuItem({ title: dict.settings || "Administration" }));
  }

  return items;
}
