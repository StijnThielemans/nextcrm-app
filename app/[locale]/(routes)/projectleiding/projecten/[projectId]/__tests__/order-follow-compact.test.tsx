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
  unmarkOrderDeliveredAction: jest.fn(),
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

    expect(html).toMatch(/<button\b[^>]*\bh-7\b[^>]*>Levering bevestigen<\/button>/);
    expect(html).not.toMatch(/min-h-11/);
    const date = openingTag(html, 'type="date"');
    expect(date).toMatch(/\bh-7\b/);
    expect(date).toContain('value="2026-05-06"');
  });
});

const secondNote = "44444444-4444-4444-8444-444444444444";
const secondNoteName = "Leverbon-tweede.pdf";

function renderFollow(noteStatus: "DELIVERED" | null) {
  const files: OrderFollowFile[] = [
    ...documents.slice(0, 2),
    {
      id: note,
      name: noteName,
      category: "LEVERBONNEN",
      orderLink: confirmation,
      deliveryDate: "2026-05-06",
      followStatus: noteStatus,
    },
    {
      id: secondNote,
      name: secondNoteName,
      category: "LEVERBONNEN",
      orderLink: confirmation,
      deliveryDate: "2026-06-18",
    },
  ];
  return renderToStaticMarkup(<OrderFollow projectId="proj-1" documents={files} locked={false} />);
}

function noteBlock(html: string, name: string): string {
  const marker = `data-order-file="${name}"`;
  const start = html.indexOf(marker);
  if (start < 0) throw new Error(`missing ${name}`);
  const next = html.indexOf("data-order-file=", start + marker.length);
  return html.slice(start, next === -1 ? undefined : next);
}

describe("undo a confirmed delivery", () => {
  it("confirms, undoes, and makes the effective date editable again", () => {
    const open = renderFollow(null);
    const openNote = noteBlock(open, noteName);
    expect(openNote).toMatch(/<button\b[^>]*>Levering bevestigen<\/button>/);
    expect(openNote).not.toContain("Bevestiging ongedaan maken");
    const openDate = openingTag(openNote, 'type="date"');
    expect(openDate).toContain('value="2026-05-06"');
    expect(openDate).not.toMatch(/\sdisabled(?:=|"|\s|>)/);

    const confirmed = renderFollow("DELIVERED");
    const confirmedNote = noteBlock(confirmed, noteName);
    expect(confirmedNote).toContain(">Bevestigd<");
    expect(confirmedNote).toContain('data-order-undo="true"');
    expect(confirmedNote).toContain(">Bevestiging ongedaan maken<");
    expect(confirmedNote).not.toContain('type="date"');
    expect(confirmedNote).toContain('data-order-effective="2026-05-06"');
    expect(confirmedNote).toContain("06-05-2026");
    expect(confirmed).toContain('data-order-date="2026-05-04"');
    expect(confirmed).toContain("Voorziene leverdatum 04-05-2026");
    expect(confirmed).toContain('data-order-sent="2026-12-08"');
    expect(confirmed).toContain('data-order-price="1250.00"');
    const otherWhileConfirmed = noteBlock(confirmed, secondNoteName);
    expect(otherWhileConfirmed).toContain('value="2026-06-18"');
    expect(otherWhileConfirmed).toContain(">Levering bevestigen<");

    const undone = renderFollow(null);
    const undoneNote = noteBlock(undone, noteName);
    const undoneDate = openingTag(undoneNote, 'type="date"');
    expect(undoneDate).toContain('value="2026-05-06"');
    expect(undoneDate).not.toMatch(/\sdisabled(?:=|"|\s|>)/);
    expect(undoneNote).toContain(">Levering bevestigen<");
    expect(undoneNote).not.toContain("Bevestiging ongedaan maken");
    expect(undone).toContain('data-order-date="2026-05-04"');
    expect(undone).toContain("Voorziene leverdatum 04-05-2026");
    expect(undone).toContain('data-order-sent="2026-12-08"');
    expect(undone).toContain('data-order-price="1250.00"');
    expect(noteBlock(undone, secondNoteName)).toContain('value="2026-06-18"');
  });
});
