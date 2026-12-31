// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

import App from "./App.tsx";

vi.mock("../pages/home/Home.tsx", () => ({ default: () => <p>home</p> }));

describe("App", () => {
  afterEach(cleanup);

  it.each(["/", "/anything/else"])("shows the home page at %s", path => {
    render(
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    );
    expect(screen.getByText("home")).toBeTruthy();
  });
});
