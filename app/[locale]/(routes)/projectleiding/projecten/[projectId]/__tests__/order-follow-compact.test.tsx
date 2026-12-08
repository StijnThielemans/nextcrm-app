/** @jest-environment node */

import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { OrderFollowFile } from "@/lib/projectleiding/order-follow";

(global as unknown as { React: typeof React }).React = React;

jest.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ refresh: () => undefined }),
}));

jest.mock("@/actions/crm/projectleiding/order-follow", () => ({
  analyzeOrderConfirmationAction: jest.fn(),
  markOrderDeliveredAction: jest.fn(),
  saveOrderDeliveryDateAction: jest.fn(),
}));

import { OrderFollow } from "../OrderFollow";

const bestelling = "11111111-1111-4111-8111-111111111111";
const confirmation = "22222222-2222-4222-8222-222222222222";
const note = "33333333-3333-4333-8333-333333333333";

const orderName = "Bestelling-Reynaers-1000000126-aluminium-schuifdeur-keuken-zeer-lange-bestandsnaam.pdf";
const confirmationName = "Orderbevestiging-Reynaers-1000000126-aluminium-schuifdeur-keuken-zeer-lange-bestandsnaam.pdf";
const noteName = "Leverbon-Reynaers-1000000126-aluminium-schuifdeur-keuken-zeer-lange-bestandsnaam.pdf";

const documents: OrderFollowFile[] = [
  { id: bestelling, name: orderName, category: "BESTELLINGEN", supplier: "Reynaers", sentDate: "2026-12-08" },
  {
    id: confirmation,
    name: confirmationName,
    category: "ORDERBEVESTIGING",
    orderLink: bestelling,
    pdfDate: "2026-05-04",
    pdfPrice: "1250.00",
  },
  { id: note, name: noteName, category: "LEVERBONNEN", orderLink: confirmation, deliveryDate: "2026-05-06" },
];

function anchors(html: string): string[] {
  return html.match(/<a\b[^>]*>[\s\S]*?<\/a>/g) ?? [];
}

function fileLink(html: string, name: string): string {
  const link = anchors(html).find((anchor) => anchor.includes(`title="${name}"`) && anchor.includes(`>${name}</a>`));
  if (!link) throw new Error(`missing file link for ${name}`);
  return link;
}

function openingTag(html: string, marker: string): string {
  const tag = html.match(new RegExp(`<[^>]*${marker}[^>]*>`));
  if (!tag) throw new Error(`missing tag ${marker}`);
  return tag[0];
}

describe("compact Bestellingen filenames", () => {
  const html = renderToStaticMarkup(
    <OrderFollow projectId="proj-1" documents={documents} locked={false} />,
  );

  it("keeps each long filename on one line and puts the full name in the title", () => {
    for (const name of [orderName, confirmationName, noteName]) {
      const link = fileLink(html, name);
      expect(link).toContain(`title="${name}"`);
      expect(link).toContain(`>${name}</a>`);
      expect(link).toMatch(/\bwhitespace-nowrap\b/);
      expect(link).toMatch(/\boverflow-hidden\b/);
      expect(link).toMatch(/\btext-ellipsis\b/);
      expect(link).not.toMatch(/\bbreak-all\b|\bbreak-words\b/);
    }
    expect(html).not.toMatch(/\bbreak-all\b/);
    for (const column of ["bestelling", "orderbevestiging", "leverbon"]) {
      expect(openingTag(html, `data-order-column="${column}"`)).toMatch(/\bmin-w-0\b/);
    }
  });

  it("keeps three columns, the supplier, the dates and the price, with smaller controls", () => {
    expect(html).toContain("Bestelling");
    expect(html).toContain("Orderbevestiging");
    expect(html).toContain("Leverbonnen");
    expect(html).toContain('data-order-supplier="Reynaers"');
    expect(html).toContain('title="Reynaers"');
    expect(html).toContain('data-order-sent="2026-12-08"');
    expect(html).toContain("08-12-2026");
    expect(html).toContain('data-order-date="2026-05-04"');
    expect(html).toContain("Voorziene leverdatum 04-05-2026");
    expect(html).toContain('data-order-price="1250.00"');
    expect(html).toContain("Totaal excl. btw");
    expect(html).toContain("Verstuurd");

    expect(html).toMatch(/<button\b[^>]*\bh-7\b[^>]*>Analyseren<\/button>/);
    expect(html).toMatch(/<button\b[^>]*\bh-7\b[^>]*>Levering bevestigen<\/button>/);
    expect(html).not.toMatch(/min-h-11/);
    const date = openingTag(html, 'type="date"');
    expect(date).toMatch(/\bh-7\b/);
    expect(date).toContain('value="2026-05-06"');
  });
});
