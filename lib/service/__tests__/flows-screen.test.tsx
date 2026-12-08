import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

(global as unknown as { React: typeof React }).React = React;

import { ServiceFlows } from "@/components/service/ServiceFlows";
import type { FlowSheet } from "@/lib/service/flow";

jest.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => "nl",
}));

jest.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: React.ReactNode }) =>
    React.createElement("a", { href, ...rest }, children),
  useRouter: () => ({ refresh: () => undefined }),
}));

jest.mock("@/actions/service/actions", () => ({
  saveServiceFlowAction: jest.fn(),
  searchServiceProjectsAction: jest.fn(async () => []),
}));

function sheet(overrides: Partial<FlowSheet> = {}): FlowSheet {
  return {
    flow: null,
    origin: "PHONE",
    problem: null,
    partsNeeded: null,
    partsDetail: null,
    partsToOrder: null,
    orderId: null,
    quoteNeeded: null,
    quoteRoute: null,
    quoteId: null,
    peopleCount: null,
    crewIds: [],
    estimateMinutes: null,
    stelling: false,
    kraan: false,
    hoogwerker: false,
    spin: false,
    tvh: false,
    deliveriesChecked: false,
    liftOrdered: false,
    cranePlanned: false,
    regionPlanned: false,
    customerNotified: false,
    articlesOnOrder: null,
    deliveryOn: null,
    reserveOn: null,
    planImmediately: false,
    reportToStijn: false,
    after: "OPEN",
    invoiceId: null,
    invoiceNumber: null,
    ...overrides,
  };
}

function html(node: React.ReactElement) {
  return renderToStaticMarkup(node);
}

const base = {
  dossierId: "d1",
  projectId: null,
  projectNumber: null,
  postalCode: "9000",
  city: "Gent",
  orders: [],
  quotes: [],
  assignees: [{ id: "u1", name: "Hilde" }],
  costs: { minutes: 90, parts: [], priced: [] },
};

describe("service flow screen", () => {
  it("shows both choices and only the steps of the chosen flow", () => {
    const empty = html(<ServiceFlows {...base} sheet={sheet()} />);
    expect(empty).toContain('data-testid="flow-choice"');
    expect(empty).toContain("grid-cols-1");
    expect(empty).toContain('data-testid="flow-serviceopdracht"');
    expect(empty).toContain('data-testid="flow-afwerking"');
    expect(empty).not.toContain('data-testid="flow-steps-SERVICEOPDRACHT"');
    expect(empty).not.toContain('data-testid="flow-steps-AFWERKING"');

    const service = html(<ServiceFlows {...base} sheet={sheet({ flow: "SERVICEOPDRACHT", origin: "WHATSAPP", problem: "Klemt" })} />);
    expect(service).toContain('data-testid="flow-steps-SERVICEOPDRACHT"');
    expect(service).not.toContain('data-testid="flow-steps-AFWERKING"');
    expect(service).toContain('data-testid="flow-step-1"');
    expect(service).toContain('data-testid="flow-step-4"');
    expect(service).not.toContain("flow-step-5");
    expect(service).toContain("min-h-11");
    expect(service).toContain("flow.so.s1");
    expect(service).not.toContain("flow.finishSteps.s5");

    const finish = html(<ServiceFlows {...base} sheet={sheet({ flow: "AFWERKING", origin: "PROJECT_LEADER", reportToStijn: true })} />);
    expect(finish).toContain('data-testid="flow-steps-AFWERKING"');
    expect(finish).not.toContain('data-testid="flow-steps-SERVICEOPDRACHT"');
    expect(finish).toContain('data-testid="flow-step-5"');
    expect(finish).toContain('data-testid="flow-stijn-mark"');
    expect(finish).toContain('data-region="Oost-Vlaanderen"');
  });
});
