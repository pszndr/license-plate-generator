import { describe, expect, it } from "vitest";

import { LANGUAGES } from "../../../shared/limits.ts";

const files = import.meta.glob<object>("./*/translation.json", {
  eager: true,
  import: "default"
});
const locales = Object.fromEntries(
  Object.entries(files).map(([file, content]) => [file.split("/")[1], content])
);

function keys(node: object, prefix = ""): string[] {
  return Object.entries(node)
    .flatMap(([key, value]) =>
      typeof value === "object"
        ? keys(value, `${prefix}${key}.`)
        : [`${prefix}${key}`]
    )
    .sort();
}

// Placeholders must match too, or a value silently goes missing.
function placeholders(node: object): string[] {
  return (
    JSON.stringify(node)
      .match(/{{\w+}}/g)
      ?.sort() ?? []
  );
}

describe("locales", () => {
  it("has one folder per supported language", () => {
    expect(Object.keys(locales).sort()).toEqual([...LANGUAGES].sort());
  });

  it.each(LANGUAGES)(
    "gives %s the same keys and placeholders as pt-BR",
    name => {
      expect(keys(locales[name])).toEqual(keys(locales["pt-BR"]));
      expect(placeholders(locales[name])).toEqual(
        placeholders(locales["pt-BR"])
      );
    }
  );
});
