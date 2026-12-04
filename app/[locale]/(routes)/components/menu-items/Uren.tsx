import { Clock } from "lucide-react";
import { NavItem } from "../nav-main";

/** Urenregistratie op gsm of computer. */
export const getUrenMenuItem = (): NavItem => {
  return {
    title: "Uren",
    url: "/uren",
    icon: Clock,
  };
};

export default getUrenMenuItem;
