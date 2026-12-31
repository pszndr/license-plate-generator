// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PlateHistoryEntry } from "../../shared/api/api.ts";
import { usePlateHistory } from "./usePlateHistory.ts";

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

vi.mock("../../shared/api/socket.ts", () => ({ getSocket: () => socket }));

const entry = (id: number): PlateHistoryEntry => ({
  id,
  plate: `P${id}`,
  code: "BR",
  country: "BRASIL",
  backgroundColor: "hsl(0, 65%, 82%)",
  generatedAt: "2030-01-02T03:04:05Z"
});
const send = (...ids: number[]) =>
  act(() => socket.handlers.get("history")?.(ids.map(entry)));

describe("usePlateHistory", () => {
  beforeEach(() => {
    socket.connected = false;
  });

  afterEach(() => {
    cleanup();
    socket.handlers.clear();
    socket.emit.mockClear();
  });

  it("requests state when mounted on a connected socket", () => {
    socket.connected = true;
    renderHook(() => usePlateHistory());
    expect(socket.emit).toHaveBeenCalledWith("requestState");
  });

  it("does not request state when not connected", () => {
    renderHook(() => usePlateHistory());
    expect(socket.emit).not.toHaveBeenCalled();
  });

  it("replaces the list on a history event", () => {
    const { result } = renderHook(() => usePlateHistory());
    send(2, 1);
    expect(result.current.history.map(item => item.id)).toEqual([2, 1]);
  });

  it("does not flag the snapshot received after a reconnect", () => {
    const { result } = renderHook(() => usePlateHistory());
    send(1);
    act(() => socket.handlers.get("connect")?.());
    send(5, 4);
    expect(result.current.newEntryId).toBeUndefined();
  });

  it("flags only a genuinely new first entry", () => {
    const { result } = renderHook(() => usePlateHistory());
    send(1);
    expect(result.current.newEntryId).toBeUndefined();
    send(2, 1);
    expect(result.current.newEntryId).toBe(2);
    send(2, 1);
    expect(result.current.newEntryId).toBeUndefined();
  });
});
