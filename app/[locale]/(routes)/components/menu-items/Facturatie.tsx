import { Receipt } from "lucide-react";
import { FACTURATIE_SCHERMEN } from "@/lib/facturatie/scherm";
import { NavItem } from "../nav-main";

type Labels = { title?: string; screens?: Partial<Record<string, string>> };

/** Facturatie sits with the other TILO groups. The entries are Exact's invoice menu. */
export const getFacturatieMenuItem = (labels: Labels = {}): NavItem => {
  return {
    title: labels.title ?? "Facturatie",
    icon: Receipt,
    items: FACTURATIE_SCHERMEN.filter((scherm) => scherm.menu).map((scherm) => ({
      title: labels.screens?.[scherm.id] ?? scherm.title,
      url: scherm.href,
      exact: scherm.exact,
    })),
  };
};

export default getFacturatieMenuItem;
