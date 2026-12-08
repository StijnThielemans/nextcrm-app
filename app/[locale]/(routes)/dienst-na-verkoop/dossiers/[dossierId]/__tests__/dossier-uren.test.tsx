/** @jest-environment node */

import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

(global as unknown as { React: typeof React }).React = React;

jest.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

jest.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ refresh: () => undefined }),
  Link: ({ children }: { children?: unknown }) => children ?? null,
}));

jest.mock("@/components/service/ServiceFlows", () => ({
  ServiceFlows: () => null,
}));

jest.mock("@/actions/service/actions", () => ({
  addServiceFileAction: jest.fn(),
  addServicePositionAction: jest.fn(),
  approveServiceAction: jest.fn(),
  registerServiceEmailAction: jest.fn(),
  registerServiceWorkAction: jest.fn(),
  updateServiceDossierAction: jest.fn(),
}));

jest.mock("@/components/service/upload-file", () => ({
  uploadServiceFile: jest.fn(),
}));

import { DossierScreen } from "../DossierScreen";
import type { ServiceDetail } from "@/lib/service/data";

const dossier = {
  id: "d1",
  number: "DNV-9",
  reportedAt: "2026-12-08",
  title: "Service",
  origin: "PHONE",
  originLabel: "Telefonisch",
  status: "TE_BEOORDELEN",
  statusLabel: "Te beoordelen",
  priority: "NORMAAL",
  priorityLabel: "Normaal",
  customerId: "c1",
  customer: "Klant",
  projectId: null,
  projectNumber: null,
  assigneeId: null,
  assignee: null,
  nextAction: null,
  followUpDate: null,
  city: null,
  appointment: null,
  description: null,
  street: null,
  postalCode: null,
  country: null,
  warranty: "TE_BEOORDELEN",
  warrantyLabel: "Te beoordelen",
  contactName: null,
  contactPhone: null,
  contactEmail: null,
  internalNotes: null,
  positions: [],
  projectPositions: [],
  emails: [],
  files: [],
  interventions: [],
  history: [],
  sheet: {},
  orders: [],
  quotes: [],
  costs: { minutes: 0, parts: [] },
} as unknown as ServiceDetail;

describe("uren op een dienstdossier", () => {
  it("toont de geklokte uren op het dossier", () => {
    const html = renderToStaticMarkup(createElement(DossierScreen, {
      dossier,
      assignees: [],
      uren: {
        spans: [{
          userId: "u1",
          label: "Ideler Yannick",
          day: "2026-12-08",
          dayLabel: "dinsdag 8 december",
          from: "13:00",
          to: "14:15",
          minutes: 75,
          minutesLabel: "1 u 15",
        }],
        open: [],
        totalMinutes: 75,
        totalLabel: "1 u 15",
      },
    }));
    expect(html).toContain("data-testid=\"service-uren\"");
    expect(html).toContain("Ideler Yannick");
    expect(html).toContain("13:00–14:15");
    expect(html).toContain("1 u 15");
    expect(html).toContain("DNV-9");
  });
});
