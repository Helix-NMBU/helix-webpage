// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { TooltipProvider } from "@libs/components/ui/tooltip";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { localDate } from "../MemberPlatform/calendar-api";
import { addDays, osloDate } from "../ProjectManagement/model";

const mocks = vi.hoisted(() => ({
  notify: vi.fn(), reload: vi.fn(), refresh: vi.fn(), projects: vi.fn(), components: vi.fn(), requests: vi.fn(), reviews: vi.fn(), budgets: vi.fn(), agreements: vi.fn(), calendar: vi.fn(),
  followUps: { tasks: [] as unknown[], loading: false },
  access: { status: "ready", member: null as unknown, authUserId: "user" },
  workspace: { data: null as unknown, loading: false },
  finance: { access: "denied", capabilities: null as unknown },
}));
vi.mock("../MemberPlatform/MemberNotifications", () => ({ useNotify: () => mocks.notify }));
vi.mock("../MemberPlatform/MemberFeatureAccess", () => ({ useMemberFeatureAccess: () => ({ ...mocks.access, reload: mocks.reload }) }));
vi.mock("../MemberPlatform/FinanceAccess", () => ({ useFinanceAccess: () => mocks.finance }));
vi.mock("../Workspace/WorkspaceContext", () => ({ useWorkspace: () => ({ ...mocks.workspace, refresh: mocks.refresh }), useWorkAccessKey: () => 0 }));
vi.mock("../ProjectManagement/repository", () => ({ cachedProjectWorkspace: () => null, projectRepository: async () => ({ load: mocks.projects }) }));
vi.mock("../ProjectComponents/components-repository", () => ({ componentsRepository: { mine: mocks.components } }));
vi.mock("../ProjectManagement/useDealFollowUps", () => ({ useDealFollowUps: () => mocks.followUps }));
vi.mock("../PartnerRequests/api", () => ({ partnerRequestsTransport: () => mocks.requests }));
vi.mock("../PartnerDeals/repository", () => ({ financeReviewRepository: () => ({ load: mocks.reviews }) }));
vi.mock("../PartnerDeals/agreements-repository", () => ({ loadAgreementPeriods: mocks.agreements }));
vi.mock("../Finance/department-budget-repository", () => ({ createDepartmentBudgetRepository: () => ({ queue: mocks.budgets }) }));
vi.mock("../MemberPlatform/calendar-api", async original => ({ ...await original<typeof import("../MemberPlatform/calendar-api")>(), calendarRequest: mocks.calendar }));
import { MemberViewportContext } from "../MemberPlatform/MemberViewport";
import { HomePage } from "./HomePage";

const today = osloDate();
const task = (id: string, deadline: string | null, projectId: string | null = "p") =>
  ({ id, title: `Task ${id}`, kind: "task", status: "todo", assigneeIds: ["me"], deadline, projectId });
const member = (sponsorPages = {}, calendar = true) => ({
  email: "me@example.invalid", featureToggles: { calendar },
  sponsorPages: { pipeline: false, directory: false, agreements: false, financeReviews: false, requests: false, ...sponsorPages },
});
let container: HTMLDivElement, root: Root;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  for (const mock of [mocks.notify, mocks.reload, mocks.refresh, mocks.requests, mocks.reviews, mocks.budgets, mocks.agreements]) mock.mockReset();
  mocks.projects.mockReset().mockResolvedValue({ tasks: [], projects: [{ id: "p", name: "Brakes" }] });
  mocks.components.mockReset().mockResolvedValue([]);
  mocks.calendar.mockReset().mockResolvedValue({ connected: true, events: [] });
  mocks.followUps = { tasks: [], loading: false };
  mocks.access = { status: "ready", member: member(), authUserId: "user" };
  mocks.workspace = { data: { viewerId: "me", projectAccess: true, season: "S27" }, loading: false };
  mocks.finance = { access: "denied", capabilities: null };
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
async function render(compact = false) {
  await act(async () => root.render(<MemberViewportContext.Provider value={{ compact, showPage: true }}>
    <MemoryRouter><TooltipProvider><HomePage /></TooltipProvider></MemoryRouter>
  </MemberViewportContext.Provider>));
  await act(async () => vi.dynamicImportSettled());
}
const section = (id: string) => container.querySelector<HTMLElement>(id === "events" ? 'section[aria-label="Calendar"]' : `section[aria-labelledby="home-${id}"]`);
const links = (id: string) => [...section(id)!.querySelectorAll("a")].map(link => [link.getAttribute("href"), link.textContent]);
const button = (id: string, name: string) => [...section(id)!.querySelectorAll("button")].find(item => item.textContent === name);

