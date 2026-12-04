import { Wrench } from "lucide-react";
import { NavItem } from "../nav-main";

/** Dienst na verkoop sits directly under Planning, on the same level as Verkoop and Projectleiding. */
export const getDienstNaVerkoopMenuItem = (): NavItem => {
  return {
    title: "Dienst na verkoop",
    icon: Wrench,
    items: [
      { title: "Dashboard", url: "/dienst-na-verkoop" },
      { title: "Kaart", url: "/dienst-na-verkoop/kaart" },
      { title: "Alle dossiers", url: "/dienst-na-verkoop/dossiers" },
      { title: "Wachtlijst planning", url: "/dienst-na-verkoop/wachtlijst" },
    ],
  };
};

export default getDienstNaVerkoopMenuItem;
