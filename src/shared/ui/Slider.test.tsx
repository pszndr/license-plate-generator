// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import Slider from "./Slider.tsx";

afterEach(cleanup);

function setup(onCommit = vi.fn()) {
  render(
    <Slider label="Level" min={1} max={60} value={5} onCommit={onCommit} />
  );
  return {
    onCommit,
    input: screen.getByLabelText("Level") as HTMLInputElement
  };
}

describe("Slider", () => {
  it("exposes its range and value", () => {
    const { input } = setup();
    expect(input.min).toBe("1");
    expect(input.max).toBe("60");
    expect(input.value).toBe("5");
  });

  it("follows the drag locally and commits once on release", () => {
    const { input, onCommit } = setup();
    fireEvent.change(input, { target: { value: "40" } });
    fireEvent.change(input, { target: { value: "30" } });
    expect(input.value).toBe("30");
    expect(onCommit).not.toHaveBeenCalled();

    fireEvent.pointerUp(input);
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit).toHaveBeenCalledWith(30);
  });

  it("commits on keyboard release and on blur, but only once", () => {
    const { input, onCommit } = setup();
    fireEvent.change(input, { target: { value: "9" } });
    fireEvent.keyUp(input);
    fireEvent.blur(input);
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit).toHaveBeenCalledWith(9);
  });

  it("drops the drag when the pointer is cancelled", () => {
    const { input, onCommit } = setup();
    fireEvent.change(input, { target: { value: "40" } });
    fireEvent.pointerCancel(input);
    fireEvent.blur(input);
    expect(input.value).toBe("5");
    expect(onCommit).not.toHaveBeenCalled();
  });

  it("does not commit an unchanged value", () => {
    const { input, onCommit } = setup();
    fireEvent.change(input, { target: { value: "8" } });
    fireEvent.change(input, { target: { value: "5" } });
    fireEvent.pointerUp(input);
    expect(onCommit).not.toHaveBeenCalled();
  });

  it("shows a formatted value readout, following the drag", () => {
    render(
      <Slider
        label="Time"
        min={1}
        max={60}
        value={5}
        formatValue={v => `${v} s`}
        onCommit={() => {}}
      />
    );
    expect(screen.getByText("5 s")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Time"), {
      target: { value: "20" }
    });
    expect(screen.getByText("20 s")).toBeTruthy();
  });
});
