import { HardHat } from "lucide-react";
import { NavItem } from "../nav-main";

/** Projectleiding sits beside Verkoop: Dashboard, Projectbox, Projecten and site-photo numbering. */
export const getProjectleidingMenuItem = (): NavItem => {
  return {
    title: "Projectleiding",
    icon: HardHat,
    items: [
      { title: "Dashboard", url: "/projectleiding/dashboard" },
      { title: "Projectbox", url: "/projectleiding/projectbox" },
      { title: "Projecten", url: "/projectleiding/projecten" },
      { title: "Werffoto's nummeren", url: "/projectleiding/werffotos" },
    ],
  };
};

export default getProjectleidingMenuItem;
