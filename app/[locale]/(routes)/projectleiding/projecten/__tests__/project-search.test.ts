import type { ProjectListRow } from "@/lib/sales/projects";
import { projectListMatchesSearch } from "../project-search";

const row: ProjectListRow = {
  id: "proj-1",
  projectNumber: "1000000026",
  dossierNumber: "OFF-2026-0003",
  number: "OFF-2026-0003",
  executionProjectNumber: "1000000026",
  name: "Cochez Marc-Renovatie",
  status: "GEWONNEN",
  stepLabel: "Project",
  customer: "Cochez Marc",
  contactType: "CUSTOMER",
  email: "marc@example.com",
  phone: "053 11 22 33",
  mobile: "0477 11 22 33",
  vat: "BE0123456789",
  street: "Kerkstraat 1",
  postalCode: "9300",
  city: "Aalst",
  seller: "Haegeman Robbe",
  architectName: "Walravens Weets Architecten",
  architectExternalId: "B910543",
  projectGroup: "RENOVATIE",
  requestDate: "2026-03-01",
  priceRequestDate: "2026-03-02",
  followUpDate: "2026-03-16",
  projectStreet: "Kerkstraat 1",
  projectPostalCode: "9300",
  projectCity: "Aalst",
  projectCountry: "BE",
  createdAt: "2026-04-01T08:00:00.000Z",
  projectLeader: "Van Holder Jens",
};

describe("project list search", () => {
  it("matches the offertedossier cells and the project leader", () => {
    expect(projectListMatchesSearch(row, "marc@example.com")).toBe(true);
    expect(projectListMatchesSearch(row, "053112233")).toBe(true);
    expect(projectListMatchesSearch(row, "Walravens")).toBe(true);
    expect(projectListMatchesSearch(row, "Renovatie")).toBe(true);
    expect(projectListMatchesSearch(row, "OFF-2026-0003")).toBe(true);
    expect(projectListMatchesSearch(row, "1000000026")).toBe(true);
    expect(projectListMatchesSearch(row, "Van Holder")).toBe(true);
    expect(projectListMatchesSearch(row, "vanholder")).toBe(true);
  });

  it("keeps every row when the box is empty", () => {
    expect(projectListMatchesSearch(row, "")).toBe(true);
    expect(projectListMatchesSearch(row, "   ")).toBe(true);
    expect(projectListMatchesSearch({ ...row, projectLeader: null }, "")).toBe(true);
  });

  it("hides a row that matches none of the cells, including an empty project leader", () => {
    expect(projectListMatchesSearch(row, "Antwerpen")).toBe(false);
    expect(projectListMatchesSearch({ ...row, projectLeader: null }, "Van Holder")).toBe(false);
    expect(projectListMatchesSearch({ ...row, projectLeader: "   " }, "Van Holder")).toBe(false);
  });
});
