// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SettingsAuthError, type SettingsPayload } from "../api.ts";
import i18next from "../i18n.ts";
import { useSettings } from "./useSettings.ts";

const api = vi.hoisted(() => ({
  fetchSettings: vi.fn(),
  updateSettings: vi.fn()
}));

vi.mock("../api.ts", async importOriginal => ({
  ...(await importOriginal<typeof import("../api.ts")>()),
  fetchSettings: api.fetchSettings,
  updateSettings: api.updateSettings
}));
const socket = vi.hoisted(() => ({ on: vi.fn(), off: vi.fn() }));
vi.mock("../socket.ts", () => ({ getSocket: () => socket }));

const serverState: SettingsPayload = {
  formats: [],
  languages: ["pt-BR", "es", "en-US"],
  language: "en-US",
  weights: {},
  interval: 5,
  clockOnPlateChange: false
};

describe("useSettings token flow", () => {
  beforeEach(async () => {
    await i18next.changeLanguage("en-US");
    sessionStorage.clear();
    api.fetchSettings.mockReset().mockResolvedValue(serverState);
    api.updateSettings.mockReset();
    vi.spyOn(window, "prompt");
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  async function setup() {
    const hook = renderHook(() => useSettings());
    await act(async () => {});
    return hook;
  }

  it("prompts on 401, retries once with the token and stores it", async () => {
    api.updateSettings
      .mockRejectedValueOnce(new SettingsAuthError())
      .mockResolvedValueOnce(undefined);
    vi.mocked(window.prompt).mockReturnValue("s3cret");
    const { result } = await setup();

    await act(() => result.current.saveInterval(10));

    expect(window.prompt).toHaveBeenCalledWith("Settings token:");
    expect(api.updateSettings).toHaveBeenCalledTimes(2);
    expect(api.updateSettings).toHaveBeenLastCalledWith(
      { interval: 10 },
      "s3cret"
    );
    expect(sessionStorage.getItem("settingsToken")).toBe("s3cret");
    expect(result.current.error).toBeNull();
  });

  it("sends the stored token without prompting", async () => {
    sessionStorage.setItem("settingsToken", "s3cret");
    api.updateSettings.mockResolvedValue(undefined);
    const { result } = await setup();

    await act(() => result.current.saveInterval(10));

    expect(api.updateSettings).toHaveBeenCalledWith({ interval: 10 }, "s3cret");
    expect(window.prompt).not.toHaveBeenCalled();
  });

  it("shows the translated error and reverts when the prompt is cancelled", async () => {
    api.updateSettings.mockRejectedValue(new SettingsAuthError());
    vi.mocked(window.prompt).mockReturnValue(null);
    const { result } = await setup();

    await act(() => result.current.saveInterval(10));

    expect(api.updateSettings).toHaveBeenCalledTimes(1);
    expect(result.current.error).toBe("Could not save settings");
    expect(result.current.settings?.interval).toBe(5);
  });

  it("keeps the token and shows the real error when the retry is invalid", async () => {
    api.updateSettings
      .mockRejectedValueOnce(new SettingsAuthError())
      .mockRejectedValueOnce(new Error("Too many settings updates"));
    vi.mocked(window.prompt).mockReturnValue("s3cret");
    const { result } = await setup();

    await act(() => result.current.saveInterval(10));

    expect(sessionStorage.getItem("settingsToken")).toBe("s3cret");
    expect(result.current.error).toBe("Too many settings updates");
  });

  it("keeps a pending change over broadcasts and other failures", async () => {
    let finish = () => {};
    api.updateSettings
      .mockReturnValueOnce(new Promise<void>(resolve => (finish = resolve)))
      .mockRejectedValueOnce(new Error("nope"));
    const { result } = await setup();
    const broadcast = socket.on.mock.calls.at(-1)![1];

    let first: Promise<void>;
    act(() => {
      first = result.current.saveInterval(10);
    });
    act(() => broadcast({ ...serverState, language: "es" }));
    expect(result.current.settings?.interval).toBe(10);
    await act(() => result.current.saveClockOnPlateChange(true));
    expect(result.current.settings?.interval).toBe(10);
    expect(result.current.settings?.clockOnPlateChange).toBe(false);

    act(() => broadcast({ ...serverState, interval: 10 }));
    await act(async () => {
      finish();
      await first;
    });
    expect(result.current.settings?.interval).toBe(10);
  });

  it("ignores a first fetch that resolves after a newer broadcast", async () => {
    let resolve: (value: SettingsPayload) => void = () => {};
    api.fetchSettings.mockReturnValue(
      new Promise<SettingsPayload>(done => (resolve = done))
    );
    const { result } = await setup();

    act(() => socket.on.mock.calls.at(-1)![1]({ ...serverState, interval: 9 }));
    await act(async () => resolve(serverState));

    expect(result.current.settings?.interval).toBe(9);
  });

  it("shows the translated error and reverts when the retry fails", async () => {
    api.updateSettings.mockRejectedValue(new SettingsAuthError());
    vi.mocked(window.prompt).mockReturnValue("wrong");
    const { result } = await setup();

    await act(() => result.current.saveInterval(10));

    expect(api.updateSettings).toHaveBeenCalledTimes(2);
    expect(window.prompt).toHaveBeenCalledTimes(1);
    expect(result.current.error).toBe("Could not save settings");
    expect(result.current.settings?.interval).toBe(5);
  });
});
