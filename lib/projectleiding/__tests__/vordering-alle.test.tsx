import React from "react";

(global as unknown as { React: typeof React }).React = React;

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
    useMemo: (fn: () => unknown) => fn(),
    default: actual.default ?? actual,
  };
});

jest.mock("@prisma/client", () => ({
  Prisma: {
    Decimal: class Decimal {
      n: number;
      constructor(value: unknown) {
        this.n = Number(value);
      }
      toFixed(digits: number) {
        return this.n.toFixed(digits);
      }
    },
  },
}));
jest.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));
jest.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ refresh: jest.fn() }),
  Link: ({ href, children, ...rest }: { href: string; children?: React.ReactNode }) =>
    React.createElement("a", { href, ...rest }, children),
}));
jest.mock("@/actions/crm/projectleiding/vordering", () => ({
  saveVorderingPercentAction: jest.fn(async () => ({ ok: true })),
  saveVorderingPercentsAction: jest.fn(async () => ({ ok: true })),
  saveVorderingMeerwerkAction: jest.fn(async () => ({ ok: true })),
  createVorderingFactuurAction: jest.fn(async () => ({ ok: true })),
}));

import { VorderingWerkblad } from "@/app/[locale]/(routes)/projectleiding/projecten/[projectId]/Vordering";
import {
  saveVorderingPercentAction,
  saveVorderingPercentsAction,
} from "@/actions/crm/projectleiding/vordering";
import type { VorderingView } from "../vordering";

const saveAll = saveVorderingPercentsAction as jest.Mock;
const saveOne = saveVorderingPercentAction as jest.Mock;

type El = React.ReactElement<Record<string, unknown>> & { type: unknown };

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

function find(node: unknown, testid: string): El {
  let found: El | undefined;
  walk(node, (el) => {
    if (!found && el.props["data-testid"] === testid) found = el;
  });
  if (!found) throw new Error(`missing ${testid}`);
  return found;
}

function view(): VorderingView {
  return {
    projectId: "p1",
    projectNumber: "1000000126",
    customerName: "Ramenshop",
    status: "GEWONNEN",
    locked: false,
    quotes: [{
      id: "q",
      pdfId: "pdf-1",
      name: "offerte.pdf",
      won: true,
      gross: 4000,
      vatRate: 21,
      positions: [
        { id: "0", number: "11", title: "Raam", text: "vast raam", quantity: "1,00 stuk(s)", price: 1160.09 },
        { id: "1", number: "12", title: "Deur", text: "zonder prijs", quantity: "1,00 stuk(s)", price: null },
      ],
    }],
    percents: { "q:0": 10 },
    meerwerk: [{ id: "mw-1", omschrijving: "Dorpel", bedrag: 150, percent: 100 }],
    factuur: null,
  };
}

function render() {
  slot = 0;
  return VorderingWerkblad({ view: view() });
}

describe("één knop zet alle procenten", () => {
  beforeEach(() => {
    slots.length = 0;
    slot = 0;
    saveAll.mockClear();
    saveOne.mockClear();
    saveAll.mockResolvedValue({ ok: true });
    saveOne.mockResolvedValue({ ok: true });
  });

  it("zet elk procent en laat een lijn daarna apart", async () => {
    let tree = render();
    expect(find(tree, "vordering-procent-q:0").props.value).toBe("10");
    expect(find(tree, "vordering-procent-q:1").props.value).toBe("");
    expect(find(tree, "vordering-procent-meerwerk:mw-1").props.value).toBe("100");

    find(tree, "vordering-alle-waarde").props.onChange({ target: { value: "40" } });
    tree = render();
    await find(tree, "vordering-alle-procenten").props.onClick();

    expect(saveAll).toHaveBeenCalledTimes(1);
    expect(saveAll).toHaveBeenCalledWith("p1", 40);
    expect(saveOne).not.toHaveBeenCalled();

    tree = render();
    expect(find(tree, "vordering-procent-q:0").props.value).toBe("40");
    expect(find(tree, "vordering-procent-q:1").props.value).toBe("40");
    expect(find(tree, "vordering-procent-meerwerk:mw-1").props.value).toBe("100");
    expect(find(tree, "vordering-meerwerk-prijs-mw-1").props.value).toBe("150,00");
    const markup = JSON.stringify(tree);
    expect(markup).toContain("464,04");
    expect(markup).toContain("noPrice");

    const deur = find(tree, "vordering-procent-q:1");
    deur.props.onChange({ target: { value: "15" } });
    tree = render();
    find(tree, "vordering-procent-q:1").props.onBlur({ currentTarget: { value: "15" } });
    tree = render();

    expect(saveOne).toHaveBeenCalledTimes(1);
    expect(saveOne).toHaveBeenCalledWith("p1", "q:1", 15);
    expect(find(tree, "vordering-procent-q:0").props.value).toBe("40");
    expect(find(tree, "vordering-procent-q:1").props.value).toBe("15");
    expect(find(tree, "vordering-meerwerk-prijs-mw-1").props.value).toBe("150,00");
  });

  it("bewaart niets bij een ongeldig procent", async () => {
    let tree = render();
    find(tree, "vordering-alle-waarde").props.onChange({ target: { value: "40,5" } });
    tree = render();
    await find(tree, "vordering-alle-procenten").props.onClick();
    tree = render();
    expect(saveAll).not.toHaveBeenCalled();
    expect(find(tree, "vordering-melding").props.children).toBe("percentInvalid");
    expect(find(tree, "vordering-procent-q:0").props.value).toBe("10");
    expect(find(tree, "vordering-procent-q:1").props.value).toBe("");
  });
});