it("separates overdue work from the next tasks and links each one", async () => {
  mocks.projects.mockResolvedValue({ projects: [{ id: "p", name: "Brakes" }], tasks: [task("late", addDays(today, -1)), task("next", today), task("open", null, null)] });
  await render();
  expect(links("attention")).toEqual([["/tasks/late", expect.stringMatching(/^Task lateBrakes1 day overdue$/)]]);
  expect(links("tasks").map(([href]) => href)).toEqual(["/tasks", "/tasks/next", "/tasks/open"]);
  expect(section("tasks")!.textContent).toContain("Task openNo project");
  expect(section("events")!.textContent).toContain("No upcoming events.");
});

it("shows a selected day's events and tasks, then returns to the upcoming events", async () => {
  const day = (offset: number) => { const date = new Date(); date.setDate(date.getDate() + offset); date.setHours(12, 0, 0, 0); return date; };
  // The calendar shows days in the browser's time zone, which can be a day behind Oslo after midnight.
  const date = (offset: number) => localDate(day(offset)).slice(0, 10);
  const event = (id: string, offset: number) => ({ id, etag: id, summary: id, start: { dateTime: day(offset).toISOString() }, end: { dateTime: new Date(day(offset).getTime() + 3_600_000).toISOString() } });
  mocks.projects.mockResolvedValue({ projects: [], tasks: [task("two", date(2)), task("three", date(3))] });
  mocks.calendar.mockResolvedValue({ connected: true, events: [event("Review", 2), event("Dinner", 4)] });
  await render();
  const agenda = () => section("events")!.querySelector('[role="group"][aria-labelledby="home-events"]')!.textContent;
  const cell = (offset: number) => {
    const label = day(offset).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    return [...section("events")!.querySelectorAll<HTMLElement>("[aria-label]")].find(item => item.getAttribute("aria-label")!.startsWith(label))!;
  };
  expect(agenda()).toMatch(/Review.*Dinner/);
  expect(agenda()).not.toContain("Task two");
  expect(cell(2).getAttribute("aria-label")).toMatch(/, Events: 1, Tasks due: 1$/);
  await act(async () => cell(2).click());
  expect(agenda()).toMatch(/Review.*Task two/);
  expect(agenda()).not.toContain("Dinner");
  expect(section("tasks")!.textContent).toContain("Task three");
  await act(async () => cell(1).click());
  expect(agenda()).toContain("Nothing planned this day.");
  await act(async () => cell(1).click());
  expect(agenda()).toMatch(/Review.*Dinner/);
});

it("looks further ahead only when the current weeks hold too few events, and loads another month when opened", async () => {
  const event = (id: string, days: number) => ({ id, etag: id, summary: id, start: { dateTime: new Date(Date.now() + days * 86_400_000).toISOString() }, end: { dateTime: new Date(Date.now() + days * 86_400_000 + 3_600_000).toISOString() } });
  const range = (call: number) => {
    const query = new URLSearchParams(mocks.calendar.mock.calls[call][1] as string);
    return [Date.parse(query.get("start")!), Date.parse(query.get("end")!)];
  };
  mocks.calendar.mockResolvedValueOnce({ connected: true, events: [event("Review", 1)] }).mockResolvedValueOnce({ connected: true, events: [event("Review", 1), event("Race", 60)] });
  await render();
  expect(mocks.calendar).toHaveBeenCalledTimes(2);
  expect(range(1)[0]).toBe(range(0)[1]);
  for (const call of [0, 1]) expect((range(call)[1] - range(call)[0]) / 86_400_000).toBeLessThan(50);
  expect(section("events")!.textContent!.match(/Review/g)).toHaveLength(1);
  expect(section("events")!.textContent).toContain("Race");
  await act(async () => section("events")!.querySelector<HTMLButtonElement>('button[aria-label="Next month"]')!.click());
  expect(mocks.calendar).toHaveBeenCalledTimes(3);
  expect(section("events")!.textContent).toContain("Race");
  await act(async () => button("events", "Today")!.click());
  expect(button("events", "Today")).toBeUndefined();

  await act(async () => root.unmount());
  root = createRoot(container);
  mocks.calendar.mockReset().mockResolvedValue({ connected: true, events: Array.from({ length: 8 }, (_, index) => event(`Event ${index}`, 1)) });
  await render();
  expect(mocks.calendar).toHaveBeenCalledTimes(1);
  expect(section("events")!.querySelectorAll("li")).toHaveLength(6);
});

