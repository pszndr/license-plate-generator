// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import Select from "./Select.tsx";

afterEach(cleanup);

const options = [
  { value: "a", label: "Alpha" },
  { value: "b", label: "Beta" }
];

describe("Select", () => {
  it("shows labelled options with the current value", () => {
    render(
      <Select label="Pick" options={options} value="b" onChange={() => {}} />
    );
    const select = screen.getByLabelText("Pick") as HTMLSelectElement;
    expect(select.value).toBe("b");
    expect(Array.from(select.options).map(o => o.textContent)).toEqual([
      "Alpha",
      "Beta"
    ]);
  });

  it("reports the chosen value", () => {
    const onChange = vi.fn();
    render(
      <Select label="Pick" options={options} value="a" onChange={onChange} />
    );
    fireEvent.change(screen.getByLabelText("Pick"), { target: { value: "b" } });
    expect(onChange).toHaveBeenCalledWith("b");
  });
});
