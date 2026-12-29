// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import gsap from "gsap";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Navbar } from "./Navbar";
import { MemberNavProvider } from "./member-nav";

function Pathname() {
  const { pathname } = useLocation();
  return <div data-testid="pathname">{pathname}</div>;
}

function renderNavbar() {
  return render(
    <MemberNavProvider>
      <MemoryRouter initialEntries={["/"]}>
        <Navbar />
        <Pathname />
      </MemoryRouter>
    </MemberNavProvider>
  );
}

beforeEach(() => {
  document.elementFromPoint = () => null;
  // Finish drawer animations as soon as they are built, so onComplete does not wait for real time.
  const createTimeline = gsap.timeline.bind(gsap);
  vi.spyOn(gsap, "timeline").mockImplementation((vars) => {
    const timeline = createTimeline(vars);
    queueMicrotask(() => timeline.progress(1));
    return timeline;
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** Browsers skip these for hit-testing and sequential focus. jsdom's focus() does not. */
function isClosedToPointerAndFocus(overlay: HTMLElement) {
  const hiddenByVisibility = overlay.style.visibility === "hidden";
  return overlay.hasAttribute("inert") && hiddenByVisibility && overlay.style.pointerEvents === "none";
}

function overlayOf(container: HTMLElement) {
  const overlay = container.querySelector("[data-nav-overlay]");
  if (!(overlay instanceof HTMLElement)) {
    throw new Error("menu overlay was not rendered");
  }
  return overlay;
}

describe("closed menu overlay", () => {
  it("does not intercept header clicks or expose its contents", () => {
    const { container } = renderNavbar();
    const overlay = overlayOf(container);

    expect(overlay.getAttribute("aria-hidden")).toBe("true");
    expect(isClosedToPointerAndFocus(overlay)).toBe(true);
    expect(container.querySelector(".fixed.inset-0")).toBeNull();

    expect(screen.queryByRole("button", { name: "Close menu" })).toBeNull();
    expect(screen.getAllByRole("link", { name: "The Garage" })).toHaveLength(1);

    const closeButton = container.querySelector('button[aria-label="Close menu"]');
    expect(closeButton).toBeInstanceOf(HTMLButtonElement);
    expect(getComputedStyle(closeButton as HTMLElement).visibility).toBe("hidden");

    fireEvent.click(screen.getByRole("link", { name: "The Garage" }));
    expect(screen.getByTestId("pathname").textContent).toBe("/garage");
  });

  it("exposes the menu only while it is open", async () => {
    const { container } = renderNavbar();
    const overlay = overlayOf(container);
    const toggle = screen.getByRole("button", { name: "Open menu" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(toggle.getAttribute("aria-controls")).toBe(overlay.id);

    await act(async () => {
      fireEvent.click(toggle);
    });

    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(overlay.hasAttribute("inert")).toBe(false);
    expect(overlay.getAttribute("aria-hidden")).toBeNull();
    expect(overlay.style.visibility).toBe("visible");
    const closeButton = screen.getByRole("button", { name: "Close menu" });
    expect(document.activeElement).toBe(closeButton);

    await act(async () => {
      fireEvent.click(closeButton);
    });

    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(toggle);
    expect(overlay.style.visibility).toBe("hidden");

    expect(overlay.hasAttribute("inert")).toBe(true);
    expect(overlay.getAttribute("aria-hidden")).toBe("true");
    expect(screen.queryByRole("button", { name: "Close menu" })).toBeNull();
  });
});
