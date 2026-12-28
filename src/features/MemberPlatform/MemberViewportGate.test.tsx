// @vitest-environment happy-dom
import { act, useEffect, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, useLocation, useNavigate, type NavigateFunction } from "react-router-dom";
import { memberLanguageStorageKey } from "./MemberLanguage";
import { useMemberViewport, WideOnly } from "./MemberViewport";
import { opensOnPhone } from "./phone-routes";
import { MemberViewportGate, canOpenMemberRoute, isPhoneDevice, MIN_MEMBER_VIEWPORT_WIDTH } from "./MemberViewportGate";
import { Dialog, DialogContent, DialogTitle } from "@libs/components/ui/dialog";
import { Input } from "@libs/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@libs/components/ui/popover";

const mount = vi.fn();
function Content() {
  const [draft, setDraft] = useState("");
  useEffect(() => {
    mount();
  }, []);
  return (
    <Dialog open>
      <DialogContent>
        <DialogTitle>Draft form</DialogTitle>
        <Input aria-label="Draft title" value={draft} onChange={(e) => setDraft(e.target.value)} />
        <Popover>
          <PopoverTrigger>Open date</PopoverTrigger>
          <PopoverContent>Calendar content</PopoverContent>
        </Popover>
      </DialogContent>
    </Dialog>
  );
}

const load = vi.fn();
let navigate: NavigateFunction;
function Page() {
  const { pathname } = useLocation();
  const { compact, showPage } = useMemberViewport();
  return <div data-layout={compact ? "phone" : "wide"}>{showPage && <Loads key={pathname} path={pathname} />}
    <WideOnly><input aria-label="Wide input" /></WideOnly></div>;
}
function Loads({ path }: { path: string }) {
  useEffect(() => { load(path); }, [path]);
  return <input aria-label="Page input" />;
}
function Router() { navigate = useNavigate(); return null; }
const iPhone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148";

it("lists the only addresses that open on phones", () => {
  for (const path of ["/", "/login", "/login/", "/tasks", "/tasks/", "/tasks/00000000-0000-4000-8000-000000000001"])
    expect(opensOnPhone(path), path).toBe(true);
  for (const path of ["/finance", "/recruiting", "/production/bom", "/production/tasks", "/calendar", "/mail", "/profile", "/settings",
    "/projects/1", "/season-overview", "/tasks/1/edit", "/unknown"]) expect(opensOnPhone(path), path).toBe(false);
});

