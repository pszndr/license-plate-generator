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
    expect(container.querySelector(".plate-country")?.textContent).toBe(
      "BRASIL"
    );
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
    expect(container.querySelector(".plate-country")?.textContent).toBe("");
  });
  it("spells the logo Mercosul on Brazilian plates", () => {
    const { container } = render(
      <Plate plate="AB 123 CD" country="BRASIL" code="BR" />
    );
    expect(
      container.querySelector(".plate-logo")?.getAttribute("aria-label")
    ).toBe("Mercosul");
  });

  it("spells the logo Mercosur on the other plates", () => {
    const { container } = render(
      <Plate plate="AB 12345" country="BOLIVIA" code="BO" />
    );
    expect(
      container.querySelector(".plate-logo")?.getAttribute("aria-label")
    ).toBe("Mercosur");
  });

  it("shows the QR code and BR inscription only on Brazilian plates", () => {
    const { container } = render(
      <Plate plate="ABC1D23" country="BRASIL" code="BR" />
    );
    expect(container.querySelector(".plate-qr")).not.toBeNull();
    expect(container.querySelector(".plate-br")?.textContent).toBe("BR");

    cleanup();
    const other = render(
      <Plate plate="AB 12345" country="BOLIVIA" code="BO" />
    );
    expect(other.container.querySelector(".plate-qr")).toBeNull();
    expect(other.container.querySelector(".plate-br")).toBeNull();
  });
});
