import { CalendarRange } from "lucide-react";
import { NavItem } from "../nav-main";

type Labels = { title: string; office: string; field: string; service: string };

const DUTCH: Labels = {
  title: "Planning",
  office: "Planning binnendienst",
  field: "Planning buitendienst",
  service: "Planning Dienst Na Verkoop",
};

/** Planning sits beside Projectleiding: three week calendars. */
export const getPlanningMenuItem = (labels: Partial<Labels> = {}): NavItem => {
  const text = { ...DUTCH, ...labels };
  return {
    title: text.title,
    icon: CalendarRange,
    items: [
      { title: text.office, url: "/planning/binnendienst" },
      { title: text.field, url: "/planning/buitendienst" },
      { title: text.service, url: "/planning/dienst-na-verkoop" },
    ],
  };
};

export default getPlanningMenuItem;
