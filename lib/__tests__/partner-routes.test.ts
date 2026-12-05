import { isPartnerAllowedPath, partnerNavItems } from "../partner-routes";
import getCrmMenuItem from "@/app/[locale]/(routes)/components/menu-items/Crm";
import getAdministrationMenuItem from "@/app/[locale]/(routes)/components/menu-items/Administration";

describe("isPartnerAllowedPath (partner route allow-list, deny by default)", () => {
  it.each([
    "/",
    "/en",
    "/cz/",
    "/en/crm/accounts",
    "/en/crm/accounts/0f6c2b4e-1111-2222-3333-444444444444",
    "/de/crm/contacts/abc",
    "/en/crm/leads",
    "/en/crm/opportunities/abc",
    "/en/crm/tasks/viewtask/abc",
    "/en/crm/orders",
    "/en/sign-in",
    "/api/auth/sign-out",
    "/api/invoices/abc/pdf",
    "/api/documents/abc/file",
    "/api/documents/abc/file/offerte.pdf",
    "/api/documents/abc/open",
  ])("allows %s", (path) => {
    expect(isPartnerAllowedPath(path)).toBe(true);
  });

  it.each([
    "/en/admin",
    "/en/admin/users",
    "/en/campaigns",
    "/en/projects/boards/abc",
    "/en/reports",
    "/en/emails",
    "/en/documents",
    "/en/invoices",
    "/en/invoices/abc",
    "/en/profile",
    "/en/p/oxo-erp-connector",
    "/en/fulltext-search",
    "/en/employees",
    "/en/databox",
    "/en/crm",
    "/en/crm/dashboard",
    "/en/crm/contracts",
    "/en/crm/products",
    "/en/crm/price-lists",
    "/en/crm/approvals",
    "/en/crm/accountsX",
    "/en/crm/accounts-enrichment",
    "/en/some-new-module",
    "/en/broodjes",
    "/nl/broodjes",
    "/admin",
    "/api/admin/invoices/series",
    "/api/upload/presigned-url",
    "/api/crm/contacts/abc",
    "/api/reports/export",
    "/api/profile/calendar-connections",
    "/api/invoices/abc/pdfX",
    "/api/some-new-route",
  ])("refuses %s", (path) => {
    expect(isPartnerAllowedPath(path)).toBe(false);
  });
});

describe("partnerNavItems (navigation shows only the partner modules)", () => {
  it("keeps the dashboard and his CRM modules, drops everything else", () => {
    const crm = {
      title: "CRM",
      dashboard: "Dashboard",
      customers: "Customers",
      dossiers: "Dossiers",
      quotes: "Quotes",
      offertebox: "Offertebox",
    };
    const items = [
      { title: "Dashboard", url: "/" },
      getCrmMenuItem({ localizations: crm, role: "partner" }),
      { title: "Campaigns", url: "/campaigns" },
      { title: "Projects", url: "/projects" },
      { title: "Reports", url: "/reports" },
      { title: "Invoices", url: "/invoices" },
      { title: "Plugins", items: [{ title: "OXO ERP", url: "/p/oxo-erp-connector" }] },
      getAdministrationMenuItem({ title: "Administration" }),
    ];
    const visible = partnerNavItems(items).map((i) => [i.title, i.items?.map((s) => s.url)]);
    expect(visible).toEqual([
      ["Dashboard", undefined],
      ["CRM", ["/crm/accounts"]],
    ]);
  });
});
