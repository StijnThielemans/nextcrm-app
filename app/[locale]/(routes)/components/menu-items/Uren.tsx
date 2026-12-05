import { Clock } from "lucide-react";
import { NavItem } from "../nav-main";

/** Urenregistratie op gsm of computer. */
export const getUrenMenuItem = (title = "Uren"): NavItem => {
  return {
    title,
    url: "/uren",
    icon: Clock,
  };
};

export default getUrenMenuItem;
