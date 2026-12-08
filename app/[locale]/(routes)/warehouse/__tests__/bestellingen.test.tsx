/** @jest-environment node */

import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { WarehouseProjectOrders } from "@/lib/warehouse/orders";
import { WarehouseDashboard } from "../WarehouseDashboard";

(global as unknown as { React: typeof React }).React = React;

jest.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ refresh: () => undefined }),
  Link: ({ href, children }: { href: string; children?: React.ReactNode }) =>
    React.createElement("a", { href }, children),
}));

jest.mock("@/actions/crm/projectleiding/order-follow", () => ({
  analyzeOrderConfirmationAction: jest.fn(),
  markOrderDeliveredAction: jest.fn(),
  saveOrderDeliveryDateAction: jest.fn(),
  unmarkOrderDeliveredAction: jest.fn(),
}));

import { WarehouseOrders, WarehouseOrdersList, warehouseProjectsMatchingWerf } from "../WarehouseOrders";

const bestelling = "11111111-1111-4111-8111-111111111111";
const confirmation = "22222222-2222-4222-8222-222222222222";
const note = "33333333-3333-4333-8333-333333333333";

const project: WarehouseProjectOrders = {
  id: "proj-1",
  projectNumber: "1000000126",
  name: "Renovatie",
  customerName: "Cochez",
  locked: false,
  documents: [
    { id: bestelling, name: "bestelling.pdf", category: "BESTELLINGEN", supplier: "Reynaers", sentDate: "2026-12-08" },
    { id: confirmation, name: "bevestiging.pdf", category: "ORDERBEVESTIGING", orderLink: bestelling, pdfPrice: "88.00" },
    { id: note, name: "leverbon.pdf", category: "LEVERBONNEN", orderLink: confirmation },
  ],
};

describe("Warehouse bestellingen", () => {
  it("shows each project with the project Bestellingen block", () => {
    const html = renderToStaticMarkup(<WarehouseOrders projects={[project, { ...project, id: "proj-2", projectNumber: "1000000127", documents: [] }]} />);
    expect(html).toContain('data-testid="warehouse-project"');
    expect(html).toContain('data-project="1000000126"');
    expect(html).toContain('data-project="1000000127"');
    expect(html).toContain('href="/projectleiding/projecten/proj-1"');
    expect(html).toContain("Renovatie");
    expect(html).toContain('data-testid="project-order-follow"');
    expect(html).toContain("Bestelling");
    expect(html).toContain("Orderbevestiging");
    expect(html).toContain("Leverbonnen");
    expect(html).toContain('data-order-column="bestelling"');
    expect(html).toContain('data-order-column="orderbevestiging"');
    expect(html).toContain('data-order-column="leverbon"');
    expect(html).toContain("bestelling.pdf");
    expect(html).toContain("bevestiging.pdf");
    expect(html).toContain("leverbon.pdf");
    expect(html).toContain("Sleep een bestelling in Bestanden.");
    const windows = html.match(/<details\b[^>]*>/g) ?? [];
    expect(windows).toHaveLength(2);
    for (const tag of windows) {
      expect(tag).not.toMatch(/\sopen(?:[\s=/>]|$)/);
    }
  });

  it("starts closed and filters the list on the werf name", () => {
    const other: WarehouseProjectOrders = {
      ...project,
      id: "proj-2",
      projectNumber: "1000000127",
      name: "Nieuwbouw Hal",
      customerName: "Renovatie",
      documents: [],
    };
    const projects = [project, other];

    expect(warehouseProjectsMatchingWerf(projects, "Renovatie").map((item) => item.id)).toEqual(["proj-1"]);
    expect(warehouseProjectsMatchingWerf(projects, "hal").map((item) => item.id)).toEqual(["proj-2"]);
    expect(warehouseProjectsMatchingWerf(projects, "1000000127").map((item) => item.id)).toEqual(["proj-2"]);
    expect(warehouseProjectsMatchingWerf(projects, "   ")).toHaveLength(2);
    expect(warehouseProjectsMatchingWerf(projects, "onbekend")).toEqual([]);

    const filtered = renderToStaticMarkup(<WarehouseOrdersList projects={projects} query="Renovatie" />);
    const windows = filtered.match(/<details\b[^>]*>/g) ?? [];
    expect(windows).toHaveLength(1);
    for (const tag of windows) {
      expect(tag).not.toMatch(/\sopen(?:[\s=/>]|$)/);
    }
    expect(filtered).toContain('data-werf="Renovatie"');
    expect(filtered).not.toContain('data-werf="Nieuwbouw Hal"');
    expect(filtered).toContain('data-testid="warehouse-werf-search"');
    expect(filtered).toContain('value="Renovatie"');
    expect(filtered).toContain("Bestelling");
    expect(filtered).toContain("Orderbevestiging");
    expect(filtered).toContain("Leverbonnen");

    const closed = renderToStaticMarkup(<WarehouseOrders projects={projects} />);
    expect(closed.match(/<details\b[^>]*>/g)).toHaveLength(2);
    expect(closed).not.toMatch(/<details\b[^>]*\sopen[\s=/>]/);
    expect(closed).toContain("Zoek werf");
  });
});

describe("Warehouse dashboard", () => {
  it("shows counts and no price", () => {
    const html = renderToStaticMarkup(
      <WarehouseDashboard
        counts={{
          bestellingen: 4,
          orderbevestigingen: 2,
          leverbonnen: 1,
          zonderOrderbevestiging: 2,
          zonderLeverbon: 3,
        }}
      />,
    );
    expect(html).toContain("Open zonder orderbevestiging");
    expect(html).toContain("Open zonder leverbon");
    expect(html).toContain('data-count="bestellingen"');
    expect(html).toContain(">4<");
    expect(html).not.toMatch(/€|Prijs|EUR/);
  });
});
