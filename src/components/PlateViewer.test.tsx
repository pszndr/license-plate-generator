// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import i18next from "../i18n.ts";
import PlateViewer from "./PlateViewer.tsx";

const socket = vi.hoisted(() => {
  const handlers = new Map<string, (...args: unknown[]) => void>();
  return {
    handlers,
    on: (event: string, handler: (...args: unknown[]) => void) => {
      handlers.set(event, handler);
    },
    off: (event: string, handler: (...args: unknown[]) => void) => {
      if (handlers.get(event) === handler) handlers.delete(event);
    }
  };
});

vi.mock("socket.io-client", () => ({ io: () => socket }));

describe("PlateViewer", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn((url: RequestInfo | URL) =>
        Promise.resolve(
          new Response(
            JSON.stringify(
              String(url).startsWith("/api/settings")
                ? { formats: [], languages: [], language: "pt-BR", weights: {} }
                : { latestPlate: { plate: "", country: "" } }
            )
          )
        )
      )
    );
  });

  afterEach(async () => {
    cleanup();
    socket.handlers.clear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    await i18next.changeLanguage("pt-BR");
  });

  it("shows the background color sent with each generated plate", async () => {
    const { container } = render(<PlateViewer />);
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    const viewer = container.querySelector<HTMLElement>(".plate-viewer")!;

    act(() => {
      socket.handlers.get("generate")?.({
        plate: "ABC 123",
        country: "BRASIL",
        backgroundColor: "hsl(120, 65%, 82%)"
      });
    });
    expect(viewer.style.backgroundColor).toBe("rgb(179, 239, 179)");

    act(() => {
      socket.handlers.get("generate")?.({
        plate: "DEF 456",
        country: "BRASIL",
        backgroundColor: "hsl(0, 65%, 82%)"
      });
    });
    expect(viewer.style.backgroundColor).toBe("rgb(239, 179, 179)");
  });

  it("displays the timestamp sent by the server, not the browser clock", () => {
    render(<PlateViewer />);
    act(() => {
      socket.handlers.get("serverTime")?.({
        instant: "2030-01-02T03:04:05Z",
        timeZone: "UTC"
      });
    });
    expect(screen.getByText("02/01/2030, 03:04:05 UTC")).toBeTruthy();

    act(() => {
      socket.handlers.get("disconnect")?.();
    });
    expect(screen.getByText("Hora do servidor indisponível")).toBeTruthy();
  });

  it("formats the timestamp in the language chosen on the server", async () => {
    render(<PlateViewer />);
    await act(async () => {});
    act(() => {
      socket.handlers.get("serverTime")?.({
        instant: "2030-01-02T03:04:05Z",
        timeZone: "UTC"
      });
    });

    act(() => {
      socket.handlers.get("settings")?.({
        formats: [],
        languages: ["pt-BR", "es", "en-US"],
        language: "en-US",
        weights: {}
      });
    });

    expect(await screen.findByText("01/02/2030, 03:04:05 AM UTC")).toBeTruthy();
    expect(document.documentElement.lang).toBe("en-US");
  });

  it("does not replace a newly generated plate with a stale API response", async () => {
    let respond: (value: Response) => void = () => {};
    const latestFetch = new Promise<Response>(resolve => {
      respond = resolve;
    });
    vi.mocked(fetch).mockImplementation((url: RequestInfo | URL) =>
      String(url) === "/api/latest"
        ? latestFetch
        : Promise.resolve(
            new Response(
              JSON.stringify({
                formats: [],
                languages: [],
                language: "pt-BR",
                weights: {}
              })
            )
          )
    );
    render(<PlateViewer />);

    act(() => {
      socket.handlers.get("generate")?.({
        plate: "NEW 123",
        country: "BRASIL"
      });
    });
    await act(async () => {
      respond(
        new Response(
          JSON.stringify({
            latestPlate: { plate: "OLD 123", country: "BRASIL" }
          })
        )
      );
    });

    expect(screen.getByText("NEW 123")).toBeTruthy();
  });
});
