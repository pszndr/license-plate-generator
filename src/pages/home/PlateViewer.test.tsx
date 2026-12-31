// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import i18next from "../../app/i18n.ts";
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

const send = (event: string, payload?: unknown) =>
  act(() => {
    socket.handlers.get(event)?.(payload);
  });

const plateEntry = (
  id: number,
  plate: string,
  backgroundColor: string,
  generatedAt = "2030-01-02T03:04:05Z"
) => ({
  id,
  plate,
  country: "BRASIL",
  code: "BR",
  backgroundColor,
  generatedAt
});

const ringStyle = () =>
  document.querySelector<SVGElement>(".countdown-ring-progress")!.style;
const viewer = () => document.querySelector<HTMLElement>(".plate-viewer")!;
const plateNumber = () =>
  document.querySelector(".plate-number")?.textContent ?? "";
const historyPlates = () =>
  [...document.querySelectorAll(".plate-history-plate")].map(
    el => el.textContent
  );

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
    vi.useRealTimers();
    socket.handlers.clear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    await i18next.changeLanguage("pt-BR");
  });

  it("shows the background color sent with each generated plate", async () => {
    const { container } = render(<PlateViewer />);
    await waitFor(() => expect(fetch).toHaveBeenCalledWith("/api/settings"));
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

  it("counts down to the server's due time", () => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    vi.setSystemTime(new Date("2030-01-02T03:04:00Z"));
    render(<PlateViewer />);

    send("nextPlate", { remainingMs: 4000, intervalSeconds: 10 });
    const ring = screen.getByRole("progressbar");
    expect(ring.getAttribute("aria-valuemax")).toBe("10");
    expect(ring.getAttribute("aria-valuenow")).toBe("4");

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(ring.getAttribute("aria-valuenow")).toBe("3");
  });

  it("rounds the seconds left up, so it reads 1 until the plate is due", () => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    vi.setSystemTime(new Date("2030-01-02T03:04:00Z"));
    render(<PlateViewer />);

    send("nextPlate", { remainingMs: 500, intervalSeconds: 10 });

    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe(
      "1"
    );
  });

  it("never draws the ring past full, even if the due time is later than the interval", () => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    vi.setSystemTime(new Date("2030-01-02T03:04:00Z"));
    render(<PlateViewer />);

    send("nextPlate", { remainingMs: 30000, intervalSeconds: 10 });

    expect(ringStyle().animationDelay).toBe("0ms");
  });

  it("starts the ring part of the way through and freezes it while paused", () => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    render(<PlateViewer />);
    send("generate", { plate: "ABC 123", country: "BRASIL", code: "BR" });
    send("nextPlate", { remainingMs: 7000, intervalSeconds: 10 });
    expect(ringStyle().animationDelay).toBe("-3000ms");
    expect(ringStyle().animationPlayState).toBe("running");

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Pausar atualizações" })
    );
    expect(ringStyle().animationDelay).toBe("-5000ms");
    expect(ringStyle().animationPlayState).toBe("paused");
  });

  it("has a main landmark with a heading", () => {
    render(<PlateViewer />);
    expect(screen.getByRole("main")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      "Gerador de placas"
    );
  });

  it("cannot pause before the first plate arrives", () => {
    render(<PlateViewer />);
    const pause = () =>
      screen.getByRole<HTMLButtonElement>("button", {
        name: "Pausar atualizações"
      });
    expect(pause().disabled).toBe(true);

    send("generate", { plate: "ABC 123", country: "BRASIL", code: "BR" });
    expect(pause().disabled).toBe(false);
  });

  it("does not replay the new-entry animation on resume", () => {
    render(<PlateViewer />);
    send("generate", { plate: "DEF 456", country: "BRASIL", code: "BR" });
    send("history", [plateEntry(1, "ABC 123", "hsl(120, 65%, 82%)")]);
    send("history", [plateEntry(2, "DEF 456", "hsl(0, 65%, 82%)")]);

    fireEvent.click(
      screen.getByRole("button", { name: "Pausar atualizações" })
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Retomar atualizações" })
    );

    expect(document.querySelector(".plate-history-item--new")).toBeNull();
  });

  it("does not replay the new-entry animation while paused", () => {
    render(<PlateViewer />);
    send("generate", {
      plate: "ABC 123",
      country: "BRASIL",
      code: "BR",
      backgroundColor: "hsl(120, 65%, 82%)"
    });
    send("history", [plateEntry(1, "ABC 123", "hsl(120, 65%, 82%)")]);
    send("generate", {
      plate: "DEF 456",
      country: "BRASIL",
      code: "BR",
      backgroundColor: "hsl(0, 65%, 82%)"
    });
    send("history", [
      plateEntry(2, "DEF 456", "hsl(0, 65%, 82%)"),
      plateEntry(1, "ABC 123", "hsl(120, 65%, 82%)")
    ]);
    expect(document.querySelector(".plate-history-item--new")).not.toBeNull();

    fireEvent.click(
      screen.getByRole("button", { name: "Pausar atualizações" })
    );

    expect(document.querySelector(".plate-history-item--new")).toBeNull();
  });

  it("choosing a history entry while paused keeps the frozen history", () => {
    render(<PlateViewer />);
    send("serverTime", { instant: "2030-01-02T03:04:05Z", timeZone: "UTC" });
    send("generate", {
      plate: "ABC 123",
      country: "BRASIL",
      code: "BR",
      backgroundColor: "hsl(120, 65%, 82%)"
    });
    send("history", [plateEntry(1, "ABC 123", "hsl(120, 65%, 82%)")]);
    send("generate", {
      plate: "DEF 456",
      country: "BRASIL",
      code: "BR",
      backgroundColor: "hsl(0, 65%, 82%)"
    });
    send("history", [
      plateEntry(2, "DEF 456", "hsl(0, 65%, 82%)"),
      plateEntry(1, "ABC 123", "hsl(120, 65%, 82%)")
    ]);
    fireEvent.click(
      screen.getByRole("button", { name: "Pausar atualizações" })
    );

    send("serverTime", { instant: "2030-01-02T03:04:09Z", timeZone: "UTC" });
    send("generate", {
      plate: "GHI 789",
      country: "BRASIL",
      code: "BR",
      backgroundColor: "hsl(240, 65%, 82%)"
    });
    send("history", [
      plateEntry(3, "GHI 789", "hsl(240, 65%, 82%)"),
      plateEntry(2, "DEF 456", "hsl(0, 65%, 82%)"),
      plateEntry(1, "ABC 123", "hsl(120, 65%, 82%)")
    ]);
    fireEvent.click(
      document.querySelectorAll("li")[1].querySelector("button")!
    );

    expect(plateNumber()).toBe("ABC 123");
    expect(screen.getByText("02/01/2030, 03:04:05 UTC")).toBeTruthy();
    expect(historyPlates()).toEqual(["DEF 456", "ABC 123"]);
  });

  it("shows zero, not a negative count, once the plate is due", () => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    vi.setSystemTime(new Date("2030-01-02T03:04:00Z"));
    render(<PlateViewer />);

    send("nextPlate", { remainingMs: 0, intervalSeconds: 10 });

    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe(
      "0"
    );
  });

  it("pausing freezes the plate, timestamp, background and history while generation continues", () => {
    render(<PlateViewer />);
    send("serverTime", { instant: "2030-01-02T03:04:05Z", timeZone: "UTC" });
    send("generate", {
      plate: "ABC 123",
      country: "BRASIL",
      code: "BR",
      backgroundColor: "hsl(120, 65%, 82%)"
    });
    send("history", [plateEntry(1, "ABC 123", "hsl(120, 65%, 82%)")]);

    fireEvent.click(
      screen.getByRole("button", { name: "Pausar atualizações" })
    );

    send("serverTime", { instant: "2030-01-02T03:04:06Z", timeZone: "UTC" });
    send("generate", {
      plate: "DEF 456",
      country: "BRASIL",
      code: "BR",
      backgroundColor: "hsl(0, 65%, 82%)"
    });
    send("history", [
      plateEntry(2, "DEF 456", "hsl(0, 65%, 82%)"),
      plateEntry(1, "ABC 123", "hsl(120, 65%, 82%)")
    ]);

    expect(plateNumber()).toBe("ABC 123");
    expect(viewer().style.backgroundColor).toBe("rgb(179, 239, 179)");
    expect(screen.getByText("02/01/2030, 03:04:05 UTC")).toBeTruthy();
    expect(historyPlates()).toEqual(["ABC 123"]);
    expect(
      screen.getByRole("button", { name: "Retomar atualizações" })
    ).toBeTruthy();
  });

  it("resuming shows the latest plate, timestamp, background and history", () => {
    render(<PlateViewer />);
    send("serverTime", { instant: "2030-01-02T03:04:05Z", timeZone: "UTC" });
    send("generate", {
      plate: "ABC 123",
      country: "BRASIL",
      code: "BR",
      backgroundColor: "hsl(120, 65%, 82%)"
    });
    send("history", [plateEntry(1, "ABC 123", "hsl(120, 65%, 82%)")]);
    fireEvent.click(
      screen.getByRole("button", { name: "Pausar atualizações" })
    );
    send("serverTime", { instant: "2030-01-02T03:04:06Z", timeZone: "UTC" });
    send("generate", {
      plate: "DEF 456",
      country: "BRASIL",
      code: "BR",
      backgroundColor: "hsl(0, 65%, 82%)"
    });
    send("history", [
      plateEntry(2, "DEF 456", "hsl(0, 65%, 82%)"),
      plateEntry(1, "ABC 123", "hsl(120, 65%, 82%)")
    ]);

    fireEvent.click(
      screen.getByRole("button", { name: "Retomar atualizações" })
    );

    expect(plateNumber()).toBe("DEF 456");
    expect(viewer().style.backgroundColor).toBe("rgb(239, 179, 179)");
    expect(screen.getByText("02/01/2030, 03:04:06 UTC")).toBeTruthy();
    expect(historyPlates()).toEqual(["DEF 456", "ABC 123"]);
    expect(
      screen.getByRole("button", { name: "Pausar atualizações" })
    ).toBeTruthy();
  });

  it("clicking a history entry shows that plate and pauses on it", () => {
    render(<PlateViewer />);
    send("serverTime", { instant: "2030-01-02T03:04:05Z", timeZone: "UTC" });
    send("generate", {
      plate: "ABC 123",
      country: "BRASIL",
      code: "BR",
      backgroundColor: "hsl(120, 65%, 82%)"
    });
    send("history", [plateEntry(1, "ABC 123", "hsl(120, 65%, 82%)")]);
    send("generate", {
      plate: "DEF 456",
      country: "BRASIL",
      code: "BR",
      backgroundColor: "hsl(0, 65%, 82%)"
    });
    send("history", [
      plateEntry(2, "DEF 456", "hsl(0, 65%, 82%)"),
      plateEntry(1, "ABC 123", "hsl(120, 65%, 82%)")
    ]);

    const olderEntry = document
      .querySelectorAll("li")[1]
      .querySelector("button")!;
    fireEvent.click(olderEntry);

    expect(plateNumber()).toBe("ABC 123");
    expect(viewer().style.backgroundColor).toBe("rgb(179, 239, 179)");
    expect(
      screen.getByRole("button", { name: "Retomar atualizações" })
    ).toBeTruthy();

    send("generate", {
      plate: "GHI 789",
      country: "BRASIL",
      code: "BR",
      backgroundColor: "hsl(240, 65%, 82%)"
    });
    expect(plateNumber()).toBe("ABC 123");
  });

  it("pausing freezes the countdown ring until resumed", () => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    vi.setSystemTime(new Date("2030-01-02T03:04:00Z"));
    render(<PlateViewer />);
    send("generate", { plate: "ABC 123", country: "BRASIL", code: "BR" });
    send("nextPlate", { remainingMs: 10000, intervalSeconds: 10 });
    const ring = screen.getByRole("progressbar");

    fireEvent.click(
      screen.getByRole("button", { name: "Pausar atualizações" })
    );
    const frozen = ring.getAttribute("aria-valuenow");
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(ring.getAttribute("aria-valuenow")).toBe(frozen);

    fireEvent.click(
      screen.getByRole("button", { name: "Retomar atualizações" })
    );
    expect(ring.getAttribute("aria-valuenow")).toBe("7");
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(ring.getAttribute("aria-valuenow")).toBe("6");
  });

  it("clicking a history entry shows the time that plate was generated", () => {
    render(<PlateViewer />);
    send("serverTime", { instant: "2030-01-02T03:04:30Z", timeZone: "UTC" });
    send("history", [
      plateEntry(2, "DEF 456", "hsl(0, 65%, 82%)", "2030-01-02T03:04:20Z"),
      plateEntry(1, "ABC 123", "hsl(120, 65%, 82%)", "2030-01-02T03:04:05Z")
    ]);

    fireEvent.click(
      document.querySelectorAll("li")[1].querySelector("button")!
    );

    expect(screen.getByText("02/01/2030, 03:04:05 UTC")).toBeTruthy();
    expect(screen.queryByText("02/01/2030, 03:04:30 UTC")).toBeNull();
  });

  it("marks only the clicked history entry as selected", () => {
    render(<PlateViewer />);
    send("history", [
      plateEntry(2, "DEF 456", "hsl(0, 65%, 82%)"),
      plateEntry(1, "ABC 123", "hsl(120, 65%, 82%)")
    ]);
    expect(document.querySelector(".plate-history-item--selected")).toBeNull();

    fireEvent.click(
      document.querySelectorAll("li")[1].querySelector("button")!
    );

    const selected = document.querySelectorAll(".plate-history-item--selected");
    expect(selected).toHaveLength(1);
    expect(selected[0].textContent).toContain("ABC 123");
  });

  it("does not mark an entry as selected when pausing on the latest plate", () => {
    render(<PlateViewer />);
    send("generate", { plate: "ABC 123", country: "BRASIL", code: "BR" });
    send("history", [plateEntry(1, "ABC 123", "hsl(120, 65%, 82%)")]);

    fireEvent.click(
      screen.getByRole("button", { name: "Pausar atualizações" })
    );

    expect(document.querySelector(".plate-history-item--selected")).toBeNull();
  });
});