it("limits long lists and says how many are left", async () => {
  mocks.projects.mockResolvedValue({ projects: [], tasks: Array.from({ length: 8 }, (_, index) => task(String(index), addDays(today, index - 20))) });
  await render();
  expect(links("attention")).toHaveLength(6);
  expect(links("attention")[5]).toEqual(["/tasks", "3 more overdue"]);
  expect(section("tasks")!.textContent).toContain("No upcoming tasks.");
});

it("reads requests, reviews and budgets only for members who can act on them", async () => {
  await render();
  for (const source of [mocks.requests, mocks.reviews, mocks.budgets]) expect(source).not.toHaveBeenCalled();
  expect(section("attention")!.textContent).toContain("Nothing needs your attention.");

  await act(async () => root.unmount());
  root = createRoot(container);
  mocks.access.member = member({ requests: true, financeReviews: true });
  mocks.finance = { access: "allowed", capabilities: { approveBudget: true } };
  mocks.requests.mockResolvedValue({ administrators: [], requests: [{ id: "r", status: "submitted", assignedAdminId: null, title: "Visit", organizationName: "Fjord", createdAt: "" }] });
  mocks.reviews.mockResolvedValue([{ id: "f", partner: "Nordic", season: "S26" }]);
  mocks.budgets.mockResolvedValue({ packages: [
    { id: "b", status: "finance_pending", snapshot: { departmentName: "Finance", seasonCode: "S27" } },
    { id: "old", status: "approved", snapshot: { departmentName: "Management", seasonCode: "S27" } },
  ] });
  await render();
  await vi.waitFor(() => expect(links("attention")).toEqual([
    ["/partner-requests?request=r", "VisitPartner request · FjordUnassigned"],
    ["/finance/budgets/finance", "FinanceBudget approval"],
    ["/finance/sponsor-reviews?review=f", "NordicFunding review · S26"],
  ]));
});

it("reminds Pipeline and Business & Marketing members to renew agreements, but not others with agreement access", async () => {
  const agreement = (id: string, days: number) => ({ id, organizationId: id, organizationName: `Partner ${id}`, startsOn: "2020-01-01", endsOn: addDays(today, days) });
  mocks.agreements.mockResolvedValue({ agreements: [agreement("active", 200), agreement("lapsed", -5), agreement("old", -200), agreement("soon", 45)] });
  const expected = [
    ["/partner-deals?deal=soon", "Partner soonAgreement expiring45 days left"],
    ["/partner-deals?deal=lapsed", "Partner lapsedAgreement expiredEnded 5 days ago"],
  ];
  const team = (memberIds: string[]) => ({ data: { viewerId: "me", projectAccess: true, season: "S27", departments: [{ name: "Business & Marketing", memberIds }] }, loading: false });
  const show = async (pages: object, memberIds: string[]) => {
    await act(async () => root.unmount());
    root = createRoot(container);
    mocks.access.member = member(pages);
    mocks.workspace = team(memberIds);
    await render();
  };
  await show({ agreements: true }, ["someone"]);
  await show({ agreements: false }, ["me"]);
  expect(mocks.agreements).not.toHaveBeenCalled();
  expect(section("attention")!.textContent).toContain("Nothing needs your attention.");
  await show({ agreements: true }, ["me"]);
  await vi.waitFor(() => expect(links("attention")).toEqual(expected));
  await show({ agreements: true, pipeline: true }, []);
  await vi.waitFor(() => expect(links("attention")).toEqual(expected));
});

it("does not claim everything is done when a source fails, and recovers on retry", async () => {
  mocks.projects.mockRejectedValueOnce(new Error("Offline"));
  await render();
  expect(section("attention")!.textContent).not.toContain("Nothing needs your attention.");
  expect(section("tasks")!.textContent).not.toContain("No upcoming tasks.");
  expect(mocks.notify).toHaveBeenCalledWith("Could not load tasks", "Offline", expect.objectContaining({ id: "home-tasks", variant: "error" }));
  await act(async () => button("tasks", "Try again")!.click());
  expect(section("attention")!.textContent).toContain("Nothing needs your attention.");
  expect(section("tasks")!.textContent).toContain("No upcoming tasks.");
});

