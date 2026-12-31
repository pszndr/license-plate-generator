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
import SettingsDrawer from "./SettingsDrawer.tsx";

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

const payload = {
  instanceId: "server-1",
  revision: 0,
  formats: ["AR", "UY"],
  languages: ["pt-BR", "es", "en-US"],
  language: "pt-BR",
  weights: { AR: 100, UY: 100 },
  interval: 5,
  clockOnPlateChange: true
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}

describe("SettingsDrawer", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn((_url: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "PUT") {
        const changes = JSON.parse(String(init.body));
        return Promise.resolve(
          jsonResponse({
            ...payload,
            ...changes,
            weights: { ...payload.weights, ...changes.weights },
            revision: 1
          })
        );
      }
      return Promise.resolve(jsonResponse(payload));
    });
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(async () => {
    cleanup();
    socket.handlers.clear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    await i18next.changeLanguage("pt-BR");
  });

  it("shows a slider per active format with its share of the total", async () => {
    render(<SettingsDrawer open onClose={() => {}} />);
    await screen.findByLabelText("AR");

    expect(screen.getByLabelText("UY")).toBeTruthy();
    expect(screen.getAllByText("50%")).toHaveLength(2);
  });

  it("saves a weight once the slider is released, not on every change", async () => {
    render(<SettingsDrawer open onClose={() => {}} />);
    const slider = (await screen.findByLabelText("AR")) as HTMLInputElement;

    fireEvent.change(slider, { target: { value: "40" } });
    fireEvent.change(slider, { target: { value: "30" } });
    expect(fetchMock).not.toHaveBeenCalledWith(
      "/api/settings",
      expect.objectContaining({ method: "PUT" })
    );

    fireEvent.pointerUp(slider);
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/settings",
        expect.objectContaining({
          method: "PUT",
          body: JSON.stringify({ weights: { AR: 30 } })
        })
      )
    );
  });

  it("saves the update frequency once the slider is released", async () => {
    render(<SettingsDrawer open onClose={() => {}} />);
    const slider = (await screen.findByLabelText(
      "Frequência de atualização"
    )) as HTMLInputElement;
    expect(slider.min).toBe("1");
    expect(slider.max).toBe("60");
    expect(screen.getByText("5 s")).toBeTruthy();

    fireEvent.change(slider, { target: { value: "20" } });
    expect(screen.getByText("20 s")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalledWith(
      "/api/settings",
      expect.objectContaining({ method: "PUT" })
    );

    fireEvent.pointerUp(slider);
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/settings",
        expect.objectContaining({
          method: "PUT",
          body: JSON.stringify({ interval: 20 })
        })
      )
    );
  });

  it("saves the clock option as soon as it is toggled", async () => {
    render(<SettingsDrawer open onClose={() => {}} />);
    const checkbox = (await screen.findByLabelText(
      "Atualizar o relógio somente ao exibir uma nova placa"
    )) as HTMLInputElement;
    expect(checkbox.checked).toBe(true);

    fireEvent.click(checkbox);

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/settings",
        expect.objectContaining({
          method: "PUT",
          body: JSON.stringify({ clockOnPlateChange: false })
        })
      )
    );
  });

  it("places the update frequency between language and weights", async () => {
    render(<SettingsDrawer open onClose={() => {}} />);
    const select = await screen.findByLabelText("Idioma");
    const frequency = screen.getByText("Frequência de atualização");
    const weights = screen.getByText("Pesos dos formatos de placa");

    expect(
      select.compareDocumentPosition(frequency) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(
      frequency.compareDocumentPosition(weights) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it("follows settings broadcast by the server", async () => {
    render(<SettingsDrawer open onClose={() => {}} />);
    await screen.findByLabelText("AR");

    act(() => {
      socket.handlers.get("settings")?.({
        formats: ["AR", "UY"],
        languages: ["pt-BR", "es", "en-US"],
        language: "pt-BR",
        weights: { AR: 0, UY: 100 },
        interval: 5,
        clockOnPlateChange: true,
        instanceId: "server-1",
        revision: 1
      });
    });
    expect(screen.getByText("0%")).toBeTruthy();
    expect(screen.getByText("100%")).toBeTruthy();
  });

  it("shows the server's error and reverts when a save is rejected", async () => {
    fetchMock.mockImplementation(
      (_url: RequestInfo | URL, init?: RequestInit) => {
        if (init?.method === "PUT") {
          return Promise.resolve(
            jsonResponse({ error: { key: "validation.noActiveWeight" } }, 400)
          );
        }
        return Promise.resolve(jsonResponse(payload));
      }
    );
    render(<SettingsDrawer open onClose={() => {}} />);
    const slider = (await screen.findByLabelText("AR")) as HTMLInputElement;

    fireEvent.change(slider, { target: { value: "0" } });
    fireEvent.pointerUp(slider);

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Pelo menos um formato de placa selecionado precisa de um peso acima de 0"
    );
    await waitFor(() => expect(screen.getAllByText("50%")).toHaveLength(2));
  });

  it("closes on Escape and the close button", async () => {
    const onClose = vi.fn();
    render(<SettingsDrawer open onClose={onClose} />);
    await screen.findByLabelText("AR");

    fireEvent.keyDown(document, { key: "Escape" });
    fireEvent.click(
      screen.getByRole("button", { name: "Fechar configurações" })
    );
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("shows the language choice above the plate format weights", async () => {
    render(<SettingsDrawer open onClose={() => {}} />);
    const select = (await screen.findByLabelText(
      "Idioma"
    )) as HTMLSelectElement;
    const weights = screen.getByText("Pesos dos formatos de placa");

    expect(
      select.compareDocumentPosition(weights) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(select.value).toBe("pt-BR");
    expect(
      Array.from(select.options).map(option => option.textContent)
    ).toEqual(["Português (Brasil)", "Español", "English (US)"]);
  });

  it("saves the chosen language and shows the interface in it", async () => {
    render(<SettingsDrawer open onClose={() => {}} />);
    const select = await screen.findByLabelText("Idioma");

    fireEvent.change(select, { target: { value: "es" } });

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/settings",
        expect.objectContaining({
          method: "PUT",
          body: JSON.stringify({ language: "es" })
        })
      )
    );
    expect(
      await screen.findByRole("button", { name: "Cerrar configuración" })
    ).toBeTruthy();
    expect(screen.getByText("Configuración")).toBeTruthy();
    expect(screen.getByLabelText("Idioma")).toBeTruthy();
  });

  it("follows a language change broadcast by the server", async () => {
    render(<SettingsDrawer open onClose={() => {}} />);
    await screen.findByLabelText("AR");

    act(() => {
      socket.handlers.get("settings")?.({ ...payload, language: "en-US" });
    });

    expect(
      await screen.findByRole("button", { name: "Close settings" })
    ).toBeTruthy();
    expect((screen.getByLabelText("Language") as HTMLSelectElement).value).toBe(
      "en-US"
    );
  });

  it("names weight sliders by country and reads out values with units", async () => {
    render(<SettingsDrawer open onClose={() => {}} />);
    const slider = await screen.findByRole("slider", {
      name: "Argentina (AR)"
    });

    expect(slider.getAttribute("aria-valuetext")).toBe("100, 50%");
    expect(
      screen
        .getByRole("slider", { name: "Frequência de atualização" })
        .getAttribute("aria-valuetext")
    ).toBe("5 s");
  });

  it("shows save errors above every setting", async () => {
    fetchMock.mockImplementation(
      (_url: RequestInfo | URL, init?: RequestInit) =>
        Promise.resolve(
          init?.method === "PUT"
            ? jsonResponse({ error: "Too many settings updates" }, 429)
            : jsonResponse(payload)
        )
    );
    render(<SettingsDrawer open onClose={() => {}} />);
    const select = await screen.findByLabelText("Idioma");

    fireEvent.change(select, { target: { value: "es" } });

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(
      "Muitas alterações em pouco tempo. Tente novamente mais tarde."
    );
    expect(
      alert.compareDocumentPosition(select) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });
});
