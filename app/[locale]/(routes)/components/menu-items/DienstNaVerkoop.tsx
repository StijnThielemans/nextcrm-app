import { Wrench } from "lucide-react";
import { NavItem } from "../nav-main";

type Labels = { title: string; dashboard: string; map: string; dossiers: string; waiting: string };

const DUTCH: Labels = {
  title: "Dienst na verkoop",
  dashboard: "Dashboard",
  map: "Kaart",
  dossiers: "Alle dossiers",
  waiting: "Wachtlijst planning",
};

/** Dienst na verkoop sits directly under Planning, on the same level as Verkoop and Projectleiding. */
export const getDienstNaVerkoopMenuItem = (labels: Partial<Labels> = {}): NavItem => {
  const text = { ...DUTCH, ...labels };
  return {
    title: text.title,
    icon: Wrench,
    items: [
      { title: text.dashboard, url: "/dienst-na-verkoop" },
      { title: text.map, url: "/dienst-na-verkoop/kaart" },
      { title: text.dossiers, url: "/dienst-na-verkoop/dossiers" },
      { title: text.waiting, url: "/dienst-na-verkoop/wachtlijst" },
    ],
  };
};

export default getDienstNaVerkoopMenuItem;
