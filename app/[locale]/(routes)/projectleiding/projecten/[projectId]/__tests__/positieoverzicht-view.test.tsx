import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Positieoverzicht } from "../Positieoverzicht";

(global as unknown as { React: typeof React }).React = React;

describe("positieoverzicht viewport", () => {
  it("shows one A4 and scrolls the rest inside the block", () => {
    const html = renderToStaticMarkup(
      <Positieoverzicht files={[{ id: "plan-1", name: "posities.pdf", kind: "pdf" }]} />,
    );
    expect(html).toContain('data-testid="positieoverzicht"');
    expect(html).toContain("aspect-[210/297]");
    expect(html).toContain("overflow-y-auto");
    expect(html).toContain("posities.pdf");
  });
});
