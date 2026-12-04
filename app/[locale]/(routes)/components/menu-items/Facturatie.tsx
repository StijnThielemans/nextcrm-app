import { Receipt } from "lucide-react";
import { FACTURATIE_SCHERMEN } from "@/lib/facturatie/scherm";
import { NavItem } from "../nav-main";

/** Facturatie sits with the other TILO groups. The entries are Exact's invoice menu. */
export const getFacturatieMenuItem = (): NavItem => {
  return {
    title: "Facturatie",
    icon: Receipt,
    items: FACTURATIE_SCHERMEN.filter((scherm) => scherm.menu).map((scherm) => ({
      title: scherm.title,
      url: scherm.href,
      exact: scherm.exact,
    })),
  };
};

export default getFacturatieMenuItem;
