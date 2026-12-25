// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import Drawer from "./Drawer.tsx";

afterEach(cleanup);

describe("Drawer", () => {
  it("renders a labelled modal dialog with its content", () => {
    render(
      <Drawer open onClose={() => {}} title="Settings" closeLabel="Close">
        <p>body</p>
      </Drawer>
    );
    const dialog = screen.getByRole("dialog", { name: "Settings" });
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(screen.getByText("body")).toBeTruthy();
  });

  it("closes on Escape, the close button and the backdrop", () => {
    const onClose = vi.fn();
    const { container } = render(
      <Drawer open onClose={onClose} title="T" closeLabel="Close">
        x
      </Drawer>
    );
    fireEvent.keyDown(document, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    fireEvent.click(container.querySelector(".drawer-backdrop")!);
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it("ignores Escape while closed", () => {
    const onClose = vi.fn();
    render(
      <Drawer open={false} onClose={onClose} title="T" closeLabel="Close">
        x
      </Drawer>
    );
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();
  });

  it("is inert while closed and focuses the close button when opened", () => {
    const { rerender, container } = render(
      <Drawer open={false} onClose={() => {}} title="T" closeLabel="Close">
        x
      </Drawer>
    );
    expect(container.querySelector("aside")?.hasAttribute("inert")).toBe(true);

    rerender(
      <Drawer open onClose={() => {}} title="T" closeLabel="Close">
        x
      </Drawer>
    );
    expect(container.querySelector("aside")?.hasAttribute("inert")).toBe(false);
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Close" })
    );
  });

  it("returns focus to the opener when closed", () => {
    const view = (open: boolean) => (
      <>
        <button>opener</button>
        <Drawer open={open} onClose={() => {}} title="T" closeLabel="Close">
          x
        </Drawer>
      </>
    );
    const { rerender } = render(view(false));
    const opener = screen.getByRole("button", { name: "opener" });
    opener.focus();

    rerender(view(true));
    rerender(view(false));

    expect(document.activeElement).toBe(opener);
  });

  it("passes id to the dialog", () => {
    render(
      <Drawer id="d" open onClose={() => {}} title="T" closeLabel="Close">
        x
      </Drawer>
    );
    expect(screen.getByRole("dialog").id).toBe("d");
  });
});
