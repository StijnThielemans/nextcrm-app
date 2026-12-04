const slots: unknown[] = [];
let slot = 0;

jest.mock("react", () => {
  const actual = jest.requireActual("react");
  return {
    ...actual,
    useState: (init: unknown) => {
      const index = slot++;
      if (!(index in slots)) slots[index] = typeof init === "function" ? (init as () => unknown)() : init;
      return [slots[index], (next: unknown) => {
        slots[index] = typeof next === "function" ? (next as (value: unknown) => unknown)(slots[index]) : next;
      }];
    },
  };
});

import React, { type ReactElement } from "react";
import { CollapsibleBlock } from "../CollapsibleBlock";

(global as unknown as { React: typeof React }).React = React;

type El = ReactElement<Record<string, unknown>> & { type: unknown };

function draw(title = "Klant en dossier") {
  slot = 0;
  return CollapsibleBlock({
    title,
    titleId: "block-title",
    children: React.createElement("p", { "data-testid": "block-fields" }, "Velden"),
  });
}

function walk(node: unknown, visit: (el: El) => void) {
  if (Array.isArray(node)) {
    node.forEach((child) => walk(child, visit));
    return;
  }
  if (!node || typeof node !== "object" || !("props" in node)) return;
  const el = node as El;
  visit(el);
  walk(el.props.children, visit);
}

function find(node: unknown, match: (props: Record<string, unknown>) => boolean): El | undefined {
  let found: El | undefined;
  walk(node, (el) => {
    if (!found && match(el.props)) found = el;
  });
  return found;
}

function textOf(node: unknown): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (node && typeof node === "object" && "props" in node) return textOf((node as El).props.children);
  return "";
}

describe("CollapsibleBlock", () => {
  beforeEach(() => {
    slot = 0;
    slots.length = 0;
  });

  it("shows only the title when closed and opens again on the next click", () => {
    const open = draw();
    expect(textOf(find(open, (props) => props.id === "block-title"))).toBe("Klant en dossier");
    expect(find(open, (props) => props["aria-expanded"] === true)).toBeDefined();
    expect(find(open, (props) => props["data-collapsed"] === "false")).toBeDefined();
    expect(find(open, (props) => props.hidden === true)).toBeUndefined();
    expect(find(open, (props) => props["data-testid"] === "block-fields")).toBeDefined();

    const toggle = find(open, (props) => props["aria-expanded"] === true);
    (toggle?.props.onClick as () => void)();

    const closed = draw();
    expect(textOf(find(closed, (props) => props.id === "block-title"))).toBe("Klant en dossier");
    expect(find(closed, (props) => props["aria-expanded"] === false)).toBeDefined();
    expect(find(closed, (props) => props["data-collapsed"] === "true")).toBeDefined();
    expect(find(closed, (props) => props.hidden === true)).toBeDefined();
    expect(textOf(find(closed, (props) => props.hidden === true))).toBe("Velden");

    const reopen = find(closed, (props) => props["aria-expanded"] === false);
    (reopen?.props.onClick as () => void)();

    const again = draw();
    expect(find(again, (props) => props["aria-expanded"] === true)).toBeDefined();
    expect(find(again, (props) => props.hidden === true)).toBeUndefined();
    expect(textOf(find(again, (props) => props["data-testid"] === "block-fields"))).toBe("Velden");
  });
});
