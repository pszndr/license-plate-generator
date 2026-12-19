// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type { PlateHistoryEntry } from "../api.ts";
import "../i18n.ts";
import PlateHistory from "./PlateHistory.tsx";

const entry = (id: number, plate: string, code: string): PlateHistoryEntry => ({
  id,
  plate,
  code,
  country: "X",
  backgroundColor: "hsl(0, 65%, 82%)"
});

describe("PlateHistory", () => {
  afterEach(cleanup);

  it("renders one chip per entry, newest first", () => {
    render(
      <PlateHistory
        history={[entry(2, "AAA 1111", "UY"), entry(1, "ABC1D23", "BR")]}
      />
    );
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0].textContent).toContain("AAA 1111");
    expect(items[0].textContent).toContain("UY");
    expect(items[1].textContent).toContain("ABC1D23");
  });

  it("renders no chips for an empty history", () => {
    const { container } = render(<PlateHistory history={[]} />);
    expect(container.querySelectorAll("li")).toHaveLength(0);
  });

  it("marks only the entry matching newEntryId as new", () => {
    render(
      <PlateHistory
        history={[entry(2, "AAA 1111", "UY"), entry(1, "ABC1D23", "BR")]}
        newEntryId={2}
      />
    );
    const items = screen.getAllByRole("listitem");
    expect(items[0].className).toContain("plate-history-item--new");
    expect(items[1].className).not.toContain("plate-history-item--new");
  });

  it("labels the strip with the translated name", () => {
    render(<PlateHistory history={[]} />);
    expect(screen.getByRole("list").getAttribute("aria-label")).toBe(
      "Placas recentes"
    );
  });
});
