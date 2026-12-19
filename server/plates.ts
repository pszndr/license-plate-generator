import RandExp from "randexp";

import PlateFormats from "./PlateFormats.ts";

export const plateFormatNames = Object.keys(PlateFormats);

export type GeneratedPlate = {
  plate: string;
  country: string;
  code: string;
  backgroundColor: string;
};

// Pastel: fixed saturation and high lightness keep every color light.
export function randomPastelColor(): string {
  const hue = Math.floor(Math.random() * 360);
  return `hsl(${hue}, 65%, 82%)`;
}

// Each format is picked with probability weight / sum(weights). Formats with
// no weight or a weight of 0 are never picked.
const DUPLICATE_RETRIES = 10;

// Wraps a plate source so consecutive calls never return the same plate text
// while another can be drawn. After DUPLICATE_RETRIES collisions the candidate
// is returned anyway, so the wrapper always terminates.
export function createDuplicateGuard(
  generateOne: () => GeneratedPlate,
  previousPlate?: string
): () => GeneratedPlate {
  let lastPlate = previousPlate;
  return () => {
    let candidate = generateOne();
    for (
      let attempt = 0;
      attempt < DUPLICATE_RETRIES && candidate.plate === lastPlate;
      attempt++
    ) {
      candidate = generateOne();
    }
    lastPlate = candidate.plate;
    return candidate;
  };
}

export function createPlateGenerator(
  formats: readonly string[],
  weights: Readonly<Record<string, number>>,
  previousPlate?: string
): () => GeneratedPlate {
  if (formats.length === 0) {
    throw new Error("At least one plate format is required");
  }

  const generators = formats
    .map(format => ({
      code: format,
      country: PlateFormats[format].country,
      generator: new RandExp(PlateFormats[format].pattern),
      weight: weights[format] ?? 0
    }))
    .filter(entry => entry.weight > 0);

  const totalWeight = generators.reduce((sum, entry) => sum + entry.weight, 0);
  if (totalWeight === 0) {
    throw new Error(
      "At least one selected plate format needs a weight above 0"
    );
  }

  const pickFormat = () => {
    let threshold = Math.random() * totalWeight;
    for (const entry of generators) {
      threshold -= entry.weight;
      if (threshold < 0) return entry;
    }
    return generators[generators.length - 1];
  };

  const generateOne = () => {
    const { code, country, generator } = pickFormat();
    return {
      plate: generator.gen(),
      country,
      code,
      backgroundColor: randomPastelColor()
    };
  };
  return createDuplicateGuard(generateOne, previousPlate);
}
