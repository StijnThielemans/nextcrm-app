import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

jest.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ refresh: jest.fn() }),
}));
jest.mock("@/actions/crm/projectleiding/raamfiches", () => ({
  saveMaterialListAction: jest.fn(),
}));

import { Materiaallijst } from "../Materiaallijst";
import { emptyMaterialList } from "@/lib/projectleiding/material-list";

(global as unknown as { React: typeof React }).React = React;

describe("Materiaallijst", () => {
  it("shows the fillable grid when there is no .tc-raam", () => {
    const html = renderToStaticMarkup(
      <Materiaallijst projectId="p1" rows={[]} locked={false} />,
    );
    expect(html).toContain("data-editable=\"true\"");
    expect(html).toContain("tilo-stack");
    expect(html.match(/data-testid="material-row"/g)).toHaveLength(15);
    expect(html).toContain("Raam");
    expect(html).toContain("Slabben");
    expect(html).toContain("data-testid=\"material-save\"");
    expect(html).not.toContain("Geen .tc-raam");
    expect(html).not.toContain("prijs");
  });

  it("keeps a saved line in the grid", () => {
    const rows = emptyMaterialList();
    rows[3] = { ...rows[3], bring: "33.1", quantity: "2", stock: "magazijn" };
    const html = renderToStaticMarkup(
      <Materiaallijst projectId="p1" rows={rows} locked={false} />,
    );
    expect(html).toContain("value=\"33.1\"");
    expect(html).toContain("value=\"2\"");
    expect(html).toContain("value=\"magazijn\"");
    expect(html).toContain(">Glas<");
  });

  it("shows a locked list without hiding the rows", () => {
    const rows = emptyMaterialList();
    rows[0] = { ...rows[0], bring: "HS" };
    const html = renderToStaticMarkup(
      <Materiaallijst projectId="p1" rows={rows} locked />,
    );
    expect(html).toContain("data-editable=\"false\"");
    expect(html).toContain("De materiaallijst is vergrendeld.");
    expect(html).toContain("value=\"HS\"");
    expect(html).not.toContain("data-testid=\"material-save\"");
    expect(html).toContain("disabled=\"\"");
  });
});
