import { afterEach, describe, expect, it, vi } from "vitest";

import PlateFormats from "./PlateFormats.ts";
import { createDuplicateGuard, createPlateGenerator } from "./plates.ts";
import type { GeneratedPlate } from "../shared/protocol.ts";

describe("createPlateGenerator", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("only generates plates matching the selected formats", () => {
    const formats = ["AR", "UY"];
    const generate = createPlateGenerator(formats, { AR: 100, UY: 100 });

    for (let i = 0; i < 100; i++) {
      const { plate } = generate();
      const matches = formats.some(format =>
        new RegExp(`^${PlateFormats[format].pattern.source}$`).test(plate)
      );
      expect(matches, plate).toBe(true);
    }
  });

  it("returns the country name of the chosen format", () => {
    const generate = createPlateGenerator(["UY"], { UY: 100 });
    expect(generate()).toEqual({
      plate: expect.any(String),
      country: "URUGUAY",
      code: "UY",
      backgroundColor: expect.any(String)
    });
  });

  it("generates Bolivian plates in the AB 12345 format", () => {
    const generate = createPlateGenerator(["BO"], { BO: 100 });
    for (let i = 0; i < 20; i++) {
      const { plate, country } = generate();
      expect(plate).toMatch(/^[A-Z]{2} \d{5}$/);
      expect(country).toBe("BOLIVIA");
    }
  });

  it("requires at least one format", () => {
    expect(() => createPlateGenerator([], {})).toThrow();
  });

  it("requires at least one selected format with a weight above 0", () => {
    expect(() => createPlateGenerator(["AR", "UY"], { AR: 0 })).toThrow();
  });

  it("never picks a format with a weight of 0", () => {
    const generate = createPlateGenerator(["AR", "UY"], { AR: 0, UY: 50 });
    for (let i = 0; i < 100; i++) {
      expect(generate().code).toBe("UY");
    }
  });

  it("picks each format in proportion to its weight", () => {
    // AR owns the first 25% of the random range and BR the remaining 75%.
    const random = vi.spyOn(Math, "random");
    const generate = createPlateGenerator(["AR", "BR"], { AR: 25, BR: 75 });

    random.mockReturnValueOnce(0.1);
    expect(generate().code).toBe("AR");
    random.mockReturnValueOnce(0.3);
    expect(generate().code).toBe("BR");
    random.mockReturnValueOnce(0.99);
    expect(generate().code).toBe("BR");
  });

  it("gives each generated plate a light pastel background", () => {
    const generate = createPlateGenerator(["UY"], { UY: 100 });
    const { backgroundColor } = generate();
    expect(backgroundColor).toMatch(/^hsl\(\d+, 65%, 82%\)$/);
  });

  it("never generates the same plate twice in a row", () => {
    const generate = createPlateGenerator(["UY"], { UY: 100 });
    let previous = "";
    for (let i = 0; i < 500; i++) {
      const { plate } = generate();
      expect(plate).not.toBe(previous);
      previous = plate;
    }
  });
});

describe("createDuplicateGuard", () => {
  const plate = (text: string): GeneratedPlate => ({
    plate: text,
    country: "TEST",
    code: "TT",
    backgroundColor: "hsl(0, 65%, 82%)"
  });

  it("never returns the same plate twice in a row", () => {
    const sequence = [plate("A"), plate("A"), plate("B")];
    let i = 0;
    const guarded = createDuplicateGuard(() => sequence[i++]);
    expect(guarded().plate).toBe("A");
    expect(guarded().plate).toBe("B");
  });

  it("avoids a seeded previous plate", () => {
    const sequence = [plate("Z"), plate("W")];
    let i = 0;
    const guarded = createDuplicateGuard(() => sequence[i++], "Z");
    expect(guarded().plate).toBe("W");
  });

  it("gives up and terminates when the retry cap is exhausted", () => {
    const generateOne = vi.fn(() => plate("Z"));
    const guarded = createDuplicateGuard(generateOne, "Z");
    expect(guarded().plate).toBe("Z");
    expect(generateOne).toHaveBeenCalledTimes(11);
  });
});
