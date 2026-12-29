import { IconWallet } from "@tabler/icons-react";
// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NavMain } from "./nav-main";
import { SidebarProvider } from "./ui/sidebar";
import { TooltipProvider } from "./ui/tooltip";

describe("member navigation", () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;
  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    for (const owner of ["alice", "bob"]) {
      localStorage.removeItem(`helix-member-navigation-v1:${owner}:modules`);
      for (const level of ["modules", "business"]) localStorage.removeItem(`helix-member-navigation-v2:${owner}:${level}`);
    }
    container.remove();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  it("prepares a focused or hovered destination without navigating or loading every item in passing", async () => {
    vi.useFakeTimers();
    const prepare = vi.fn();
    const navigate = vi.fn();
    await act(async () => root.render(<TooltipProvider><SidebarProvider>
      <NavMain owner="alice" pathname="/finance/budgets" activeUrl="/finance/budgets" disabled={false} onIntent={prepare} onNavigate={navigate} items={[
        { title: "Projects", url: "/projects" },
        { title: "Finance", icon: IconWallet, id: "finance", items: [{ title: "Budgets", url: "/finance/budgets" }] },
      ]} />
    </SidebarProvider></TooltipProvider>));
    const projects = container.querySelector<HTMLAnchorElement>('a[aria-label="Projects"][href="/projects"]')!;
    const link = container.querySelector<HTMLAnchorElement>('a[href="/finance/budgets"]')!;
    const pointer = (type: string) => new PointerEvent(type, { bubbles: true, pointerType: "mouse" });
    await act(async () => {
      projects.dispatchEvent(pointer("pointerover"));
      projects.dispatchEvent(pointer("pointerout"));
      vi.advanceTimersByTime(100);
    });
    expect(prepare).not.toHaveBeenCalled();
    await act(async () => {
      projects.dispatchEvent(pointer("pointerover"));
      vi.advanceTimersByTime(100);
    });
    expect(prepare).toHaveBeenCalledWith("/projects");
    await act(async () => link.focus());
    expect(prepare).toHaveBeenLastCalledWith("/finance/budgets");
    expect(navigate).not.toHaveBeenCalled();
    await act(async () => link.click());
    expect(navigate).toHaveBeenCalledWith("/finance/budgets", link);
  });
  it("ignores old section preferences and remembers module choices per member", async () => {
    const render = async (owner: string, activeUrl: string, title = "Modules") => {
      await act(async () => root.render(<TooltipProvider><SidebarProvider>
        <NavMain owner={owner} section={title} activeUrl={activeUrl} pathname={activeUrl}
          disabled={false} onNavigate={vi.fn()} onIntent={vi.fn()} items={[
            { title: "Finance", id: "finance", icon: IconWallet, items: [
              { title: "Overview", url: "/finance" }, { title: "Budgets", url: "/finance/budgets" },
            ] },
          ]} />
      </SidebarProvider></TooltipProvider>));
    };
    const legacyKey = "helix-member-navigation-v1:alice:modules";
    localStorage.setItem(legacyKey, "closed");
    const section = () => container.querySelector<HTMLElement>('[data-sidebar="group-label"]')!;
    const finance = () => container.querySelector<HTMLButtonElement>('[data-sidebar="menu-button"]')!;
    await render("alice", "/");
    expect(section().tagName).toBe("H2");
    expect(section().hasAttribute("aria-expanded")).toBe(false);
    expect(section().querySelector("svg")).toBeNull();
    await act(async () => section().click());
    expect(finance().getAttribute("aria-expanded")).toBe("false");
    await act(async () => finance().click());
    await render("bob", "/");
    expect(finance().getAttribute("aria-expanded")).toBe("false");
    await render("alice", "/", "Moduler");
    expect(section().textContent).toBe("Moduler");
    expect(finance().getAttribute("aria-expanded")).toBe("true");
    await act(async () => finance().click());
    await render("alice", "/finance/budgets");
    expect(container.querySelector('[aria-current="page"]')?.textContent).toBe("Budgets");
    await act(async () => finance().click());
    expect(finance().getAttribute("aria-expanded")).toBe("false");
    await render("alice", "/finance");
    expect(container.querySelector('[aria-current="page"]')?.textContent).toBe("Overview");
    await render("alice", "/");
    expect(finance().getAttribute("aria-expanded")).toBe("false");
    expect(localStorage.getItem(legacyKey)).toBe("closed");
    expect(container.querySelector("[aria-keyshortcuts]")).toBeNull();
  });
  it("keeps at most one module open at each level", async () => {
    const render = async (activeUrl: string) => {
      await act(async () => root.render(<TooltipProvider><SidebarProvider>
        <NavMain owner="alice" activeUrl={activeUrl} pathname={activeUrl}
          disabled={false} onNavigate={vi.fn()} onIntent={vi.fn()} items={[
            { title: "Business", id: "business", icon: IconWallet, items: [
              { title: "Partnerships", id: "partnerships", icon: IconWallet, items: [{ title: "Pipeline", url: "/pipeline" }] },
              { title: "Marketing", id: "marketing", icon: IconWallet, items: [{ title: "Tasks", url: "/business/tasks" }] },
            ] },
            { title: "Finance", id: "finance", icon: IconWallet, items: [{ title: "Budgets", url: "/finance/budgets" }] },
          ]} />
      </SidebarProvider></TooltipProvider>));
    };
    const expanded = () => [...container.querySelectorAll('[aria-expanded="true"]')].map(button => button.textContent);
    const click = (title: string) => act(async () => {
      [...container.querySelectorAll<HTMLButtonElement>("button[aria-expanded]")].find(button => button.textContent === title)!.click();
    });
    await render("/");
    expect(expanded()).toEqual([]);
    await click("Business");
    expect(expanded()).toEqual(["Business", "Partnerships"]);
    await click("Marketing");
    expect(expanded()).toEqual(["Business", "Marketing"]);
    await click("Finance");
    expect(expanded()).toEqual(["Finance"]);
    await render("/pipeline");
    expect(expanded()).toEqual(["Business", "Partnerships"]);
    await click("Finance");
    expect(expanded()).toEqual(["Finance"]);
    await click("Finance");
    expect(expanded()).toEqual([]);
  });
});
