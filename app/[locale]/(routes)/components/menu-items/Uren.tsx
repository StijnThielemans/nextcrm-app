import { Clock } from "lucide-react";
import { NavItem } from "../nav-main";

/** Urenregistratie: Datafox op de werf, gsm of computer daarbuiten. */
export const getUrenMenuItem = (): NavItem => {
  return {
    title: "Uren",
    url: "/uren",
    icon: Clock,
  };
};

export default getUrenMenuItem;
