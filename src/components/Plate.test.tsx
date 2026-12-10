// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import Plate from "./Plate.tsx";

describe("Plate", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders the given plate and country", () => {
    const { container } = render(<Plate plate="AB 123 CD" country="BRASIL" />);
    expect(container.querySelector(".plate-number")?.textContent).toBe(
      "AB 123 CD"
    );
    expect(container.querySelector(".plate-band")?.textContent).toBe("BRASIL");
  });

  it("shows the flag of the plate's country in the band", () => {
    const { container } = render(
      <Plate plate="AB 123 CD" country="BRASIL" code="BR" />
    );
    expect(
      container.querySelector(".plate-band .plate-flag")?.getAttribute("src")
    ).toBe("/flags/BR.svg");
  });

  it("omits the flag when no country code is given", () => {
    const { container } = render(<Plate plate="AB 123 CD" country="BRASIL" />);
    expect(container.querySelector(".plate-flag")).toBeNull();
  });

  it("renders empty when no plate is given", () => {
    const { container } = render(<Plate />);
    expect(container.querySelector(".plate-number")?.textContent).toBe("");
    expect(container.querySelector(".plate-band")?.textContent).toBe("");
  });
});
