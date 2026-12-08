import { Warehouse } from "lucide-react";
import { NavItem } from "../nav-main";

/** Warehouse sits after Uren and before Broodjes. The three entries stay open with the other groups. */
export const getWarehouseMenuItem = (): NavItem => {
  return {
    title: "Warehouse",
    icon: Warehouse,
    items: [
      { title: "Dashboard", url: "/warehouse", exact: true },
      { title: "Bestellingen", url: "/warehouse/bestellingen" },
      { title: "Pakbonnen", url: "/warehouse/pakbonnen" },
    ],
  };
};

export default getWarehouseMenuItem;
