// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { PlateHistoryEntry } from "../../shared/api/api.ts";
import "../../app/i18n.ts";
import PlateHistory from "./PlateHistory.tsx";

const entry = (id: number, plate: string, code: string): PlateHistoryEntry => ({
  id,
  plate,
  code,
  country: "X",
  backgroundColor: "hsl(0, 65%, 82%)",
  generatedAt: "2030-01-02T03:04:05Z"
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

  it("calls onSelect with the entry when its button is clicked", () => {
    const onSelect = vi.fn();
    render(
      <PlateHistory
        history={[entry(2, "AAA 1111", "UY"), entry(1, "ABC1D23", "BR")]}
        onSelect={onSelect}
      />
    );
    fireEvent.click(screen.getAllByRole("button")[1]);
    expect(onSelect).toHaveBeenCalledWith(entry(1, "ABC1D23", "BR"));
  });

  it("marks only the entry matching selectedId as selected", () => {
    render(
      <PlateHistory
        history={[entry(2, "DEF 456", "BR"), entry(1, "ABC 123", "BR")]}
        selectedId={1}
      />
    );

    const selected = document.querySelectorAll(".plate-history-item--selected");
    expect(selected).toHaveLength(1);
    expect(selected[0].textContent).toContain("ABC 123");
    expect(
      selected[0].querySelector("button")!.getAttribute("aria-current")
    ).toBe("true");
  });
});
