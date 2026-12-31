// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import IconButton from "./IconButton.tsx";

afterEach(cleanup);

describe("IconButton", () => {
  it("is a button named by its label and fires onClick", () => {
    const onClick = vi.fn();
    render(<IconButton icon="close" label="Close" onClick={onClick} />);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("does not submit forms by default", () => {
    render(<IconButton icon="close" label="Close" />);
    expect(screen.getByRole("button").getAttribute("type")).toBe("button");
  });

  it("forwards extra attributes and the ref", () => {
    const ref = { current: null as HTMLButtonElement | null };
    render(
      <IconButton
        ref={ref}
        icon="settings"
        label="Open"
        aria-expanded={true}
        aria-controls="x"
      />
    );
    const button = screen.getByRole("button", { name: "Open" });
    expect(ref.current).toBe(button);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(button.getAttribute("aria-controls")).toBe("x");
  });
});
