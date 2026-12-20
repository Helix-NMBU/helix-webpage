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
      for (const section of ["modules", "finance"]) localStorage.removeItem(`helix-member-navigation-v1:${owner}:${section}`);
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
  it("saves section and module choices per member but reveals a new active destination temporarily", async () => {
    const render = async (owner: string, activeUrl: string, title = "Modules") => {
      await act(async () => root.render(<TooltipProvider><SidebarProvider>
        <NavMain owner={owner} section={{ id: "modules", title }} activeUrl={activeUrl} pathname={activeUrl}
          disabled={false} onNavigate={vi.fn()} onIntent={vi.fn()} items={[
            { title: "Finance", id: "finance", icon: IconWallet, items: [
              { title: "Overview", url: "/finance" }, { title: "Budgets", url: "/finance/budgets" },
            ] },
          ]} />
      </SidebarProvider></TooltipProvider>));
    };
    const section = () => container.querySelector<HTMLButtonElement>('[data-sidebar="group-label"]')!;
    const finance = () => container.querySelector<HTMLButtonElement>('[data-sidebar="menu-button"]')!;
    await render("alice", "/");
    expect(finance().getAttribute("aria-expanded")).toBe("false");
    await act(async () => finance().click());
    await act(async () => section().click());
    expect(section().getAttribute("aria-expanded")).toBe("false");
    await render("bob", "/");
    expect(section().getAttribute("aria-expanded")).toBe("true");
    expect(finance().getAttribute("aria-expanded")).toBe("false");
    await render("alice", "/", "Moduler");
    expect(section().getAttribute("aria-expanded")).toBe("false");
    await act(async () => section().click());
    expect(finance().getAttribute("aria-expanded")).toBe("true");
    await act(async () => finance().click());
    await act(async () => section().click());
    await render("alice", "/finance/budgets");
    expect(container.querySelector('[aria-current="page"]')?.textContent).toBe("Budgets");
    await act(async () => finance().click());
    expect(finance().getAttribute("aria-expanded")).toBe("false");
    await render("alice", "/finance");
    expect(container.querySelector('[aria-current="page"]')?.textContent).toBe("Overview");
    await render("alice", "/");
    expect(section().getAttribute("aria-expanded")).toBe("false");
    expect(container.querySelector("[aria-keyshortcuts]")).toBeNull();
  });
});