describe("member viewport gate", () => {
  let root: Root, element: HTMLDivElement;
  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Desktop browser");
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 1280 });
    mount.mockReset();
    load.mockReset();
    localStorage.clear();
    element = document.createElement("div");
    document.body.append(element);
    root = createRoot(element);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    element.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });
  async function open(path = "/projects", content = <Content />) {
    await act(async () =>
      root.render(
        <MemoryRouter initialEntries={[path]}>
          <Router />
          <MemberViewportGate>{content}</MemberViewportGate>
        </MemoryRouter>,
      ),
    );
  }
  const go = (path: string) => act(async () => navigate(path));
  async function resize(width: number) {
    await act(async () => {
      Object.defineProperty(window, "innerWidth", { configurable: true, value: width });
      window.dispatchEvent(new Event("resize"));
    });
  }
  it.each([390, MIN_MEMBER_VIEWPORT_WIDTH - 1])(
    "blocks an initial %i px window before platform content mounts",
    async (width) => {
      await resize(width);
      await open();
      expect(element.textContent).toContain("Increase your window size");
      expect(mount).not.toHaveBeenCalled();
      expect(document.querySelector('[role="dialog"]')).toBeNull();
    },
  );
  it("opens automatically at the exact supported width", async () => {
    await resize(600);
    await open();
    await resize(MIN_MEMBER_VIEWPORT_WIDTH);
    expect(mount).toHaveBeenCalledTimes(1);
    expect(element.querySelector("#member-screen-title")).toBeNull();
    expect(document.querySelector('[aria-label="Draft title"]')).not.toBeNull();
  });
  it("keeps phone users blocked at landscape and desktop widths", async () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148",
    );
    await resize(844);
    await open();
    await resize(1440);
    expect(element.textContent).toContain("Use a desktop computer");
    expect(mount).not.toHaveBeenCalled();
  });
  it("contains open dialogs and popovers and preserves draft state across a temporary resize", async () => {
    await open();
    const input = document.querySelector<HTMLInputElement>('[aria-label="Draft title"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
        input,
        "Unsaved build plan",
      );
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () =>
      [...document.querySelectorAll<HTMLButtonElement>("button")]
        .find((b) => b.textContent === "Open date")!
        .click(),
    );
    const content = element.querySelector<HTMLElement>("[data-member-viewport-content]")!;
    expect(content.contains(document.querySelector('[data-slot="dialog-content"]'))).toBe(true);
    expect(content.contains(document.querySelector('[data-slot="popover-content"]'))).toBe(true);
    await resize(500);
    expect(content.hidden).toBe(true);
    expect(content.hasAttribute("inert")).toBe(true);
    expect(content.style.display).toBe("none");
    expect(
      element.querySelector("#member-screen-title")?.closest('[aria-hidden="true"]'),
    ).toBeNull();
    await resize(1024);
    expect(content.hidden).toBe(false);
    expect(content.hasAttribute("inert")).toBe(false);
    expect(document.querySelector<HTMLInputElement>('[aria-label="Draft title"]')?.value).toBe(
      "Unsaved build plan",
    );
    expect(mount).toHaveBeenCalledTimes(1);
  });
  it("offers a way to My tasks that opens it on a phone", async () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(iPhone);
    await resize(390);
    await open("/finance", <Page />);
    expect(load).not.toHaveBeenCalled();
    const link = element.querySelector<HTMLAnchorElement>("main a")!;
    expect([link.textContent, link.getAttribute("href")]).toEqual(["My tasks", "/tasks"]);
    await act(async () => link.click());
    expect(element.querySelector("#member-screen-title")).toBeNull();
    expect(load.mock.calls).toEqual([["/tasks"]]);
  });
  it("shows the desktop message in Bokmål when that is the language used in this browser", async () => {
    localStorage.setItem(memberLanguageStorageKey("a@example.invalid"), "nb");
    await resize(390);
    await open("/finance", <Page />);
    expect(element.querySelector("main")?.lang).toBe("nb");
    expect(element.textContent).toContain("Gjør vinduet større");
  });
  it("keeps the phone layout sideways and never mounts an unsupported page opened from a supported one", async () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(iPhone);
    await resize(844);
    await open("/tasks", <Page />);
    expect(element.querySelector("[data-layout]")?.getAttribute("data-layout")).toBe("phone");
    expect(element.querySelector('[data-member-layout="phone"]')).not.toBeNull();
    expect(element.querySelector('[aria-label="Wide input"]')).toBeNull();
    await go("/finance");
    expect(element.textContent).toContain("Use a desktop computer");
    await go("/tasks/1");
    expect(load.mock.calls).toEqual([["/tasks"], ["/tasks/1"]]);
  });
  it("switches layout on a supported page without remounting it", async () => {
    await open("/tasks", <Page />);
    const page = element.querySelector<HTMLInputElement>('[aria-label="Page input"]')!;
    const wide = element.querySelector<HTMLInputElement>('[aria-label="Wide input"]')!;
    await resize(500);
    expect(element.querySelector("[data-layout]")?.getAttribute("data-layout")).toBe("phone");
    expect(wide.parentElement!.hidden).toBe(true);
    await resize(1024);
    expect(element.querySelector('[aria-label="Page input"]')).toBe(page);
    expect(element.querySelector('[aria-label="Wide input"]')).toBe(wide);
    expect(wide.parentElement!.hidden).toBe(false);
    expect(load).toHaveBeenCalledTimes(1);
  });
  it("does not mount another unsupported page while a desktop window is narrow", async () => {
    await open("/projects", <Page />);
    await resize(500);
    await go("/finance");
    expect(load.mock.calls).toEqual([["/projects"]]);
    await resize(1024);
    expect(load.mock.calls).toEqual([["/projects"], ["/finance"]]);
  });
  it("starts loading only addresses that can open on this device", async () => {
    expect(canOpenMemberRoute("/finance")).toBe(true);
    await resize(390);
    expect([canOpenMemberRoute("/finance"), canOpenMemberRoute("/tasks/1")]).toEqual([false, true]);
  });
  it("recognizes phone signals while allowing tablets and desktop devices", () => {
    for (const userAgent of [
      "iPhone",
      "iPod",
      "Android 15 Mobile Safari",
      "Windows Phone",
      "IEMobile",
      "Opera Mini",
    ])
      expect(isPhoneDevice({ userAgent })).toBe(true);
    expect(isPhoneDevice({ userAgent: "Desktop", userAgentData: { mobile: true } })).toBe(true);
    for (const userAgent of ["Macintosh", "iPad", "Android 15 Tablet"])
      expect(isPhoneDevice({ userAgent })).toBe(false);
  });
});
