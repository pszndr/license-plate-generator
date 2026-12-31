// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import Icon from "./Icon.tsx";

afterEach(cleanup);

describe("Icon", () => {
  it("is hidden from assistive tech when it has no label", () => {
    const { container } = render(<Icon name="close" />);
    const svg = container.querySelector("svg");
    expect(svg?.getAttribute("aria-hidden")).toBe("true");
  });

  it("is exposed as an image when labelled", () => {
    render(<Icon name="settings" label="Settings" />);
    expect(screen.getByRole("img", { name: "Settings" })).toBeTruthy();
  });

  it("draws a different shape per name", () => {
    const a = render(<Icon name="close" />).container.innerHTML;
    cleanup();
    const b = render(<Icon name="settings" />).container.innerHTML;
    expect(a).not.toBe(b);
  });
});