it("keeps loaded tasks through a network failure but clears them when access ends", async () => {
  mocks.projects.mockResolvedValueOnce({ projects: [], tasks: [task("private", today)] });
  await render();
  mocks.projects.mockRejectedValueOnce(new Error("Offline"));
  vi.spyOn(Date, "now").mockReturnValue(Date.now() + 31_000);
  await act(async () => window.dispatchEvent(new Event("focus")));
  expect(section("tasks")!.textContent).toContain("Task private");
  mocks.projects.mockRejectedValueOnce(Object.assign(new Error("Access ended"), { status: 403 }));
  await act(async () => window.dispatchEvent(new Event("focus")));
  expect(container.textContent).not.toContain("Task private");
});

it("treats an incomplete answer as a failed load instead of crashing", async () => {
  mocks.projects.mockResolvedValue({});
  await render();
  expect(button("tasks", "Try again")).toBeDefined();
});

it("offers calendar setup when it is not connected and hides events when Calendar is off", async () => {
  mocks.calendar.mockResolvedValue({ connected: false });
  await render();
  expect(links("events")).toEqual([["/calendar", "Upcoming events"], ["/calendar", "Set up calendar"]]);
  mocks.calendar.mockClear();
  mocks.access.member = member({}, false);
  await render();
  expect(section("events")).toBeNull();
  expect(mocks.calendar).not.toHaveBeenCalled();
});

it("shows Pipeline follow-ups without project access, and explains Home to a member without work", async () => {
  mocks.workspace.data = { viewerId: "me", projectAccess: false };
  await render();
  expect(section("tasks")).toBeNull();
  expect(section("attention")).toBeNull();
  expect(container.textContent).toContain("You are not on a project yet.");
  mocks.access.member = member({ pipeline: true });
  mocks.followUps = { loading: false, tasks: [{ ...task("deal", today, null), followUpDealId: "deal 1" }] };
  await render();
  expect(links("tasks")[1][0]).toBe("/sponsor-pipeline?deal=deal%201");
  expect(mocks.projects).not.toHaveBeenCalled();
});

it("offers a retry when access or the workspace could not load", async () => {
  mocks.access = { status: "unavailable", member: null, authUserId: "user" };
  await render();
  await act(async () => container.querySelector("button")!.click());
  expect(mocks.reload).toHaveBeenCalledOnce();
  expect(mocks.refresh).not.toHaveBeenCalled();
});


it("does not repeat fresh Home data reads when focus returns", async () => {
  await render();
  await act(async () => { window.dispatchEvent(new Event("focus")); window.dispatchEvent(new Event("focus")); });
  expect(mocks.projects).toHaveBeenCalledTimes(1);
  vi.spyOn(Date, "now").mockReturnValue(Date.now() + 31_000);
  await act(async () => { window.dispatchEvent(new Event("focus")); window.dispatchEvent(new Event("focus")); });
  expect(mocks.projects).toHaveBeenCalledTimes(2);
});

it("shows only the member's tasks on phones and does not load pages that do not open there", async () => {
  mocks.access.member = member({ agreements: true, pipeline: true, requests: true, financeReviews: true });
  mocks.finance = { access: "allowed", capabilities: { approveBudget: true } };
  mocks.followUps = { loading: false, tasks: [{ ...task("call", today), followUpDealId: "deal" }] };
  mocks.projects.mockResolvedValue({ projects: [{ id: "p", name: "Brakes" }], tasks: [task("late", addDays(today, -1)), task("next", today)] });
  await render(true);
  expect(section("events")).toBeNull();
  expect(links("attention").map(([href]) => href)).toEqual(["/tasks/late"]);
  expect(links("tasks").map(([href]) => href).sort()).toEqual(["/tasks", "/tasks", "/tasks/next"]);
  for (const source of [mocks.requests, mocks.reviews, mocks.budgets, mocks.agreements, mocks.calendar]) expect(source).not.toHaveBeenCalled();
});

it("lists the member's components only when there are some, and not on phones", async () => {
  await render();
  expect(section("components")).toBeNull();
  await act(async () => root.unmount());
  mocks.components.mockResolvedValue([{ id: "upright", name: "Uprights", projectId: "p", projectName: "Suspension", readyAt: null, openFeedback: 2, parts: [], next: { kind: "cost", conceptId: "c" } }]);
  root = createRoot(container);
  await render();
  expect(links("components")).toEqual([["/production/schedule?component=upright", "UprightsAdd cost estimates2 open comments · Designing"]]);
  await act(async () => root.unmount());
  mocks.components.mockClear();
  root = createRoot(container);
  await render(true);
  expect(section("components")).toBeNull();
  expect(mocks.components).not.toHaveBeenCalled();
});
