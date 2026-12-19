import { describe, expect, it } from "vitest";

import { createPlateHistory } from "./history.ts";

describe("createPlateHistory", () => {
  it("keeps the most recent items, newest first", () => {
    const history = createPlateHistory<number>(20);
    for (let i = 1; i <= 30; i++) history.add(i);
    const all = history.all();
    expect(all).toHaveLength(20);
    expect(all[0]).toBe(30);
    expect(all[19]).toBe(11);
  });

  it("returns a copy that does not affect the history", () => {
    const history = createPlateHistory<string>(5);
    history.add("a");
    history.all().push("b");
    expect(history.all()).toEqual(["a"]);
  });

  it("works below the limit", () => {
    const history = createPlateHistory<string>(5);
    history.add("a");
    history.add("b");
    expect(history.all()).toEqual(["b", "a"]);
  });
});
