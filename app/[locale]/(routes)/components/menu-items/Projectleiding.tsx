import { HardHat } from "lucide-react";
import { NavItem } from "../nav-main";

type Labels = { title: string; dashboard: string; box: string; projects: string };

const DUTCH: Labels = {
  title: "Projectleiding",
  dashboard: "Dashboard",
  box: "Projectbox",
  projects: "Projecten",
};

/** Projectleiding sits beside Verkoop. Site photos open from the dossier and the project. */
export const getProjectleidingMenuItem = (labels: Partial<Labels> = {}): NavItem => {
  const text = { ...DUTCH, ...labels };
  return {
    title: text.title,
    icon: HardHat,
    items: [
      { title: text.dashboard, url: "/projectleiding/dashboard" },
      { title: text.box, url: "/projectleiding/projectbox" },
      { title: text.projects, url: "/projectleiding/projecten" },
    ],
  };
};

export default getProjectleidingMenuItem;
