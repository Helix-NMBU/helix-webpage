// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FinanceContentSkeleton, TaskListSkeleton, WorkspaceShellSkeleton } from "./LoadingSkeletons";

describe("page loading layouts", () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;
  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });
  afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.unstubAllGlobals(); });
  it.each([
    ["/tasks", "My tasks"], ["/tasks/123", "Properties"], ["/season-overview", "Progress"],
    ["/departments", "Departments"], ["/departments/mechanical-production", "Department resources"], ["/departments/mechanical-production?tab=documents", "Documents"], ["/projects/123", "Loading project"], ["/projects/123?tab=activity", "Activity"], ["/projects/123?tab=tasks", "Tasks"],
    ["/partner-deals", "Agreements"], ["/finance", "Income & Spend"], ["/finance/budgets", "Budgets"], ["/finance/purchases", "Purchases"], ["/recruiting/applications", "Applications"], ["/recruiting/positions", "Positions"], ["/settings", "App connections"],
    ["/calendar", "Calendar"], ["/profile", "Profile"],
    ["/companies", "Loading Companies"], ["/contacts", "Loading Contacts"], ["/sponsor-pipeline", "Loading Pipeline"], ["/partner-requests", "Loading Partner requests"],
    ["/partner-deals?deal=123", "Loading agreement"], ["/production/systems", "Loading Systems"], ["/production/inventory", "Loading inventory"], ["/departments/management/vehicle-systems", "Loading Edit systems"],
    ["/members/123", "Loading member"], ["/user-guide", "Loading User Guide"], ["/chats/123", "Loading chat"],
    ["/finance/funding-applications", "Loading funding applications"], ["/finance/sponsor-reviews", "Loading funding reviews"],
  ])("shows the relevant layout while opening %s", async (path, expected) => {
    await act(async () => root.render(<MemoryRouter initialEntries={[path]}><WorkspaceShellSkeleton /></MemoryRouter>));
    expect(`${container.textContent} ${[...container.querySelectorAll("[aria-label]")].map(node => node.getAttribute("aria-label")).join(" ")}`).toContain(expected);
  });
  it("shows the board layout for a board task view", async () => {
    await act(async () => root.render(<TaskListSkeleton board />));
    expect(container.querySelectorAll('[class*="w-[22rem]"].flex-none')).toHaveLength(3);
  });
  it("only shows the purchase registration form skeleton when the member can register", async () => {
    await act(async () => root.render(<FinanceContentSkeleton page="purchases" />));
    expect(container.querySelector(".md\\:grid-cols-2")).toBeNull();
    await act(async () => root.render(<FinanceContentSkeleton page="purchases" canRegister />));
    expect(container.querySelector(".md\\:grid-cols-2")).not.toBeNull();
  });
});
