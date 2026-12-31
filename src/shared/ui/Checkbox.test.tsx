// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import Checkbox from "./Checkbox.tsx";

afterEach(cleanup);

describe("Checkbox", () => {
  it("shows its label and checked state", () => {
    render(<Checkbox label="Clock" checked onChange={() => {}} />);
    expect((screen.getByLabelText("Clock") as HTMLInputElement).checked).toBe(
      true
    );
  });

  it("reports the new checked state", () => {
    const onChange = vi.fn();
    render(<Checkbox label="Clock" checked={false} onChange={onChange} />);
    fireEvent.click(screen.getByLabelText("Clock"));
    expect(onChange).toHaveBeenCalledWith(true);
  });
});
