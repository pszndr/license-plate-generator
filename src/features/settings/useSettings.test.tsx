// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  SettingsAuthError,
  SettingsRequestError,
  SettingsValidationError,
  type SettingsPayload
} from "../../shared/api/api.ts";
import i18next from "../../app/i18n.ts";
import { useSettings } from "./useSettings.ts";

const api = vi.hoisted(() => ({
  fetchSettings: vi.fn(),
  updateSettings: vi.fn()
}));

vi.mock("../../shared/api/api.ts", async importOriginal => ({
  ...(await importOriginal<typeof import("../../shared/api/api.ts")>()),
  fetchSettings: api.fetchSettings,
  updateSettings: api.updateSettings
}));
const socket = vi.hoisted(() => ({ on: vi.fn(), off: vi.fn() }));
vi.mock("../../shared/api/socket.ts", () => ({ getSocket: () => socket }));

const serverState: SettingsPayload = {
  instanceId: "server-1",
  revision: 0,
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
      .mockResolvedValueOnce(serverState);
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
    api.updateSettings.mockResolvedValue(serverState);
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
      .mockRejectedValueOnce(new SettingsRequestError(429));
    vi.mocked(window.prompt).mockReturnValue("s3cret");
    const { result } = await setup();

    await act(() => result.current.saveInterval(10));

    expect(sessionStorage.getItem("settingsToken")).toBe("s3cret");
    expect(result.current.error).toBe(
      "Too many changes in a short time. Try again later."
    );
  });

  const at = (revision: number, changes: Partial<SettingsPayload>) => ({
    ...serverState,
    revision,
    ...changes
  });

  const broadcast = (payload: SettingsPayload) =>
    act(() => socket.on.mock.calls.at(-1)![1](payload));

  it("sends saves one at a time, in order, keeping pending changes on screen", async () => {
    let finish: (value: SettingsPayload) => void = () => {};
    api.updateSettings
      .mockReturnValueOnce(
        new Promise<SettingsPayload>(resolve => (finish = resolve))
      )
      .mockResolvedValueOnce(at(3, { interval: 20, language: "es" }));
    const { result } = await setup();

    let saves: Promise<void>;
    await act(async () => {
      void result.current.saveInterval(10);
      saves = result.current.saveInterval(20);
    });
    broadcast(at(1, { language: "es" }));
    expect(api.updateSettings).toHaveBeenCalledTimes(1);
    expect(result.current.settings?.interval).toBe(20);

    await act(async () => {
      finish(at(2, { interval: 10, language: "es" }));
      await saves;
    });
    expect(api.updateSettings).toHaveBeenCalledTimes(2);
    expect(result.current.settings?.interval).toBe(20);
    expect(result.current.settings?.language).toBe("es");
  });

  it("prompts only once for saves made before the token was known", async () => {
    api.updateSettings
      .mockRejectedValueOnce(new SettingsAuthError())
      .mockResolvedValue(serverState);
    vi.mocked(window.prompt).mockReturnValue("s3cret");
    const { result } = await setup();

    await act(async () => {
      void result.current.saveInterval(10);
      await result.current.saveInterval(20);
    });

    expect(window.prompt).toHaveBeenCalledTimes(1);
    expect(api.updateSettings).toHaveBeenLastCalledWith(
      { interval: 20 },
      "s3cret"
    );
  });

  it("never replaces newer settings with older ones from the same server", async () => {
    const { result } = await setup();

    broadcast(at(2, { interval: 30 }));
    broadcast(at(1, { interval: 10 }));
    expect(result.current.settings?.interval).toBe(30);

    broadcast(at(0, { instanceId: "server-2", interval: 7 }));
    expect(result.current.settings?.interval).toBe(7);
  });

  it.each([
    ["a network failure", new TypeError("x"), "Could not reach the server"],
    ["a server error", new SettingsRequestError(500), "Could not save settings"]
  ])("describes %s in the chosen language", async (_label, error, text) => {
    api.updateSettings.mockRejectedValue(error);
    const { result } = await setup();

    await act(() => result.current.saveInterval(10));

    expect(result.current.error).toBe(text);
  });

  it("translates an error again when the language changes", async () => {
    api.updateSettings.mockRejectedValue(
      new SettingsValidationError({ key: "validation.noActiveWeight" })
    );
    const { result } = await setup();
    await act(() => result.current.saveInterval(10));
    const english = result.current.error;

    await broadcast(at(1, { language: "es" }));

    expect(result.current.error).not.toBe(english);
    expect(result.current.error).toContain("Al menos");
  });

  it("ignores a first fetch that resolves after a newer broadcast", async () => {
    let resolve: (value: SettingsPayload) => void = () => {};
    api.fetchSettings.mockReturnValue(
      new Promise<SettingsPayload>(done => (resolve = done))
    );
    const { result } = await setup();

    act(() =>
      socket.on.mock.calls.at(-1)![1]({
        ...serverState,
        revision: 1,
        interval: 9
      })
    );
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
