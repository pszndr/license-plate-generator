// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useLatestPlate } from "./useLatestPlate.ts";

const socket = vi.hoisted(() => {
  const handlers = new Map<string, (...args: unknown[]) => void>();
  return {
    handlers,
    connected: false,
    emit: vi.fn(),
    on: (event: string, handler: (...args: unknown[]) => void) => {
      handlers.set(event, handler);
    },
    off: (event: string, handler: (...args: unknown[]) => void) => {
      if (handlers.get(event) === handler) handlers.delete(event);
    }
  };
});

vi.mock("socket.io-client", () => ({ io: () => socket }));

const plate = (text: string) => ({
  plate: text,
  country: "BRASIL",
  code: "BR",
  backgroundColor: "hsl(0, 65%, 82%)"
});

describe("useLatestPlate", () => {
  beforeEach(() => {
    socket.connected = false;
    vi.stubGlobal(
      "fetch",
      vi.fn(() => {
        throw new Error("fetch must not be called");
      })
    );
  });

  afterEach(() => {
    cleanup();
    socket.handlers.clear();
    socket.emit.mockClear();
    vi.unstubAllGlobals();
  });

  it("shows the plate from the generate event without fetching", () => {
    const { result } = renderHook(() => useLatestPlate());
    act(() => socket.handlers.get("generate")?.(plate("ABC 123")));
    expect(result.current.plate).toBe("ABC 123");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("replaces the plate after a reconnect", () => {
    const { result } = renderHook(() => useLatestPlate());
    act(() => socket.handlers.get("generate")?.(plate("ABC 123")));
    act(() => socket.handlers.get("disconnect")?.());
    act(() => socket.handlers.get("generate")?.(plate("XYZ 987")));
    expect(result.current.plate).toBe("XYZ 987");
  });

  it("counts the time left from this browser's clock", () => {
    vi.spyOn(Date, "now").mockReturnValue(1000);
    const { result } = renderHook(() => useLatestPlate());
    act(() =>
      socket.handlers.get("nextPlate")?.({
        remainingMs: 3000,
        intervalSeconds: 5
      })
    );
    expect(result.current.nextPlate).toEqual({
      deadline: 4000,
      intervalSeconds: 5
    });
    vi.restoreAllMocks();
  });

  it("drops the next plate time on disconnect", () => {
    const { result } = renderHook(() => useLatestPlate());
    act(() =>
      socket.handlers.get("nextPlate")?.({
        remainingMs: 3000,
        intervalSeconds: 5
      })
    );
    act(() => socket.handlers.get("disconnect")?.());
    expect(result.current.nextPlate).toBeNull();
  });

  it("requests state when mounted on an already-connected socket", () => {
    socket.connected = true;
    socket.emit.mockImplementation(event => {
      if (event === "requestState")
        socket.handlers.get("generate")?.(plate("REQ 001"));
    });
    const { result } = renderHook(() => useLatestPlate());
    expect(socket.emit).toHaveBeenCalledWith("requestState");
    expect(result.current.plate).toBe("REQ 001");
  });

  it("does not request state when the socket is not connected", () => {
    renderHook(() => useLatestPlate());
    expect(socket.emit).not.toHaveBeenCalled();
  });
});
