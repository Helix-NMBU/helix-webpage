// @vitest-environment happy-dom
import { act, useLayoutEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { currentSeason } from "@libs/lib/season";
import type { MemberFeatureState } from "./MemberFeatureAccess";
import { getCachedGmailConnection, getCachedGmailList, setCachedGmailList } from "./gmail-session-cache";
import { resolveFeatureToggles } from "./feature-toggles";
import MemberPlatform from "./MemberPlatform";
import { isMemberPlatform, memberPaths } from "./routes";
import { googleSignInRequest } from "../MemberCV/session";
import { memberLoginDestination } from "../MemberCV/repository";
import { memberLanguageStorageKey } from "./MemberLanguage";
import { useMemberNavigation } from "./MemberNavigation";
import type { WorkspaceMember } from "../Workspace/types";

const reportMemberRender = vi.hoisted(() => vi.fn(() => () => {}));
vi.mock("./performance", async original => ({ ...await original<typeof import("./performance")>(), reportMemberRender }));

const recruitment = vi.hoisted(() => ({ session: vi.fn(), list: vi.fn(), positions: vi.fn() }));
vi.mock("../Recruitment/website-api", async original => ({ ...await original<typeof import("../Recruitment/website-api")>(), createRecruitmentApi: () => recruitment }));
import { RecruitmentRequestError } from "../Recruitment/website-api";

const session = vi.hoisted(() => ({ landing: vi.fn(), signOut: vi.fn(), editorNavigate: vi.fn(), editorSignOut: vi.fn() }));
vi.mock("../MemberCV/session", async (original) => ({
  ...await original<typeof import("../MemberCV/session")>(),
  authClient: {},
  memberAuthConfigured: true,
  memberSessionToken: async () => "test-session-token",
  ensureMemberLanding: session.landing,
  watchMemberSession: () => () => undefined,
  signOutMember: session.signOut,
}));
vi.mock("../MemberCV/MemberCvSections", () => ({ default: function Editor() {
  const setEditor = useMemberNavigation()?.setEditor;
  useLayoutEffect(() => {
    setEditor?.({ busy: false, navigate: session.editorNavigate, signOut: session.editorSignOut });
    return () => setEditor?.(null);
  }, [setEditor]);
  return <p data-profile-editor="sections">Private CV editor</p>;
} }));
vi.mock("../MemberCV/MemberCV", () => ({ default: function Editor() {
  const setEditor = useMemberNavigation()?.setEditor;
  useLayoutEffect(() => {
    setEditor?.({ busy: false, navigate: session.editorNavigate, signOut: session.editorSignOut });
    return () => setEditor?.(null);
  }, [setEditor]);
  return <p data-profile-editor="classic">Private CV editor</p>;
} }));

const memberCapabilities = {
  publicBudgets: true, publicEarmarks: true, registerActual: true, ownRequests: true,
  financing: false, manageFunding: false, purchaseRegister: false, filesAndRefunds: false, paymentsVoidReview: false,
  draftBudgetItems: false, permittedImports: false, createBudget: false, approveBudget: false, protectedBudgetEdits: false, decideRequests: false,
};
let financialsAllowed = true;
function financeResponse(url: string): Response {
  const action = new URL(url, "https://member.example").searchParams.get("action");
  if (action === "managementPurchases") return new Response(JSON.stringify({ purchases: [], projects: [], items: [] }));
  if (!financialsAllowed) return { ok: false, status: 403, json: async () => ({ error: "Financials access is required." }) } as unknown as Response;
  if (action === "financing") return { ok: false, status: 403, json: async () => ({ error: "Financing access is required." }) } as unknown as Response;
  if (action === "departmentBudgetPackages") return { ok: true, status: 200, json: async () => ({viewVersion:0,departments:[],packages:[]}) } as unknown as Response;
  if (action === "projectBudgets") return { ok: true, status: 200, json: async () => ({ viewVersion: 0, scopes: [], budgets: [] }) } as unknown as Response;
  const body = action === "capabilities"
    ? { memberId: "member", viewVersion: 0, profiles: [], capabilities: memberCapabilities, seasonCode: null, approvalThresholdNok: null, today: "2026-10-26" }
    : action === "overview"
      ? { viewVersion: 0, seasonCode: null, budgetStatus: "absent", approvedOn: null, departments: [], publicEarmarks: [] }
      : action === "budgets"
        ? { viewVersion: 0, seasonCode: null, budgetStatus: "absent", approvedOn: null, revision: 1, departments: [], choices: { systems: [], items: [] } }
        : action === "purchases"
          ? { viewVersion: 0, ownRequests: [] }
          : {};
  return { ok: true, status: 200, json: async () => body } as unknown as Response;
}
const signedOut = { phase: "signed-out", token: null, userId: null, status: 401, error: null };
const signedIn = { phase: "signed-in", token: "test-token", userId: "member", status: 200, error: null, account: { name: "Henrik Engdal", email: "henrik.engdal@helixnmbu.no", role: "Admin" } };
let selfAccess: Omit<MemberFeatureState, "sponsorPages"> = {
  featureToggles: resolveFeatureToggles({}),
  memberId: "member", email: signedIn.account.email, name: signedIn.account.name, departmentId: "finance",
  roles: [], features: ["team.business-marketing", "team.finance", "team.mechanical-production", "recruitment.manage", "member_access.manage"],
};
const departmentDirectory = ["Business & Marketing", "Finance", "Mechanical & Production"].map((name, index) => ({
  id: `department-${index}`, name, season: "S27", revision: 1, leadId: null as string | null, memberIds: ["member"],
}));
const workspaceDirectory = {
  getStarted: { offered: true },
  viewerId: "member", canAdmin: false, projectAccess: true, canManageProjects: false,
  members: [] as WorkspaceMember[], projects: [],
  departments: [...departmentDirectory],
};

describe("internal member platform", () => {
  let container: HTMLDivElement;
  let root: Root;
  let router: ReturnType<typeof createMemoryRouter>;
  let gmailConnected: boolean | null;
  beforeEach(() => {
    reportMemberRender.mockClear();
    gmailConnected = false;
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    window.localStorage.removeItem("helix-member-theme");
    localStorage.removeItem(`helix-member-view-preferences:${encodeURIComponent(signedIn.account.email.toLowerCase())}:/members`);
    for (const section of ["production", "business", "partnerships", "marketing", "finance", "recruiting", "workspace", "modules", "organization", "chats"]) {
      localStorage.removeItem("helix-member-navigation-v1:member:" + section);
      localStorage.removeItem("helix-member-navigation-v2:member:" + section);
    }
    vi.stubEnv("VITE_MEMBER_PLATFORM", "true");
    recruitment.session.mockReset().mockRejectedValue(new RecruitmentRequestError("Recruiter access required", 403));
    recruitment.list.mockReset().mockResolvedValue([]);
    recruitment.positions.mockReset().mockResolvedValue([]);
    session.landing.mockReset().mockResolvedValue(signedOut);
    session.signOut.mockReset().mockResolvedValue(undefined);
    session.editorNavigate.mockReset();
    session.editorSignOut.mockReset();
    selfAccess = {
      featureToggles: resolveFeatureToggles({}),
      memberId: "member", email: signedIn.account.email, name: signedIn.account.name, departmentId: "finance",
      roles: [], features: ["team.business-marketing", "team.finance", "team.mechanical-production", "recruitment.manage", "member_access.manage"],
    };
    workspaceDirectory.projectAccess = true;
    workspaceDirectory.viewerId = "member";
    workspaceDirectory.departments = [...departmentDirectory];
    financialsAllowed = true;
    workspaceDirectory.members = [];
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith("/api/finance")) return financeResponse(url);
      if (url.startsWith("/api/partner-deals")) return { ok: false, status: 403, json: async () => ({ error: "Access denied" }) } as unknown as Response;
      const body = url.startsWith("/api/member-access?action=self") ? selfAccess : url === "/api/member-login?__module=workspace" ? workspaceDirectory : url === "/api/gmail-status" ? { connected: gmailConnected } : {};
      return { ok: true, status: 200, json: async () => body } as unknown as Response;
    }));
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
  async function open(path: string, history: string[] = []) {
    router = createMemoryRouter([{ path: "*", element: <MemberPlatform /> }], { initialEntries: [...history, path] });
    await act(async () => root.render(<RouterProvider router={router} />));
  }
  function sidebarItem(title: string) {
    return [...container.querySelectorAll<HTMLElement>('[data-sidebar="content"] :is(button, a, [data-sidebar="group-label"])')]
      .find(button => button.textContent?.trim() === title);
  }
  async function profileMenu() {
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Profile menu"]')?.click());
  }

  function holdRequest(path: string) {
    const request = vi.mocked(fetch).getMockImplementation()!;
    let release!: (response: Response) => void;
    const pending = new Promise<Response>(resolve => { release = resolve; });
    vi.mocked(fetch).mockImplementation((input, init) => String(input).startsWith(path) ? pending : request(input, init));
    return release;
  }

  it("times Home after access and workspace data, and distinguishes ordinary page renders", async () => {
    session.landing.mockResolvedValue(signedIn);
    const access = holdRequest("/api/member-access?action=self");
    const directory = holdRequest("/api/member-login?__module=workspace");
    await open("/");
    expect(reportMemberRender).not.toHaveBeenCalled();
    await act(async () => directory(Response.json(workspaceDirectory)));
    expect(reportMemberRender).not.toHaveBeenCalled();
    await act(async () => access(Response.json(selfAccess)));
    await act(async () => router.navigate("/settings"));
    expect(reportMemberRender.mock.calls).toEqual([["/", "usable"], ["/settings", "rendered"]]);
  });

  it.each(["Projects", "Departments", "Members"])("waits for %s directory data before reporting usability", async title => {
    session.landing.mockResolvedValue(signedIn);
    const directory = holdRequest("/api/member-login?__module=workspace");
    const path = "/" + title.toLowerCase();
    await open(path);
    await act(async () => vi.dynamicImportSettled());
    await vi.waitFor(() => expect(container.querySelector(`[aria-label="Loading ${title}"]`)).not.toBeNull());
    expect(reportMemberRender).not.toHaveBeenCalled();
    await act(async () => directory(Response.json(workspaceDirectory)));
    expect(reportMemberRender.mock.calls).toEqual([[path, "usable"]]);
  });

  it.each(["/production/projects", "/business/projects"])("requires project access for %s", async path => {
    session.landing.mockResolvedValue(signedIn);
    const directory = holdRequest("/api/member-login?__module=workspace");
    await open(path);
    expect(reportMemberRender).not.toHaveBeenCalled();
    await act(async () => directory(Response.json({ ...workspaceDirectory, projectAccess: false })));
    await vi.waitFor(() => expect(router.state.location.pathname).toBe("/projects"));
    expect(container.querySelector('[aria-label="Business & Marketing projects"]')).toBeNull();
  });

  it.each([200, 503])("waits for Inbox list status %s even if the initial list looks empty", async status => {
    session.landing.mockResolvedValue(signedIn);
    gmailConnected = true;
    const list = holdRequest("/api/gmail?action=messages");
    await open("/mail");
    await vi.waitFor(() => expect(container.querySelector('[aria-label="Loading messages"]')).not.toBeNull());
    expect(reportMemberRender).not.toHaveBeenCalled();
    await act(async () => list(Response.json({ messages: [] }, { status })));
    await vi.waitFor(() => expect(reportMemberRender.mock.calls).toEqual([["/mail", status === 200 ? "usable" : "failed"]]));
  });

  it("opens the established profile directly without requiring Advanced CV settings", async () => {
    session.landing.mockResolvedValue(signedIn);
    await open("/profile");
    await vi.waitFor(() => expect(container.querySelector('[data-profile-editor="classic"]')).not.toBeNull());
    expect(reportMemberRender.mock.calls).toEqual([["/profile", "rendered"]]);
    expect(container.querySelector('[data-profile-editor="sections"]')).toBeNull();
    expect(router.state.location.search).toBe("");
  });

  it("preserves the explicit classic profile URL", async () => {
    session.landing.mockResolvedValue(signedIn);
    await open("/profile?cv-editor=classic");
    await vi.waitFor(() => expect(container.querySelector('[data-profile-editor="classic"]')).not.toBeNull());
  });

  it("opens the section editor explicitly and returns to the full profile", async () => {
    session.landing.mockResolvedValue(signedIn);
    await open("/profile?cv-editor=sections");
    await vi.waitFor(() => expect(container.querySelector('[data-profile-editor="sections"]')).not.toBeNull());
    await act(async () => router.navigate("/profile"));
    await vi.waitFor(() => expect(container.querySelector('[data-profile-editor="classic"]')).not.toBeNull());
  });

  it("uses the same full profile and section editor entry in loopback development", async () => {
    session.landing.mockResolvedValue(signedIn);
    vi.stubEnv("DEV", true); vi.stubEnv("MODE", "member-local");
    await open("/profile");
    await vi.waitFor(() => expect(container.querySelector('[data-profile-editor="classic"]')).not.toBeNull());
    await act(async () => router.navigate("/profile?cv-editor=sections"));
    await vi.waitFor(() => expect(container.querySelector('[data-profile-editor="sections"]')).not.toBeNull());
  });

  it("redirects old access links to Members and removes the separate sidebar entry", async () => {
    session.landing.mockResolvedValue(signedIn);
    await open("/admin/access");
    expect(router.state.location.pathname).toBe("/members");
    await vi.waitFor(() => expect(container.querySelector("h1")?.textContent).toBe("Members"));
    expect(container.querySelector('[aria-label="Member access"]')).toBeNull();
    expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).includes("action=members"))).toBe(false);
  });

  it("offers the tour once without replacing a deep link and respects the profile guard", async () => {
    session.landing.mockResolvedValue(signedIn);
    const request = vi.mocked(fetch).getMockImplementation()!;
    const events: unknown[] = [];
    vi.mocked(fetch).mockImplementation(async (input, init) => {
      if (String(input) !== "/api/member-login?__module=workspace") return request(input, init);
      if (!init?.body) return Response.json({ ...workspaceDirectory, getStarted: {} });
      events.push(JSON.parse(String(init.body)));
      return Response.json({ getStarted: { offered: true } });
    });
    await open("/profile");
    await vi.waitFor(() => expect(container.querySelector('[data-profile-editor="classic"]')).not.toBeNull());
    expect(events).toEqual([{ action: "save_get_started", event: "offered" }]);
    const start = [...container.querySelectorAll<HTMLButtonElement>("#get-started button")].find(button => button.textContent === "Start tour")!;
    await act(async () => start.click());
    expect(session.editorNavigate).toHaveBeenCalledWith("/", start);
    expect(router.state.location.pathname).toBe("/profile");
    expect(container.querySelector("#get-started")?.textContent).toContain("Show me");
    expect(container.querySelector("[data-tour-current]")).toBeNull();
  });

  it("retains the workspace directory across navigation", async () => {
    session.landing.mockResolvedValue(signedIn);
    await open("/members");
    await act(async () => router.navigate("/departments"));
    await act(async () => router.navigate("/members"));
    expect(vi.mocked(fetch).mock.calls.filter(([url]) => url === "/api/member-login?__module=workspace")).toHaveLength(1);
    await act(async () => window.dispatchEvent(new Event("helix-workspace-updated")));
    expect(vi.mocked(fetch).mock.calls.filter(([url]) => url === "/api/member-login?__module=workspace")).toHaveLength(2);
  });

  it("uses member access for sponsor links and fetches pipeline records only on the sponsor route", async () => {
    session.landing.mockResolvedValue(signedIn);
    const request = vi.mocked(fetch).getMockImplementation()!;
    vi.mocked(fetch).mockImplementation(async (input, init) => {
      if (String(input) === "/api/member-access?action=self") {
        return Response.json({ ...selfAccess, sponsorPages: { pipeline: true, directory: true, agreements: true, financeReviews: true } });
      }
      if (String(input) === "/api/partner-deals?view=pipeline") {
        return Response.json({ deals: [], organizations: [], seasons: [], canManage: true });
      }
      return request(input, init);
    });

    const sponsorDataRequests = () => vi.mocked(fetch).mock.calls
      .map(([url]) => String(url))
      .filter(url => /^\/api\/partner-deals\?view=(pipeline|shared)$/.test(url));

    await open("/");
    await act(async () => sidebarItem("Business & Marketing")!.click());
    for (const href of ["/sponsor-pipeline", "/companies", "/contacts", "/partner-deals"]) {
      const link = container.querySelector<HTMLAnchorElement>(`a[href="${href}"]`)!;
      await act(async () => link.focus());
      expect(router.state.location.pathname).toBe("/");
    }
    await act(async () => router.navigate("/calendar"));
    await act(async () => router.navigate("/"));
    expect(sponsorDataRequests()).toEqual([]);
    expect(vi.mocked(fetch).mock.calls.filter(([url]) => url === "/api/member-access?action=self")).toHaveLength(1);

    await act(async () => router.navigate("/sponsor-pipeline"));
    await act(async () => vi.dynamicImportSettled());
    await vi.waitFor(() => expect(sponsorDataRequests()).toEqual(["/api/partner-deals?view=pipeline"]));
  });

  it("leaves saved favorites and space order untouched while removing both from navigation", async () => {
    session.landing.mockResolvedValue(signedIn);
    const favorite = "helix-profile-preferences:member";
    const order = "helix-space-order:member";
    const stars = JSON.stringify({ other: { favorite: true } });
    const saved = JSON.stringify(["/departments/finance", "/season-overview"]);
    workspaceDirectory.members = [{ id: "other", name: "Other Member", helixRole: null, role: "Member", joinedAt: null, lastSeenAt: null, revision: 1 }];
    localStorage.setItem(favorite, stars);
    localStorage.setItem(order, saved);
    try {
      await open("/");
      expect(sidebarItem("Favorites")).toBeUndefined();
      expect(sidebarItem("Other Member")).toBeUndefined();
      expect(sidebarItem("Your spaces")).toBeUndefined();
      expect(sidebarItem("Chats")).toBeUndefined();
      for (const title of ["Workspace", "Modules", "Organization"]) {
        expect(sidebarItem(title)?.tagName).toBe("H2");
      }
      expect(localStorage.getItem(favorite)).toBe(stars);
      expect(localStorage.getItem(order)).toBe(saved);
      expect(vi.mocked(fetch).mock.calls.some(([, init]) => String(init?.body).includes("save_space_order"))).toBe(false);
    } finally {
      localStorage.removeItem(favorite);
      localStorage.removeItem(order);
    }
  });

  it("waits for independent grants and only exposes Agreements to an agreements-only viewer", async () => {
    session.landing.mockResolvedValue(signedIn);
    financialsAllowed = false;
    workspaceDirectory.projectAccess = false;
    const access = holdRequest("/api/member-access?action=self");
    await open("/");
    expect(sidebarItem("Modules")).toBeUndefined();
    expect(sidebarItem("Season Overview")).toBeUndefined();
    expect(sidebarItem("Projects")).toBeDefined();
    await act(async () => access(Response.json({
      ...selfAccess, sponsorPages: { directory: true, agreements: true, pipeline: false },
    })));
    expect(sidebarItem("Modules")).toBeDefined();
    expect(sidebarItem("Engineering")).toBeUndefined();
    await act(async () => sidebarItem("Business & Marketing")!.click());
    expect([...container.querySelectorAll('[data-sidebar="menu-sub"] a')].map(link => link.textContent)).toEqual(["Agreements"]);
    expect(container.querySelector('a[href="/partner-deals"]')).not.toBeNull();
  });

  it("shows Deliverables to an Agreements viewer before any partnership project exists", async () => {
    session.landing.mockResolvedValue(signedIn);
    financialsAllowed = false;
    workspaceDirectory.projectAccess = true;
    workspaceDirectory.projects = [];
    const access = holdRequest("/api/member-access?action=self");
    await open("/");
    await act(async () => access(Response.json({ ...selfAccess, sponsorPages: { agreements: true } })));
    await act(async () => sidebarItem("Business & Marketing")!.click());
    expect([...container.querySelectorAll('[data-sidebar="menu-sub"] a')].map(link => link.getAttribute("href")))
      .toEqual(["/partner-deals", "/business/partner-deliverables"]);
  });

  it("shows Partner requests to a granted administrator without other partner access", async () => {
    session.landing.mockResolvedValue(signedIn);
    financialsAllowed = false;
    workspaceDirectory.projectAccess = false;
    const access = holdRequest("/api/member-access?action=self");
    await open("/");
    await act(async () => access(Response.json({ ...selfAccess, sponsorPages: { requests: true } })));
    await act(async () => sidebarItem("Business & Marketing")!.click());
    expect([...container.querySelectorAll('[data-sidebar="menu-sub"] a')].map(link => [link.textContent, link.getAttribute("href")]))
      .toEqual([["Partner requests", "/partner-requests"], ["Partner access", "/partner-access"]]);
  });

  it("gates each module on authorized projects or separate capabilities, and clears stale module links", async () => {
    session.landing.mockResolvedValue(signedIn);
    financialsAllowed = false;
    const directory = holdRequest("/api/member-login?__module=workspace");
    await open("/");
    expect(sidebarItem("Modules")).toBeUndefined();
    const projects = [
      { id: "line", season: "S27", moduleKeys: ["production", "business"], total: 0 },
      { id: "old", season: "S26", moduleKeys: ["production"] },
    ];
    await act(async () => directory(Response.json({ ...workspaceDirectory, season: "S27", projects })));
    const moduleLinks = () => [...container.querySelectorAll('[data-sidebar="menu-sub"] a')].map(link => link.getAttribute("href"));
    await act(async () => sidebarItem("Engineering")!.click());
    expect(moduleLinks()).toEqual(["/production/systems", "/production/schedule", "/production/inventory", "/production/tasks"]);
    await act(async () => sidebarItem("Business & Marketing")!.click());
    expect(moduleLinks()).toEqual(["/business/projects", "/business/tasks"]);
    expect(sidebarItem("Recruiting")).toBeUndefined();
    const revoked = holdRequest("/api/member-login?__module=workspace");
    await act(async () => window.dispatchEvent(new Event("helix-workspace-updated")));
    await act(async () => revoked(Response.json({ ...workspaceDirectory, projects: [projects[1]], departments: [], season: "S27" })));
    expect(sidebarItem("Modules")).toBeUndefined();
  });

  it("keeps catalogue access independent from shared work and uses Systems for its active state", async () => {
    session.landing.mockResolvedValue(signedIn);
    workspaceDirectory.projectAccess = false;
    workspaceDirectory.departments.push({ ...departmentDirectory[0], id: "management", name: "Management" });
    await open("/departments/management/vehicle-systems");
    const sidebar = container.querySelector('[data-sidebar="content"]')!;
    expect(sidebar.querySelector('[aria-current="page"]')?.textContent).toBe("Systems");
    expect(sidebar.querySelector('a[href="/production/tasks"]')).toBeNull();
    expect(sidebarItem("Departments")?.getAttribute("aria-current")).toBeNull();
  });

  it("keeps the funding review link behind Finance access", async () => {
    session.landing.mockResolvedValue(signedIn);
    financialsAllowed = false;
    const request = vi.mocked(fetch).getMockImplementation()!;
    vi.mocked(fetch).mockImplementation(async (input, init) => String(input) === "/api/member-access?action=self"
      ? Response.json({ ...selfAccess, sponsorPages: { pipeline: false, agreements: false, financeReviews: true } })
      : request(input, init));
    await open("/");
    expect(sidebarItem("Finance")).toBeUndefined();
    expect(container.querySelector('a[href="/finance/sponsor-reviews"]')).toBeNull();
  });

  it("lets a granted platform administrator edit access from an icon in Members", async () => {
    session.landing.mockResolvedValue(signedIn);
    workspaceDirectory.members = [{ id: "other", name: "Other Member", helixRole: null, role: "Member", joinedAt: null, lastSeenAt: null, revision: 1 }];
    const request = vi.mocked(fetch).getMockImplementation()!;
    vi.mocked(fetch).mockImplementation(async (input, init) => {
      if (String(input) === "/api/member-access?action=members") return new Response(JSON.stringify({
        departments: [{ id: "finance", name: "Finance" }],
        roles: [{ key: "team_member", label: "Team Member" }, { key: "platform_administrator", label: "Platform administrator" }],
        members: [{ id: "other", name: "Other Member", email: "other@example.test", departmentId: "finance", roleKeys: ["team_member"], spaceKeys: [] }],
      }));
      if (String(input) === "/api/member-access" && init?.method === "POST") return new Response(JSON.stringify({ saved: true }));
      return request(input, init);
    });
    await open("/members");
    await act(async () => vi.dynamicImportSettled());
    const edit = container.querySelector<HTMLButtonElement>('[aria-label="Edit Other Member"]')!;
    expect(edit.querySelector("svg")).not.toBeNull();
    expect(edit.textContent).toBe("");
    await act(async () => edit.click());
    await act(async () => vi.dynamicImportSettled());
    const dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog.textContent).toContain("Department access");
    expect(dialog.textContent).toContain("Feature access");
    for (const space of ["Season Overview", "Recruiting", "Finance"]) expect(dialog.textContent).toContain(space);
    expect(dialog.textContent).not.toContain("Assigned Helix Position");
    const feature = (name: string) => [...dialog.querySelectorAll("label")].find(label =>
      label.textContent === name && label.querySelector('[role="checkbox"]'),
    )!.querySelector<HTMLButtonElement>('[role="checkbox"]')!;
    const save = dialog.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    expect(save.disabled).toBe(true);
    await act(async () => feature("Pipeline").click());
    expect(feature("Agreements").getAttribute("aria-checked")).toBe("true");
    await act(async () => feature("Agreements").click());
    expect(feature("Pipeline").getAttribute("aria-checked")).toBe("false");
    expect(save.disabled).toBe(true);
    await act(async () => feature("Finance").click());
    await act(async () => dialog.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
    expect(vi.mocked(fetch)).toHaveBeenCalledWith("/api/member-access", expect.objectContaining({
      method: "POST", body: JSON.stringify({ action: "save_workspace_access", memberId: "other", expectedRevision: 1, departments: departmentDirectory.map(d => ({ id: d.id, revision: d.revision, member: false, lead: false, access: null })), spaceKeys: ["financials"], partnerSpacesConfigured: true }),
    }));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it.each([false, true])("lists joined departments first and limits entry for manager=%s", async manager => {
    session.landing.mockResolvedValue(signedIn);
    workspaceDirectory.canManageProjects = manager;
    workspaceDirectory.departments = departmentDirectory.map(d => ({
      ...d, memberIds: d.name === "Finance" ? [workspaceDirectory.viewerId] : [],
    }));
    try {
      await open("/departments");
      await vi.waitFor(() => expect(container.querySelector('table[aria-label="Departments"]')).not.toBeNull());
      const table = container.querySelector('table[aria-label="Departments"]')!;
      expect([...table.querySelectorAll("th")].map(cell => cell.textContent))
        .toEqual(["Name", "Leads", "Membership", "Members", "Active projects"]);
      const rows = [...table.querySelectorAll("tbody tr")];
      expect(rows.map(row => row.querySelector("td")?.textContent))
        .toEqual(["Finance", "Mechanical & Production", "Business & Marketing"]);
      expect(rows[0].querySelector("td button")).not.toBeNull();
      expect(rows[1].textContent).toContain("Not a member");
      expect(Boolean(rows[1].querySelector("td button"))).toBe(manager);
    } finally {
      workspaceDirectory.canManageProjects = false;
    }
  });

  it("keeps lead and viewer access distinct for members of multiple teams", async () => {
    session.landing.mockResolvedValue(signedIn);
    workspaceDirectory.departments = departmentDirectory.map(d => ({
      ...d,
      memberIds: d.name === "Business & Marketing" ? [] : ["member"],
      leadId: d.name === "Finance" ? "member" : null,
      viewerIds: d.name === "Mechanical & Production" ? ["member"] : [],
    }));
    await open("/departments");
    await act(async () => vi.dynamicImportSettled());
    const rows = [...container.querySelectorAll('table[aria-label="Departments"] tbody tr')];
    expect(rows.map(row => row.querySelector("td button")?.textContent)).toEqual(["Mechanical & Production", "Finance", undefined]);
    expect(rows[0].textContent).toContain("Viewer");
    expect(rows[1].textContent).toContain("Lead");
  });

  it.each(["", "/tasks", "/projects"])("redirects denied team links before mounting team content (%s)", async suffix => {
    session.landing.mockResolvedValue(signedIn);
    // Disable the independent workspace-wide prefetch to isolate denied route reads.
    workspaceDirectory.projectAccess = false;
    workspaceDirectory.departments = departmentDirectory.map(d => ({ ...d, memberIds: [] }));
    await open("/departments/finance" + suffix);
    await act(async () => vi.dynamicImportSettled());
    await vi.waitFor(() => expect(router.state.location.pathname).toBe("/departments"));
    expect(container.querySelector('[aria-label="Department workspace"]')).toBeNull();
    expect(vi.mocked(fetch).mock.calls.some(([input]) => String(input).startsWith("/api/projects"))).toBe(false);
  });

  it("combines viewer favorites with search and role, and leaves the empty filter clearable", async () => {
    session.landing.mockResolvedValue(signedIn);
    const defaults = { helixRole: null, joinedAt: null, lastSeenAt: null, revision: 1 };
    workspaceDirectory.members = [
      { ...defaults, id: "first", name: "Sam One", role: "Member" },
      { ...defaults, id: "second", name: "Sam Two", role: "Member" },
      { ...defaults, id: "third", name: "Sam Three", role: "Admin" },
      { ...defaults, id: "fourth", name: "Alex Four", role: "Member" },
    ];
    const key = "helix-profile-preferences:member";
    const stars = JSON.stringify({ first: { favorite: true }, third: { favorite: true }, fourth: { favorite: true } });
    localStorage.setItem(key, stars);
    try {
      await open("/members?search=Sam&roles=Member&sort=joined");
      await act(async () => vi.dynamicImportSettled());
      const toggle = () => [...container.querySelectorAll<HTMLButtonElement>("main button")].find(button => button.textContent === "Favorites")!;
      const names = () => [...container.querySelectorAll("tbody a")].map(link => link.textContent);
      await act(async () => toggle().click());
      expect(names()).toEqual(["Sam One"]);
      expect(localStorage.getItem(key)).toBe(stars);
      await act(async () => {
        localStorage.setItem(key, "{}");
        window.dispatchEvent(new Event("helix-profile-preferences"));
      });
      expect(names()).toEqual([]);
      expect(toggle().getAttribute("aria-pressed")).toBe("true");
      await act(async () => toggle().click());
      expect(names()).toEqual(["Sam One", "Sam Two"]);
      expect(router.state.location.search).toBe("?search=Sam&roles=Member&sort=joined");
    } finally {
      localStorage.removeItem(key);
    }
  });

  it("shows only the signed-in viewer’s stars when reopening the same directory", async () => {
    const defaults = { helixRole: null, joinedAt: null, lastSeenAt: null, revision: 1 };
    workspaceDirectory.members = [
      { ...defaults, id: "first", name: "Sam One", role: "Member" },
      { ...defaults, id: "second", name: "Sam Two", role: "Member" },
    ];
    const accounts = [
      { viewer: "member", star: "first", expected: "Sam One" },
      { viewer: "another", star: "second", expected: "Sam Two" },
    ];
    try {
      for (const { viewer, star } of accounts) {
        localStorage.setItem("helix-profile-preferences:" + viewer, JSON.stringify({ [star]: { favorite: true } }));
      }
      for (const { viewer, expected } of [...accounts, accounts[0]]) {
        workspaceDirectory.viewerId = viewer;
        selfAccess = { ...selfAccess, memberId: viewer };
        session.landing.mockResolvedValue({ ...signedIn, userId: viewer });
        await open("/members?favorites=1");
        await act(async () => vi.dynamicImportSettled());
        expect([...container.querySelectorAll("tbody a")].map(link => link.textContent)).toEqual([expected]);
        await act(async () => root.render(null));
      }
    } finally {
      for (const { viewer } of accounts) localStorage.removeItem("helix-profile-preferences:" + viewer);
    }
  });

  it("applies member role filters and toggles sortable headings without losing the filter", async () => {
    session.landing.mockResolvedValue(signedIn);
    workspaceDirectory.members = [
      { id: "admin", name: "Alex Admin", helixRole: null, role: "Admin", joinedAt: null, lastSeenAt: null, revision: 1 },
      { id: "other", name: "Sam Member", helixRole: null, role: "Member", joinedAt: null, lastSeenAt: null, revision: 1 },
    ];
    await open("/members?roles=Admin");
    expect(container.querySelector('[aria-label="1 member in current view"]')).not.toBeNull();
    expect(container.textContent).toContain("Alex Admin");
    expect(container.textContent).not.toContain("Sam Member");
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Order by Name"]')!.click());
    expect(router.state.location.search).toContain("direction=desc");
    expect(router.state.location.search).toContain("roles=Admin");
    expect(container.querySelector('th[aria-sort="descending"]')?.textContent).toBe("Name");
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Clear role filter"]')!.click());
    expect(container.querySelector('[aria-label="2 members in current view"]')).not.toBeNull();
  });

  it("lets an ordinary member read a directory profile without access controls", async () => {
    session.landing.mockResolvedValue(signedIn);
    selfAccess = { ...selfAccess, features: [] };
    const { initialLocalWorkspace } = await import("../ProjectManagement/local-repository");
    const work = initialLocalWorkspace();
    const task = work.tasks.find(item => item.kind === "task")!;
    const request = vi.mocked(fetch).getMockImplementation()!;
    vi.mocked(fetch).mockImplementation(async (input, init) => {
      if (String(input) !== "/api/projects") return request(input, init);
      return new Response(JSON.stringify({ ...work, viewerId: "member", canManage: false, tasks: [
        { ...task, projectId: null, title: "Assigned review", assigneeIds: ["other"], creatorId: "member" },
        { ...task, projectId: null, id: "created", title: "Created review", assigneeIds: [], creatorId: "other" },
      ] }));
    });
    workspaceDirectory.members = [{ id: "other", name: "Other Member", helixRole: "Engineer", role: "Member", joinedAt: null, lastSeenAt: null, revision: 1 }];
    await open("/members");
    const name = container.querySelector<HTMLAnchorElement>('a[href="/members/other"]')!;
    await act(async () => name.click());
    expect(router.state.location.pathname).toBe("/members/other");
    await act(async () => vi.dynamicImportSettled());
    await vi.waitFor(() => expect(container.querySelector('[aria-label="Open details"]')).not.toBeNull());
    await vi.waitFor(() => expect(container.textContent).toContain("Assigned review"));
    expect(container.textContent).not.toContain("Created review");
    await act(async () => container.querySelector<HTMLAnchorElement>('a[href="/members/other/created"]')!.click());
    expect(container.textContent).toContain("Created review");
    expect(container.textContent).not.toContain("Assigned review");
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Open details"]')!.click());
    const details = container.querySelector('[aria-label="Member details"]')!;
    expect(details.textContent).toContain("Engineer");
    expect(details.querySelector('a[href^="mailto:"]')).toBeNull();
    expect(details.textContent).not.toContain("Save access");
    expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).includes("action=members"))).toBe(false);
    await act(async () => container.querySelector<HTMLAnchorElement>('a[href="/members/other/projects"]')!.click());
    expect(router.state.location.pathname).toBe("/members/other/projects");
    expect(container.querySelector('[aria-label="Member details"]')).toBeNull();
  });

  it("hides member editing from members without an administrator grant", async () => {
    session.landing.mockResolvedValue(signedIn);
    selfAccess = { ...selfAccess, features: [] };
    workspaceDirectory.members = [{ id: "other", name: "Other Member", helixRole: null, role: "Member", joinedAt: null, lastSeenAt: null, revision: 1 }];
    await open("/members");
    expect(container.textContent).toContain("Other Member");
    expect(container.querySelector('[aria-label="Edit Other Member"]')).toBeNull();
  });

  it.each([
    { name: "Henrik Engdal", email: "henrik.engdal@helixnmbu.no", role: "Admin" },
    { name: "Åse Hansen", email: "ase@helixnmbu.no", role: "Member" },
  ])("shows $name without a fallback role when the directory has no position", async (account) => {
    session.landing.mockResolvedValue({ ...signedIn, account });
    await open("/");
    const trigger = container.querySelector('[aria-label="Profile menu"]');
    expect(trigger?.textContent).toContain(account.name);
    expect(trigger?.textContent).not.toContain(account.role);
    expect(trigger?.textContent).not.toContain("Member account");
    await profileMenu();
    const menu = document.querySelector('[aria-label="Account menu"]');
    expect(menu?.textContent).not.toContain(account.name);
    expect(menu?.textContent).not.toContain(account.role);
  });

  it("shows only the viewer's assigned position and refreshes it without another navigation", async () => {
    session.landing.mockResolvedValue(signedIn);
    selfAccess.roles = [
      { key: "team_member", label: "Team Member" },
      { key: "platform_administrator", label: "Platform administrator" },
    ];
    const viewer = { id: workspaceDirectory.viewerId, name: signedIn.account.name, helixRole: "Engineer", role: "Admin", joinedAt: null, lastSeenAt: null, revision: 1 } as const;
    workspaceDirectory.members = [{ ...viewer, id: "other", helixRole: "Another position" }, viewer];
    await open("/");
    const trigger = container.querySelector('[aria-label="Profile menu"]')!;
    expect(trigger.getAttribute("aria-description")).toBe("Engineer");
    expect(trigger.textContent).toContain("Engineer");
    expect(trigger.textContent).not.toMatch(/Another position|Admin|Team Member|Platform administrator/);
    const updated = "Vehicle Dynamics Lead, Deputy Project Manager";
    workspaceDirectory.members = [{ ...viewer, helixRole: updated }];
    await act(async () => window.dispatchEvent(new Event("helix-workspace-updated")));
    expect(trigger.querySelector('[title="' + updated + '"]')?.textContent).toBe(updated);
    workspaceDirectory.members = [{ ...viewer, helixRole: "   " }];
    await act(async () => window.dispatchEvent(new Event("helix-workspace-updated")));
    expect(trigger.hasAttribute("aria-description")).toBe(false);
    expect(trigger.textContent).not.toContain(updated);
  });

  it.each([
    { admin: true, management: false },
    { admin: true, management: true },
    { admin: false, management: true },
    { admin: false, management: false },
  ])("keeps toggle and purchase permissions independent for %o", async ({ admin, management }) => {
    session.landing.mockResolvedValue(signedIn);
    if (admin) selfAccess.roles = [{ key: "platform_administrator", label: "Platform administrator" }];
    if (management) workspaceDirectory.departments.push({ ...departmentDirectory[0], id: "management", name: "Management" });
    await open("/");
    expect(container.querySelector("footer")).toBeNull();
    await profileMenu();
    const menu = document.querySelector('[aria-label="Account menu"]')!;
    expect(menu.textContent?.includes("Workspace settings")).toBe(admin);
    expect(menu.textContent).not.toContain("Register a purchase");
    await profileMenu();
    await act(async () => sidebarItem("Finance")!.click());
    expect(!!sidebarItem("Purchases")).toBe(management);
    await act(async () => router.navigate("/finance/purchases"));
    await act(async () => vi.dynamicImportSettled());
    expect(router.state.location.pathname).toBe(management ? "/finance/purchases" : "/");
    expect(container.textContent?.includes("Register a purchase")).toBe(management);
    expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).includes("action=managementPurchases"))).toBe(management);
  });

  it("allows Management to register without access to financial reports", async () => {
    session.landing.mockResolvedValue(signedIn);
    financialsAllowed = false;
    workspaceDirectory.departments.push({ ...departmentDirectory[0], id: "management", name: "Management" });
    await open("/departments/management/purchases?legacy=1#claims");
    await vi.waitFor(() => expect(container.textContent).toContain("Register a purchase"));
    expect(router.state.location).toMatchObject({ pathname: "/finance/purchases", search: "?legacy=1", hash: "#claims" });
    expect(sidebarItem("Purchases")?.getAttribute("aria-current")).toBe("page");
    expect(sidebarItem("Income & Spend")).toBeUndefined();
    expect(sidebarItem("Budgets")).toBeUndefined();
  });

  it("saves just the selected toggle and keeps the last confirmed value after a failed write", async () => {
    session.landing.mockResolvedValue(signedIn);
    selfAccess.roles = [{ key: "platform_administrator", label: "Platform administrator" }];
    await open("/");
    await profileMenu();
    const settings = [...document.querySelectorAll<HTMLButtonElement>('[aria-label="Account menu"] button')].find(button => button.textContent === "Workspace settings")!;
    await act(async () => settings.click());
    expect(router.state.location.pathname).toBe("/settings/workspace");
    const calendar = container.querySelector<HTMLButtonElement>("#feature-calendar")!;
    const inbox = container.querySelector<HTMLButtonElement>("#feature-inbox")!;
    expect(calendar.getAttribute("aria-checked")).toBe("true");
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ saved: true }));
    await act(async () => calendar.click());
    expect(fetch).toHaveBeenCalledWith("/api/member-access", expect.objectContaining({
      method: "POST",
      headers: expect.objectContaining({ Authorization: "Bearer test-session-token" }),
      body: JSON.stringify({ action: "set_feature_toggle", key: "calendar", enabled: false }),
    }));
    expect(calendar.getAttribute("aria-checked")).toBe("false");
    expect(container.querySelector('[data-sidebar="content"] [aria-label="Calendar"]')).toBeNull();
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ error: "Unavailable" }, { status: 503 }));
    await act(async () => inbox.click());
    expect(inbox.getAttribute("aria-checked")).toBe("true");
    expect(container.querySelector('[data-sidebar="header"] [aria-label="Inbox"]')).not.toBeNull();
    await vi.waitFor(() => expect(document.querySelector('[data-sonner-toast]')?.textContent).toContain("Could not update Inbox"));
  });

  it("shows the seasons to platform administrators and sends others away without asking for them", async () => {
    session.landing.mockResolvedValue(signedIn);
    const request = vi.mocked(fetch).getMockImplementation()!;
    vi.mocked(fetch).mockImplementation(async (input, init) => String(input) === "/api/member-access?action=seasons" ? Response.json({ seasons: [
      { code: "S28", startsOn: "2027-08-01", endsOn: "2028-07-31", state: "upcoming" },
      { code: "S27", startsOn: "2026-08-01", endsOn: "2027-07-31", state: "current" },
    ] }) : request(input, init));
    const asked = () => vi.mocked(fetch).mock.calls.some(([url]) => String(url).includes("action=seasons"));
    await open("/settings/workspace");
    expect(router.state.location.pathname).toBe("/");
    expect(asked()).toBe(false);

    selfAccess.roles = [{ key: "platform_administrator", label: "Platform administrator" }];
    await act(async () => window.dispatchEvent(new Event("helix-member-access-changed")));
    await act(async () => router.navigate("/settings/workspace"));
    await vi.waitFor(() => expect([...container.querySelectorAll("tbody tr")].map(row => [...row.children].map(cell => cell.textContent))).toEqual([
      ["S28", "1 Aug 2027", "31 Jul 2028", "Upcoming"], ["S27", "1 Aug 2026", "31 Jul 2027", "Current"],
    ]));
  });

  it("resumes a protected link when the login page finds a signed-in session", async () => {
    session.landing.mockResolvedValueOnce(signedOut).mockResolvedValue(signedIn);
    await open("/user-guide?topic=language#language");
    expect(router.state.location).toMatchObject({ pathname: "/user-guide", search: "?topic=language", hash: "#language" });
  });

  it("handles a next parameter when the login page finds an existing session", async () => {
    session.landing.mockResolvedValue(signedIn);
    await open("/login?next=%2Fsettings%3Ftab%3Daccount%23language");
    expect(router.state.location).toMatchObject({ pathname: "/settings", search: "?tab=account", hash: "#language" });
  });

  it("rechecks Recruiting access when returning through a legacy link", async () => {
    session.landing.mockResolvedValueOnce(signedOut).mockResolvedValue(signedIn);
    selfAccess.features = [];
    await open("/recruitment?tab=positions");
    expect(router.state.location.pathname).toBe("/");
    expect(recruitment.list).not.toHaveBeenCalled();
    expect(recruitment.positions).not.toHaveBeenCalled();
  });

  it.each(["/calendar", "/mail"])("checks disabled features after sign-in and Back at %s", async path => {
    session.landing.mockResolvedValueOnce(signedOut).mockResolvedValue(signedIn);
    selfAccess.featureToggles = resolveFeatureToggles({ calendar: false, inbox: false });
    await open(path, ["/user-guide", path]);
    expect(router.state.location.pathname).toBe("/");
    await act(async () => router.navigate(-1));
    expect(router.state.location.pathname).toBe("/");
    await act(async () => router.navigate(-1));
    expect(router.state.location.pathname).toBe("/user-guide");
    expect(vi.mocked(fetch).mock.calls.some(([url]) => /^\/api\/(gmail|calendar)/.test(String(url)))).toBe(false);
  });

  it.each(["/calendar", "/mail"])("redirects disabled deep links at %s without requesting Google data", async path => {
    session.landing.mockResolvedValue(signedIn);
    selfAccess.featureToggles = resolveFeatureToggles({ calendar: false, inbox: false });
    await open(path);
    expect(router.state.location.pathname).toBe("/");
    expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).startsWith("/api/gmail"))).toBe(false);
  });

  it("opens Inbox using the existing mail route and translates the active destination", async () => {
    session.landing.mockResolvedValue(signedIn);
    await open("/");
    const inbox = container.querySelector<HTMLButtonElement>('[data-sidebar="header"] [aria-label="Inbox"]')!;
    expect(inbox.querySelector(".tabler-icon-inbox")).not.toBeNull();
    await act(async () => inbox.click());
    expect(router.state.location.pathname).toBe("/mail");
    await vi.waitFor(() => expect(inbox.getAttribute("data-active")).toBe("true"));
    const key = memberLanguageStorageKey(signedIn.account.email);
    try {
      window.localStorage.setItem(key, "nb");
      await act(async () => window.dispatchEvent(new StorageEvent("storage", { key })));
      expect(container.querySelector('[aria-label="Innboks"]')?.getAttribute("data-active")).toBe("true");
      expect(container.querySelector('[data-sidebar="content"] [aria-label="Avdelinger"]')).not.toBeNull();
      expect(container.querySelector('a[href="/user-guide"]')?.textContent).toBe("Brukerveiledning");
      expect(container.querySelector('[aria-label="Ny samtale"]')).not.toBeNull();
      expect(container.querySelector('[aria-label="Kalender"]')).not.toBeNull();
    } finally {
      window.localStorage.removeItem(key);
    }
  });

  it.each(["/", "/settings", "/teams/business-marketing/campaigns"])("removes preview notices from %s", async (path) => {
    session.landing.mockResolvedValue(signedIn);
    await open(path);
    expect(container.textContent).not.toMatch(/\bpreview\b|\bmockup\b|\bfictional\b|\bexample mode\b|added later/i);
    if (path === "/settings") {
      expect(container.querySelector('[aria-labelledby="member-settings-title"]')?.textContent).not.toMatch(/\bAdmin\b/);
    }
  });

  it.each(["/", "/chats", "/chats/00000000-0000-4000-8000-000000000001", "/profile", "/settings", "/user-guide#language", "/calendar", "/mail", "/recruiting", "/admin/access", "/teams/finance/budget", "/garage"])("sends signed-out visitors at %s to /login without rendering private content", async (path) => {
    await open(path);
    expect(router.state.location.pathname).toBe("/login");
    expect(container.textContent).toContain("Log in to your account");
    expect(reportMemberRender).not.toHaveBeenCalled();
    expect(container.textContent).not.toContain("Private CV editor");
    expect(container.textContent).not.toContain("What are we working on");
    expect(container.querySelector('a[href="https://helixnmbu.no"]')).toBeNull();
  });

  it("hides Recruiting and denies direct links to ordinary members", async () => {
    session.landing.mockResolvedValue({ ...signedIn, account: { ...signedIn.account, role: "Member" } });
    await open("/recruitment");
    expect(router.state.location.pathname).toBe("/");
    expect(container.querySelector('[aria-label="Recruiting"]')).toBeNull();
    expect(recruitment.list).not.toHaveBeenCalled();
  });

  it("keeps department rows out of navigation and blocks direct access to another team", async () => {
    session.landing.mockResolvedValue(signedIn);
    selfAccess = { ...selfAccess, features: ["team.finance"] };
    workspaceDirectory.departments = departmentDirectory.filter(department => department.name === "Finance");
    await open("/");
    expect(container.textContent).toContain("Finance");
    expect(container.textContent).not.toContain("Business & Marketing");
    expect(container.textContent).not.toContain("Financing");
    await act(async () => router.navigate("/teams/business-marketing/campaigns"));
    expect(router.state.location.pathname).toBe("/");
    expect(container.textContent).not.toContain("Partner Spotlight");
  });

  it.each([
    { department: true, financials: true },
    { department: true, financials: false },
    { department: false, financials: true },
    { department: false, financials: false },
  ])("groups financial tools under Finance while preserving independent access: $department / $financials", async ({ department, financials }) => {
    session.landing.mockResolvedValue(signedIn);
    workspaceDirectory.departments = department ? departmentDirectory.filter((item) => item.name === "Finance") : [];
    financialsAllowed = financials;
    await open("/");
    expect(Boolean(sidebarItem("Finance"))).toBe(financials);
    expect(sidebarItem("Departments")).toBeDefined();
    if (financials) await act(async () => sidebarItem("Finance")!.click());
    expect(container.querySelector('a[href="/departments/finance"]')).toBeNull();
    expect(Boolean(container.querySelector('a[href="/finance"]'))).toBe(financials);
    expect(Boolean(container.querySelector('a[href="/finance/budgets"]'))).toBe(financials);
  });

  it("redirects legacy recruitment links to the Recruiting route", async () => {
    session.landing.mockResolvedValue(signedIn);
    recruitment.session.mockResolvedValue({ email: signedIn.account.email });
    await open("/recruitment?season=S27#applications");
    expect(router.state.location.pathname).toBe("/recruiting/applications");
    expect(router.state.location.search).toBe("?season=S27");
    expect(router.state.location.hash).toBe("#applications");
  });

  it.each(["Admin", "Member"])("uses the server grant for %s and opens recruitment in the member shell", async role => {
    session.landing.mockResolvedValue({ ...signedIn, account: { ...signedIn.account, role } });
    recruitment.session.mockResolvedValue({ email: signedIn.account.email });
    await open("/");
    expect(sidebarItem("Management")).toBeUndefined();
    await act(async () => sidebarItem("Recruiting")!.click());
    expect(recruitment.list).not.toHaveBeenCalled();
    await act(async () => sidebarItem("Applications")!.click());
    expect(router.state.location.pathname).toBe("/recruiting/applications");
    await vi.waitFor(() => expect(container.querySelector("h1")?.textContent).toBe("Applications"));
    expect(sidebarItem("Applications")?.getAttribute("aria-current")).toBe("page");
    await act(async () => sidebarItem("Positions")!.click());
    expect(router.state.location.pathname).toBe("/recruiting/positions");
    expect(sidebarItem("Positions")?.getAttribute("aria-current")).toBe("page");
    expect(container.querySelector("h1")?.textContent).toBe("Positions");
    expect(container.querySelector('[role="tablist"]')).toBeNull();
    expect(container.querySelector('[aria-label="Profile menu"]')).not.toBeNull();
    expect(container.textContent).not.toContain("Recruiter sign in");
  });

  it.each(["/recruiting", "/recruiting/applications", "/recruiting/positions"])("does not load recruiting records at %s without the member feature", async path => {
    session.landing.mockResolvedValue(signedIn);
    recruitment.session.mockResolvedValue({ email: signedIn.account.email });
    selfAccess.features = [];
    await open(path);
    expect(router.state.location.pathname).toBe("/");
    expect(recruitment.list).not.toHaveBeenCalled();
    expect(recruitment.positions).not.toHaveBeenCalled();
  });

  it("loads recruiting records only on page entry while checking member access on focus", async () => {
    session.landing.mockResolvedValue(signedIn);
    recruitment.session.mockResolvedValue({ email: signedIn.account.email });
    recruitment.list.mockResolvedValue([{ id: "app", created_at: "2026-10-26", season: currentSeason(), full_name: "Applicant One", email: "one@example.test", position_title: "Engineer", study_program: "Robotics" }]);
    await open("/");
    expect(recruitment.session).toHaveBeenCalledOnce();
    expect(recruitment.list).not.toHaveBeenCalled();
    expect(recruitment.positions).not.toHaveBeenCalled();
    await act(async () => router.navigate("/recruiting"));
    await vi.waitFor(() => expect(container.textContent).toContain("Applicant One"));
    expect(reportMemberRender).toHaveBeenCalledWith("/recruiting/applications", "usable");
    expect(reportMemberRender).not.toHaveBeenCalledWith("/recruiting/applications", "rendered");
    expect(recruitment.list).toHaveBeenCalledOnce();
    expect(recruitment.positions).toHaveBeenCalledOnce();
    await act(async () => router.navigate("/profile"));
    const selfRequests = () => vi.mocked(fetch).mock.calls.filter(([url]) => url === "/api/member-access?action=self");
    expect(selfRequests()).toHaveLength(1);
    await act(async () => window.dispatchEvent(new Event("focus")));
    await act(async () => router.navigate("/recruiting"));
    expect(container.textContent).toContain("Applicant One");
    expect(selfRequests()).toHaveLength(2);
    expect(recruitment.session).toHaveBeenCalledOnce();
    expect(recruitment.list).toHaveBeenCalledTimes(2);
    expect(recruitment.positions).toHaveBeenCalledTimes(2);
    recruitment.list.mockResolvedValue([]);
    await act(async () => router.navigate("/profile"));
    await act(async () => router.navigate("/recruiting"));
    expect(container.textContent).not.toContain("Applicant One");
    expect(recruitment.list).toHaveBeenCalledTimes(3);
    expect(recruitment.positions).toHaveBeenCalledTimes(3);
    expect(recruitment.session).toHaveBeenCalledOnce();
  });

  it("clears private data and the sidebar grant when an operation is denied", async () => {
    session.landing.mockResolvedValue(signedIn);
    recruitment.session.mockResolvedValue({ email: signedIn.account.email });
    await open("/recruiting");
    recruitment.list.mockRejectedValue(new RecruitmentRequestError("Revoked", 403));
    await act(async () => router.navigate("/profile"));
    await act(async () => router.navigate("/recruiting"));
    expect(router.state.location.pathname).toBe("/");
    expect(container.querySelector('[aria-label="Recruiting"]')).toBeNull();
    expect(container.textContent).not.toContain("Applications");
  });

  const id = "b85511ec-6231-4d76-b49d-30a9f54a7a63";
  it.each([
    "/", "/settings", "/profile", "/mail", "/calendar", "/members", `/members/${id}/created`,
    `/tasks/${id}`, `/projects/${id}`, `/chats/${id}`, "/season-overview", "/project-management/overview",
    "/departments/mechanical-and-production/tasks", "/departments/business-and-marketing/projects",
    "/departments/management/vehicle-systems", "/departments/management/season-structure",
    "/production/bom", "/production/schedule", "/production/tasks", "/production/projects", "/business/tasks", "/business/projects", "/business/partner-deliverables", "/finance/tasks",
    "/recruiting", "/recruiting/applications", "/recruiting/positions", "/finance/purchases", "/sponsor-pipeline", "/partner-deals", "/partner-requests", "/partner-access", "/companies", "/contacts",
    "/teams/business-marketing/campaigns", "/teams/mechanical-production/projects", "/admin/access",
    "/finance/budgets/finance", "/finance/sponsor-reviews", "/finance/funding-applications",
  ])("preserves %s and its query and fragment through both sign-in paths", pathname => {
    const origin = "https://internal.helixnmbu.no";
    const from = { pathname, search: "?q=%C3%85s&view=open", hash: "#details" };
    const expected = pathname + from.search + from.hash;
    expect(memberLoginDestination({ from })).toBe(expected);
    expect(googleSignInRequest({ from }, origin).callbackURL).toBe(origin + expected);
  });

  it.each([
    { pathname: "/settings", search: "oops" },
    { pathname: "/profile", hash: 4 },
    { pathname: "/calendar", search: "?q=x#bad" },
  ])("rejects a malformed router location %j", from => {
    const origin = "https://internal.helixnmbu.no";
    expect(memberLoginDestination({ from })).toBe("/");
    expect(googleSignInRequest({ from }, origin).callbackURL).toBe(origin + "/");
  });

  it.each([
    "/tasks/no-id", "/departments/unknown/tasks", "/departments/finance/projects/other",
    "/teams/finance/unknown", "/teams/finance/%2f%2foutside", "/business/settings", "/%2Fexternal.example", "/%5Cexternal.example", "/login?next=/profile",
    "/unknown/../profile", "/tasks/%2e%2e/calendar", "/mail?bad=%zz", "/ma\nil", "/settings//",
  ])("falls back to Home for %s in both sign-in paths", from => {
    const origin = "https://internal.helixnmbu.no";
    expect(memberLoginDestination({ from })).toBe("/");
    expect(googleSignInRequest(from, origin).callbackURL).toBe(origin + "/");
  });

  it.each([
    ["/user-guide", "/user-guide"],
    ["/user-guide#language", "/user-guide#language"],
    ["/user-guide/unknown", "/"],
    ["/user-guide-other#language", "/"],
  ])("preserves only the guide route and its topic through login for %s", (from, expected) => {
    const origin = "https://internal.helixnmbu.no";
    expect(memberLoginDestination({ from })).toBe(expected);
    expect(googleSignInRequest(from, origin).callbackURL).toBe(origin + expected);
  });

  it("preserves recruitment as a safe member login destination", () => {
    expect(memberLoginDestination({ from: "/recruiting" })).toBe("/recruiting");
    expect(googleSignInRequest("/recruiting", "https://internal.helixnmbu.no").callbackURL).toBe("https://internal.helixnmbu.no/recruiting");
  });

  it("opens financial pages for an authorized member and keeps financing capability checks", async () => {
    session.landing.mockResolvedValue(signedIn);
    selfAccess = { ...selfAccess, features: ["*"] };
    await open("/");
    const finance = [...container.querySelectorAll<HTMLButtonElement>("button")].find(button => button.textContent?.trim() === "Finance")!;
    await act(async () => finance.click());
    expect(container.querySelector('a[href="/finance/budgets"]')).not.toBeNull();
    expect(container.querySelector('a[href="/finance/purchases"]')).toBeNull();
    expect(container.querySelector('a[href="/departments/management/purchases"]')).toBeNull();
    expect(container.querySelector('a[href="/finance/financing"]')).toBeNull();
    expect(container.textContent).not.toContain("Expenses");
    await act(async () => router.navigate("/finance/financing"));
    await vi.waitFor(() => expect(router.state.location.pathname).toBe("/finance"));
    await act(async () => vi.dynamicImportSettled());
    await vi.waitFor(() => expect(container.querySelector("h1")?.textContent).toBe("Income & Spend"));
    expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).includes("action=financing"))).toBe(false);
    expect(container.textContent).not.toContain("Hidden Supplier");
    await act(async () => router.navigate("/finance/funding"));
    await vi.waitFor(() => expect(router.state.location.pathname).toBe("/finance"));
    expect(container.textContent).not.toContain("Add funding");
    await act(async () => router.navigate("/teams/finance/budget?season=S27#items"));
    expect(router.state.location.pathname).toBe("/finance/budgets");
    expect(router.state.location.search).toBe("?season=S27");
    expect(router.state.location.hash).toBe("#items");
    await act(async () => router.navigate("/teams/finance/expenses?view=open#claims"));
    await act(async () => vi.dynamicImportSettled());
    expect(router.state.location.pathname).toBe("/");
    expect(router.state.location.search).toBe("");
    expect(router.state.location.hash).toBe("");
    expect(container.textContent).not.toContain("Register a purchase");
  });

  it("opens a department budget from its dashboard card and returns through the parent breadcrumb", async () => {
    session.landing.mockResolvedValue(signedIn);
    await open("/finance/budgets");
    await act(async () => vi.dynamicImportSettled());
    const href = "/finance/budgets/mechanical-and-production";
    await vi.waitFor(() => expect(container.querySelector(`a[href="${href}"]`)).not.toBeNull());
    const scrollArea = container.querySelector<HTMLElement>('[data-slot="member-page-content"]')!;
    scrollArea.scrollTop = 300;
    await act(async () => container.querySelector<HTMLAnchorElement>(`a[href="${href}"]`)!.click());
    await vi.waitFor(() => expect(container.querySelector("h1")?.textContent).toBe("Mechanical & Production"));
    expect(router.state.location.pathname).toBe(href);
    expect(scrollArea.isConnected).toBe(true);
    expect(container.querySelector('[data-slot="member-page-content"]')).toBe(scrollArea);
    expect(scrollArea.scrollTop).toBe(0);
    const breadcrumb = container.querySelector('[aria-label="breadcrumb"]')!;
    expect(breadcrumb.textContent).toContain("Budgets");
    expect(breadcrumb.textContent).toContain("Mechanical & Production");
    const parent = [...breadcrumb.querySelectorAll("a")].find(button => button.textContent === "Budgets")!;
    scrollArea.scrollTop = 300;
    await act(async () => parent.click());
    expect(scrollArea.isConnected).toBe(true);
    expect(container.querySelector('[data-slot="member-page-content"]')).toBe(scrollArea);
    expect(scrollArea.scrollTop).toBe(0);
    expect(router.state.location.pathname).toBe("/finance/budgets");
    expect(container.querySelector("h1")?.textContent).toBe("Budgets");
    expect(vi.mocked(fetch).mock.calls.some(([url]) => /action=(departmentBudgetPackages|projectBudgets)/.test(String(url)))).toBe(false);
  });

  it("preserves finance pages as member login destinations", () => {
    const origin = "https://internal.helixnmbu.no";
    expect(memberLoginDestination({ from: "/finance/budgets?season=S27#items" })).toBe("/finance/budgets?season=S27#items");
    expect(memberLoginDestination({ from: "/teams/finance/expenses?legacy=1#claims" })).toBe("/finance/purchases?legacy=1#claims");
    expect(googleSignInRequest("/finance/purchases", origin).callbackURL).toBe(`${origin}/finance/purchases`);
    expect(googleSignInRequest("/teams/finance/budget", origin).callbackURL).toBe(`${origin}/teams/finance/budget`);
  });

  it("places Calendar below Home and removes notification history", async () => {
    session.landing.mockResolvedValue(signedIn);
    await open("/");
    expect(container.querySelector('[aria-label="Notifications"]')).toBeNull();
    expect(container.querySelector('[data-sidebar="content"] [aria-label="Calendar"]')).not.toBeNull();
    expect(container.querySelector('[data-sidebar="content"] [aria-label="Inbox"]')).toBeNull();
    expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).includes("reviewNotifications"))).toBe(false);
  });

  it("uses guarded navigation to the User Guide without leaving a cancelled edit", async () => {
    session.landing.mockResolvedValue(signedIn);
    await open("/profile");
    await vi.waitFor(() => expect(container.querySelector('[data-profile-editor="classic"]')).not.toBeNull());
    const link = container.querySelector<HTMLAnchorElement>('a[href="/user-guide"]')!;
    expect(link.textContent).toBe("User Guide");
    await act(async () => link.click());
    expect(session.editorNavigate).toHaveBeenCalledWith("/user-guide", link);
    expect(router.state.location.pathname).toBe("/profile");
  });

  it("searches the guide, follows a topic, goes Back and clears an empty result", async () => {
    session.landing.mockResolvedValue(signedIn);
    await open("/");
    await act(async () => container.querySelector<HTMLAnchorElement>('a[href="/user-guide"]')!.click());
    expect(router.state.location.pathname).toBe("/user-guide");
    await vi.waitFor(() => expect(container.querySelector('[aria-label="breadcrumb"]')?.textContent).toBe("User Guide"));
    const search = (text: string) => act(async () => {
      const input = container.querySelector('input[type="search"]')!;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, text);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await search("settings language");
    await act(async () => container.querySelector<HTMLAnchorElement>('a[href="/user-guide#language"]')!.click());
    expect(router.state.location.hash).toBe("#language");
    expect(container.querySelector("article")?.textContent).toContain("CV interface language");
    await act(async () => router.navigate(-1));
    expect(container.querySelector<HTMLInputElement>('input[type="search"]')?.value).toBe("settings language");
    await search("unknown search term");
    expect(container.textContent).toContain("No matching topics.");
    expect(container.querySelector('a[href="/user-guide#language"]')).toBeNull();
    await act(async () => [...container.querySelectorAll("button")].find(item => item.textContent === "Clear search")!.click());
    expect(container.querySelector('a[href="/user-guide#language"]')).not.toBeNull();
  });

  it("opens a guide topic directly and returns to the index from an unknown link", async () => {
    session.landing.mockResolvedValue(signedIn);
    await open("/user-guide#language");
    await vi.waitFor(() => expect(container.querySelector("article")?.textContent).toContain("CV document stays the same"));
    await act(async () => router.navigate("/user-guide#missing"));
    expect(container.querySelector("h1")?.textContent).toBe("This topic is unavailable.");
    await act(async () => container.querySelector<HTMLAnchorElement>('a[href="/user-guide"]')!.click());
    expect(router.state.location.hash).toBe("");
    expect(container.querySelector("h1")?.textContent).toBe("User Guide");
  });

  it("uses effective permissions for the guide index and direct topic links", async () => {
    session.landing.mockResolvedValue(signedIn);
    financialsAllowed = false;
    await open("/user-guide");
    const topic = (id: string) => container.querySelector<HTMLAnchorElement>(`a[href="/user-guide#${id}"]`);
    await vi.waitFor(() => expect(topic("membership")).not.toBeNull());
    expect(topic("position")).toBeNull();
    expect(topic("finance")).toBeNull();
    expect(topic("recruiting")).toBeNull();
    await act(async () => router.navigate("/user-guide#recruiting"));
    expect(container.querySelector("h1")?.textContent).toBe("This topic is unavailable.");
    expect(container.querySelector("article ol")).toBeNull();
  });

  async function reportDialog() {
    const footer = container.querySelector('[data-sidebar="footer"]')!;
    expect(footer.querySelector('a[href^="mailto:"]')).toBeNull();
    const trigger = [...footer.querySelectorAll("button")].find(item => item.textContent === "Report a bug")!;
    await act(async () => trigger.click());
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!;
    const title = dialog.querySelector<HTMLInputElement>("#report-title")!;
    const description = dialog.querySelector<HTMLTextAreaElement>("#report-description")!;
    const send = dialog.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    const fill = async (field: HTMLInputElement | HTMLTextAreaElement, value: string) => {
      await act(async () => {
        Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), "value")!.set!.call(field, value);
        field.dispatchEvent(new Event("input", { bubbles: true }));
      });
    };
    return { dialog, title, description, send, fill };
  }

  it("closes an open report when disabled and lets the member resume after re-enabling", async () => {
    session.landing.mockResolvedValue(signedIn);
    await open("/");
    const { title, fill } = await reportDialog();
    await fill(title, "My draft");
    selfAccess.featureToggles.feedback = false;
    await act(async () => window.dispatchEvent(new Event("focus")));
    expect(document.querySelector("#report-title")).toBeNull();
    expect(container.querySelector('[data-sidebar="footer"]')?.textContent).not.toContain("Report a bug");

    selfAccess.featureToggles.feedback = true;
    await act(async () => window.dispatchEvent(new Event("focus")));
    expect(document.querySelector("#report-title")).toBeNull();
    expect((await reportDialog()).title.value).toBe("My draft");
  });

  it("validates feedback in place and cancels without leaving the editor or posting", async () => {
    session.landing.mockResolvedValue(signedIn);
    await open("/profile");
    const { dialog, title, description, send, fill } = await reportDialog();
    expect(dialog.textContent).toContain("Software & Autonomous");
    expect(dialog.textContent).toContain("your name");
    expect(title.maxLength).toBe(180);
    expect(description.maxLength).toBe(2000);
    await fill(title, "   ");
    await act(async () => send.click());
    expect(title.getAttribute("aria-invalid")).toBe("true");
    expect(description.getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(title);
    await act(async () => [...dialog.querySelectorAll("button")].find(button => button.textContent === "Cancel")!.click());
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(router.state.location.pathname).toBe("/profile");
    expect(session.editorNavigate).not.toHaveBeenCalled();
    expect(vi.mocked(fetch).mock.calls.some(([, init]) => String(init?.body).includes("submit_member_feedback"))).toBe(false);
  });

  it.each([["/projects", true], ["/", false]])("keeps an open report on %s scoped to the member viewport across a resize", async (path, hidden) => {
    session.landing.mockResolvedValue(signedIn);
    await open(path);
    const { dialog, title, fill } = await reportDialog();
    await fill(title, "Still editing");
    const gate = dialog.closest("[data-member-viewport-content]")!;
    const width = window.innerWidth;
    const resize = async (value: number) => act(async () => {
      Object.defineProperty(window, "innerWidth", { configurable: true, value });
      window.dispatchEvent(new Event("resize"));
    });
    try {
      await resize(767);
      expect(gate.hasAttribute("inert")).toBe(hidden);
      await resize(768);
      expect(gate.hasAttribute("inert")).toBe(false);
      expect(document.querySelector<HTMLInputElement>("#report-title")?.value).toBe("Still editing");
    } finally {
      await resize(width);
    }
  });

  it("releases a stalled submission and focuses the safe retry action", async () => {
    session.landing.mockResolvedValue(signedIn);
    await open("/");
    const { title, description, send, fill } = await reportDialog();
    await fill(title, "Inbox");
    await fill(description, "A missing message");
    const request = vi.mocked(fetch).getMockImplementation()!;
    const posts: string[] = [];
    vi.mocked(fetch).mockImplementation(async (input, init) => {
      if (!String(init?.body).includes("submit_member_feedback")) return request(input, init);
      posts.push(String(init!.body));
      if (posts.length === 1) return new Promise<Response>(() => {});
      return Response.json({ submissionId: JSON.parse(posts[1]).submissionId });
    });
    vi.useFakeTimers();
    try {
      await act(async () => send.click());
      expect(send.disabled).toBe(true);
      await act(async () => { await vi.advanceTimersByTimeAsync(15_000); });
      expect(send.disabled).toBe(false);
      expect(send.textContent).toBe("Retry submission");
      expect(document.activeElement).toBe(send);
      expect(title.value).toBe("Inbox");
      expect(description.value).toBe("A missing message");
      await act(async () => send.click());
      expect(posts).toHaveLength(2);
      expect(posts[1]).toBe(posts[0]);
      expect(document.querySelector('[role="dialog"]')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("preserves a rejected report and retries a lost receipt with the exact original submission", async () => {
    session.landing.mockResolvedValue(signedIn);
    await open("/");
    const request = vi.mocked(fetch).getMockImplementation()!;
    const attempts: string[] = [];
    let release!: (response: Response) => void;
    vi.mocked(fetch).mockImplementation(async (input, init) => {
      if (!String(init?.body).includes("submit_member_feedback")) return request(input, init);
      attempts.push(String(init!.body));
      if (attempts.length === 1) return Response.json({ code: "feedback_unavailable" }, { status: 503 });
      if (attempts.length === 2) return Response.json({});
      return new Promise(resolve => { release = resolve; });
    });
    const { dialog, title, description, send, fill } = await reportDialog();
    await fill(title, "  Inbox  ");
    await fill(description, "  A message disappeared.  ");
    await act(async () => send.click());
    expect(title.value).toBe("  Inbox  ");
    expect(description.value).toBe("  A message disappeared.  ");
    expect(title.readOnly).toBe(false);
    await act(async () => send.click());
    expect(send.textContent).toBe("Retry submission");
    expect(title.readOnly).toBe(true);
    expect(description.readOnly).toBe(true);
    await act(async () => dialog.querySelector<HTMLButtonElement>('[data-slot="dialog-close"]')!.click());
    const retry = await reportDialog();
    expect(retry.description.value).toBe(description.value);
    await act(async () => { retry.send.click(); retry.send.click(); });
    expect(retry.send.disabled).toBe(true);
    expect(attempts).toHaveLength(3);
    expect(attempts[2]).toBe(attempts[1]);
    expect(attempts[1]).toBe(attempts[0]);
    const report = JSON.parse(attempts[2]);
    expect(report).toEqual({ action: "submit_member_feedback", submissionId: expect.any(String), type: "bug",
      title: "Inbox", description: "A message disappeared." });
    await act(async () => release(Response.json({ submissionId: report.submissionId })));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(router.state.location.pathname).toBe("/");
    expect(container.textContent).not.toContain("Report submitted");
    expect(container.querySelector('a[href^="/tasks/"]')).toBeNull();
  });

  it.each([undefined, 0, 25, 100, -1, 101])("shows only reported monthly usage for a connected provider (%s)", async monthlyUsagePercent => {
    session.landing.mockResolvedValue(signedIn);
    selfAccess.modelProviders = { chatgpt: { connected: true, availableModels: [], monthlyUsagePercent } };
    await open("/");
    expect(container.querySelector('[data-sidebar="footer"] button[aria-label^="Usage"]')).toBeNull();
    await act(async () => container.querySelector<HTMLButtonElement>('button[aria-label="Profile menu"]')!.click());
    const usage = document.querySelector<HTMLButtonElement>('[aria-label="Account menu"] button[aria-label^="Usage"]')!;
    const valid = monthlyUsagePercent !== undefined && monthlyUsagePercent >= 0 && monthlyUsagePercent <= 100;
    expect(usage.textContent).toContain(valid ? `${monthlyUsagePercent}%` : "—");
    expect(usage.querySelector("circle[pathLength]") !== null).toBe(valid);
    await act(async () => usage.click());
    expect(router.state.location.hash).toBe("#model-providers");
    expect(document.activeElement?.id).toBe("model-providers");
  });

  it("keeps the root private until membership verification completes", async () => {
    let release!: (landing: typeof signedIn) => void;
    session.landing.mockImplementation(() => new Promise((resolve) => { release = resolve; }));
    await open("/");
    expect(container.querySelector("#home-attention")).toBeNull();
    await act(async () => release(signedIn));
    expect(container.querySelector("#home-attention")).not.toBeNull();
    expect(router.state.location.pathname).toBe("/");
  });

  it("returns signed-in visitors from /login to / and supports sign-out", async () => {
    session.landing.mockResolvedValue(signedIn);
    selfAccess.appConnections = { gmail: true, calendar: false };
    await open("/login");
    expect(router.state.location.pathname).toBe("/");
    await act(async () => router.navigate("/chats"));
    const email = signedIn.account.email;
    setCachedGmailList(email, "inbox", { messages: [], nextPageToken: null });
    expect(getCachedGmailConnection(email)).toBe(true);
    session.landing.mockResolvedValue(signedOut);
    await profileMenu();
    const signOut = [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find(item => item.textContent?.includes("Sign out"));
    await act(async () => signOut?.click());
    expect(session.signOut).toHaveBeenCalledOnce();
    expect(router.state.location.pathname).toBe("/login");
    expect(getCachedGmailList(email, "inbox")).toBeNull();
    expect(getCachedGmailConnection(email)).toBeNull();
  });

  it("changes and remembers appearance from the profile menu", async () => {
    session.landing.mockResolvedValue(signedIn);
    await open("/");
    await profileMenu();
    const appearance = [...document.querySelectorAll<HTMLButtonElement>('[aria-labelledby="member-appearance-label member-appearance-value"]')][0];
    await act(async () => appearance?.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "ArrowDown" })));
    const dark = [...document.querySelectorAll<HTMLElement>('[role="menuitemradio"]')].find(item => item.textContent?.includes("Dark"));
    expect(dark).toBeDefined();
    await act(async () => dark?.click());
    expect(document.documentElement.dataset.memberTheme).toBe("dark");
    expect(window.localStorage.getItem("helix-member-theme")).toBe("dark");
    await act(async () => router.navigate("/profile"));
    expect(document.documentElement.dataset.memberTheme).toBe("dark");
    expect(container.querySelector('[aria-label="Profile menu"]')).not.toBeNull();
  });

  it("lets the editor save or confirm unsaved changes before sidebar navigation or sign-out", async () => {
    session.landing.mockResolvedValue(signedIn);
    await open("/profile");
    const home = container.querySelector<HTMLAnchorElement>('a[aria-label="Home"][href="/"]')!;
    await act(async () => home.click());
    expect(session.editorNavigate).toHaveBeenCalledWith("/", home);
    await act(async () => sidebarItem("Finance")!.click());
    const budgets = container.querySelector<HTMLAnchorElement>('a[href="/finance/budgets"]')!;
    await act(async () => budgets.click());
    expect(session.editorNavigate).toHaveBeenLastCalledWith("/finance/budgets", budgets);
    expect(router.state.location.pathname).toBe("/profile");
    await profileMenu();
    const signOut = [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find(item => item.textContent?.includes("Sign out"));
    await act(async () => signOut?.click());
    expect(session.editorSignOut).toHaveBeenCalledOnce();
    expect(session.signOut).not.toHaveBeenCalled();
    expect(router.state.location.pathname).toBe("/profile");
  });

  it("keeps profile and CV access in the account panel and guards Settings navigation from the editor", async () => {
    session.landing.mockResolvedValue(signedIn);
    await open("/");
    expect(sidebarItem("Business & Marketing")).toBeUndefined();
    expect(sidebarItem("Finance")).toBeDefined();
    expect(sidebarItem("Mechanical & Production")).toBeUndefined();
    expect(sidebarItem("Departments")).toBeDefined();
    expect(container.querySelector('a[href^="/profile"]')).toBeNull();
    expect(container.querySelector('[aria-label="Profile"]')).toBeNull();
    expect(container.querySelector('[data-sidebar="footer"]')?.textContent).not.toContain("Settings");
    await profileMenu();
    const profile = [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find(item => item.textContent === "Profile");
    expect(profile).toBeDefined();
    await act(async () => profile?.click());
    expect(router.state.location.pathname).toBe("/profile");
    expect(container.textContent).toContain("Private CV editor");
    await profileMenu();
    const settings = [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find(item => item.textContent === "Settings");
    await act(async () => settings?.click());
    expect(session.editorNavigate).toHaveBeenCalledWith("/settings", container.querySelector('[aria-label="Profile menu"]'));
    expect(router.state.location.pathname).toBe("/profile");
  });

  it("reuses the member's connection flags in a new chat and refreshes them on focus", async () => {
    session.landing.mockResolvedValue(signedIn);
    selfAccess.appConnections = { gmail: true, calendar: false };
    await open("/chats");
    const badges = () => container.querySelector('[role="group"][aria-label="App connections"]')!;
    expect(badges().querySelector('[aria-label="Gmail"]')).not.toBeNull();
    await act(async () => router.navigate("/members"));
    await act(async () => router.navigate("/chats"));
    expect(badges().querySelector('[aria-label="Gmail"]')).not.toBeNull();
    selfAccess.appConnections = { gmail: false, calendar: true };
    await act(async () => window.dispatchEvent(new Event("focus")));
    expect(badges().querySelector('[aria-label="Gmail"]')).toBeNull();
    expect(badges().querySelector('img[alt="Google Calendar"]')).not.toBeNull();
    selfAccess.appConnections = { gmail: true, calendar: true };
    selfAccess.featureToggles = resolveFeatureToggles({ inbox: false, calendar: false });
    await act(async () => window.dispatchEvent(new Event("focus")));
    expect(badges().querySelector('[aria-label="Gmail"], img[alt="Google Calendar"]')).toBeNull();
    expect(getCachedGmailConnection(signedIn.account.email)).toBeNull();
    expect(vi.mocked(fetch).mock.calls.filter(([url]) => String(url).startsWith("/api/gmail"))).toHaveLength(0);
  });

  it.each([true, false, null])("only shows confirmed app badges when Gmail reports %s", async connected => {
    gmailConnected = connected;
    session.landing.mockResolvedValue(signedIn);
    await open("/chats");
    const input = container.querySelector('[aria-label="Ask Helix"]')!;
    const apps = container.querySelector('[role="group"][aria-label="App connections"]')!;
    const suggestions = container.querySelector('[aria-label="Helix suggestions"]')!;
    expect(input.closest("form")?.textContent).not.toContain("App connections");
    expect(input.compareDocumentPosition(apps) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(apps.compareDocumentPosition(suggestions) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(container.querySelector('[aria-labelledby="new-chat-title"] img[src="/Vector.png"]')).toBeNull();
    const labels = [...apps.querySelectorAll("a")].map(link => link.getAttribute("aria-label"));
    expect(labels).toEqual(["View all app connections"]);
    expect(!!apps.querySelector('[aria-label="Gmail"]')).toBe(connected === true);
    expect(apps.textContent).toBe(connected ? "" : "Connect apps");
    await act(async () => apps.querySelector<HTMLAnchorElement>("a")!.click());
    expect(router.state.location.pathname).toBe("/settings");
    expect(router.state.location.hash).toBe("#app-connections");
  });

  it("separates personal Google apps from model providers for members without admin access", async () => {
    session.landing.mockResolvedValue({ ...signedIn, account: { ...signedIn.account, role: "Member" } });
    selfAccess.features = [];
    await open("/chats");
    const apps = container.querySelector('[role="group"][aria-label="App connections"]')!;
    await act(async () => apps.querySelector<HTMLAnchorElement>('a[aria-label="View all app connections"]')!.click());
    expect(document.activeElement?.id).toBe("app-connections");
    expect(container.querySelector("#google-calendar")?.textContent).toContain("Google Calendar");
    const settings = container.querySelector("#app-connections")!;
    expect(settings.querySelectorAll('[role="switch"]:disabled')).toHaveLength(2);
    expect(settings.querySelectorAll('[role="switch"]')).toHaveLength(4);
    expect(settings.textContent).not.toContain("ChatGPT");
    expect(container.querySelector("#model-providers #chatgpt")?.textContent).toContain("Connect ChatGPT");
  });

  it.each([
    { inbox: false, calendar: true },
    { inbox: true, calendar: false },
    { inbox: false, calendar: false },
  ])("only shows and requests enabled Google connections with %o", async ({ inbox, calendar }) => {
    session.landing.mockResolvedValue(signedIn);
    selfAccess.featureToggles = resolveFeatureToggles({ inbox, calendar });
    gmailConnected = true;
    const request = vi.mocked(fetch).getMockImplementation()!;
    const calendarStatus = "/api/gmail?action=calendar&status=1";
    vi.mocked(fetch).mockImplementation(async (input, init) => String(input) === calendarStatus
      ? Response.json({ connected: true })
      : request(input, init));

    await open("/chats");
    const badges = container.querySelector('[role="group"][aria-label="App connections"]')!;
    expect(!!badges.querySelector('[aria-label="Gmail"]')).toBe(inbox);
    expect(!!badges.querySelector('img[alt="Google Calendar"]')).toBe(calendar);

    await act(async () => router.navigate("/settings"));
    expect(!!container.querySelector("#gmail")).toBe(inbox);
    expect(!!container.querySelector("#email-signature")).toBe(inbox);
    expect(!!container.querySelector("#google-calendar")).toBe(calendar);
    expect(container.querySelector("#google-drive")).not.toBeNull();
    const requests = vi.mocked(fetch).mock.calls.map(([url]) => String(url));
    expect(requests.includes("/api/gmail-status")).toBe(inbox);
    expect(requests.includes("/api/gmail?action=signature")).toBe(inbox);
    expect(requests.includes(calendarStatus)).toBe(calendar);
  });

  it("closes the pending Gmail disconnect prompt if Inbox becomes unavailable", async () => {
    session.landing.mockResolvedValue(signedIn);
    gmailConnected = true;
    await open("/settings");
    const toggle = container.querySelector<HTMLButtonElement>('#gmail [role="switch"]')!;
    await act(async () => toggle.click());
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain("Disconnect Gmail");

    selfAccess.featureToggles = resolveFeatureToggles({ inbox: false });
    await act(async () => window.dispatchEvent(new Event("focus")));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(container.querySelector("#gmail")).toBeNull();
    expect(container.querySelector("#google-calendar")).not.toBeNull();
    expect(fetch).not.toHaveBeenCalledWith("/api/gmail-disconnect", expect.anything());
  });

  it("searches the app list and expands details for upcoming apps", async () => {
    session.landing.mockResolvedValue(signedIn);
    await open("/settings#app-connections");
    const card = container.querySelector("#app-connections")!;
    const search = card.querySelector<HTMLInputElement>('[type="search"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(search, "drive");
      search.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(card.querySelectorAll('[role="switch"]')).toHaveLength(1);
    expect(card.querySelector('[role="switch"]')?.getAttribute("aria-label")).toBe("Google Drive");
    await act(async () => card.querySelector<HTMLButtonElement>('[aria-label="Google Drive details"]')!.click());
    expect(card.textContent).toContain("separate permission");
  });

  it.each([
    ["en", "Open Inbox", "Use Inbox to read, find and send email."],
    ["nb", "Åpne Innboks", "Bruk Innboks til å lese, finne og sende e-post."],
  ])("links connected Gmail to Inbox in %s from Settings", async (language, label, description) => {
    gmailConnected = true;
    session.landing.mockResolvedValue(signedIn);
    const key = memberLanguageStorageKey(signedIn.account.email);
    window.localStorage.setItem(key, language);
    try {
      await open("/settings#app-connections");
      const gmail = container.querySelector("#app-connections #gmail")!;
      expect(gmail.textContent).toContain(description);
      await act(async () => gmail.querySelector<HTMLButtonElement>('[aria-label="Gmail details"]')!.click());
      const link = gmail.querySelector<HTMLAnchorElement>('a[href="/mail"]')!;
      expect(link.textContent).toBe(label);
      await act(async () => link.click());
      expect(router.state.location.pathname).toBe("/mail");
    } finally {
      window.localStorage.removeItem(key);
    }
  });

  it("keeps Gmail connected until the member confirms disconnection", async () => {
    gmailConnected = true;
    selfAccess.appConnections = { gmail: true, calendar: false };
    session.landing.mockResolvedValue(signedIn);
    await open("/settings#app-connections");
    const toggle = container.querySelector<HTMLButtonElement>('#app-connections [role="switch"][aria-label="Gmail"]')!;
    await act(async () => toggle.click());
    expect(toggle.getAttribute("aria-checked")).toBe("true");
    const dialogButton = (name: string) => [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find(button => button.textContent === name)!;
    await act(async () => dialogButton("Cancel").click());
    expect(toggle.getAttribute("aria-checked")).toBe("true");
    expect(fetch).not.toHaveBeenCalledWith("/api/gmail-disconnect", expect.anything());
    await act(async () => toggle.click());
    selfAccess.appConnections = { gmail: false, calendar: false };
    await act(async () => dialogButton("Disconnect").click());
    expect(fetch).toHaveBeenCalledWith("/api/gmail-disconnect", expect.objectContaining({ method: "POST" }));
    expect(vi.mocked(fetch).mock.calls.filter(([url]) => url === "/api/member-access?action=self")).toHaveLength(2);
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    await act(async () => toggle.click());
    expect(router.state.location.pathname).toBe("/mail");
  });

  async function openModelPicker() {
    const picker = container.querySelector<HTMLButtonElement>('button[aria-label^="Select model"]')!;
    await act(async () => {
      picker.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    });
    return picker;
  }

  it.each(["missing", "disconnected", "empty"])("offers provider settings without model choices when access is %s", async state => {
    session.landing.mockResolvedValue(signedIn);
    if (state !== "missing") {
      selfAccess.modelProviders = { chatgpt: {
        connected: state !== "disconnected",
        availableModels: state === "empty" ? [] : [{ id: "stale", name: "Stale model" }],
      } };
    }
    await open("/chats");
    const picker = await openModelPicker();
    expect(container.querySelector('[data-sidebar="footer"] button[aria-label^="Usage"]')).toBeNull();
    expect(picker.textContent).toBe("Select model");
    expect(document.querySelector('[role="menuitemradio"]')).toBeNull();
    const menu = document.querySelector('[role="menu"]')!;
    expect(menu.textContent).toBe("+ Add provider");
    expect(menu.querySelector('[role="separator"]')).toBeNull();
    await act(async () => menu.querySelector<HTMLAnchorElement>('a[href="/settings#model-providers"]')!.click());
    expect(router.state.location.hash).toBe("#model-providers");
  });

  it("only offers the member's models and shows the provider logo beside each choice and the selection", async () => {
    session.landing.mockResolvedValue(signedIn);
    selfAccess.modelProviders = { chatgpt: { connected: true, availableModels: [
      { id: "auto", name: "Auto" },
      { id: "a", name: "Model A" },
      { id: "b", name: "Model B" },
    ] } };
    await open("/chats");
    const picker = await openModelPicker();
    const options = [...document.querySelectorAll<HTMLElement>('[role="menuitemradio"]')];
    expect(options.map(option => option.textContent)).toEqual(["Model A", "Model B"]);
    expect(options.every(option => option.querySelector('img[src="/openai-logo.png"][alt="ChatGPT"]'))).toBe(true);
    expect(document.querySelector('[role="menuitemradio"][aria-checked="true"]')).toBeNull();
    await act(async () => options[1].click());
    expect(picker.textContent).toBe("Model B");
    expect(picker.querySelector('img')?.getAttribute("src")).toBe("/openai-logo.png");
    expect(container.querySelector('[aria-labelledby="new-chat-title"] [aria-live="polite"]')).toBeNull();
    await openModelPicker();
    expect(document.querySelector('[role="menuitemradio"][aria-checked="true"]')?.textContent).toBe("Model B");
  });

  it("sends the Helix suggestion as the message in one click", async () => {
    session.landing.mockResolvedValue(signedIn);
    await open("/chats");
    expect(container.textContent).toContain("Ask about your projects, deadlines, or team updates.");
    expect(container.querySelector("textarea")?.placeholder).toBe("Ask anything about your Helix workspace...");
    expect(container.querySelector('form [aria-label="Workspace context"]')).toBeNull();
    expect(container.querySelectorAll('[aria-label="Helix suggestions"] button svg[aria-hidden="true"]')).toHaveLength(5);
    const prompt = "Draft a Helix sponsor update";
    const suggestion = [...container.querySelectorAll<HTMLButtonElement>('button')].find(item => item.textContent === "Draft a sponsor update");
    expect(suggestion).toBeDefined();
    await act(async () => suggestion?.click());
    const reply = container.querySelector('[aria-live="polite"]');
    expect(reply?.firstElementChild?.textContent).toBe(prompt);
    expect(reply?.textContent).toContain("Thanks for supporting Helix NMBU");
    expect(reply?.textContent).not.toContain("Helix assistant");
    expect(reply?.querySelector("img")).toBeNull();
    expect(container.textContent).not.toContain("Replies use");
    expect(container.querySelector('[aria-current="page"][data-sidebar="menu-button"] svg')).not.toBeNull();
    expect(container.querySelector("textarea")?.placeholder).toBe("Reply…");
    expect(container.querySelector('form [aria-label="Workspace context"]')).toBeNull();
    expect(container.querySelector('form [aria-label="App connections"]')).toBeNull();
    expect(container.querySelector('form [data-slot="input-group"] button[aria-label^="Select model"]')).not.toBeNull();
    expect(container.querySelector<HTMLTextAreaElement>('[aria-label="Ask Helix"]')?.value).toBe("");
  });

  it("keeps the thread clear and lets the reader return to the latest reply", async () => {
    session.landing.mockResolvedValue(signedIn);
    await open("/chats");
    const suggestion = [...container.querySelectorAll("button")].find(item => item.textContent === "Team updates")!;
    await act(async () => suggestion.click());
    expect(container.querySelector('[aria-label="Follow-up suggestions"]')).toBeNull();
    expect(container.querySelector('[aria-label="Breadcrumb"]')).toBeNull();
    const viewport = container.querySelector('[role="log"]')!.parentElement!;
    Object.defineProperties(viewport, { scrollHeight: { value: 900 }, clientHeight: { value: 300 } });
    const jump = () => container.querySelector<HTMLButtonElement>('[aria-label="Jump to latest message"]');
    expect(jump()).toBeNull();
    await act(async () => { viewport.scrollTop = 120; viewport.dispatchEvent(new Event("scroll")); });
    await act(async () => jump()!.click());
    expect(viewport.scrollTop).toBeGreaterThanOrEqual(600);
    expect(jump()).toBeNull();
  });

  it("continues a chat, starts a separate chat and restores both turns from the sidebar", async () => {
    session.landing.mockResolvedValue(signedIn);
    await open("/chats");
    expect(container.querySelector(".member-workspace-content > header")).toBeNull();
    const button = (label: string) => [...container.querySelectorAll("button")].find(el => el.textContent === label)!;
    const log = () => container.querySelector('[role="log"]')!;
    await act(async () => button("Team updates").click());
    const path = router.state.location.pathname;
    expect(path).toMatch(/^\/chats\//);
    expect(container.querySelector(".member-workspace-content > header h1")?.textContent).toBe("Summarize Helix team updates");
    expect(memberLoginDestination({ from: path })).toBe(path);
    expect(memberLoginDestination({ from: "/chats/invalid" })).toBe("/");
    expect(container.querySelector('[aria-current="page"][data-sidebar="menu-button"]')?.textContent).toBe("Summarize Helix team updates");
    const input = container.querySelector("textarea")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(input, "What needs approval?");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Send message"]')!.click());
    expect(router.state.location.pathname).toBe(path);
    expect(log().textContent).toContain("What needs approval?");
    const newChat = container.querySelector<HTMLButtonElement>('[data-sidebar="header"] button[aria-label="New chat"]')!;
    await act(async () => newChat.click());
    expect(router.state.location.pathname).toBe("/chats");
    expect(newChat.getAttribute("aria-current")).toBe("page");
    expect(container.querySelector('[role="log"]')).toBeNull();
    await act(async () => button("Plan a campaign").click());
    expect(router.state.location.pathname).not.toBe(path);
    expect(log().textContent).not.toContain("What needs approval?");
    await act(async () => button("Summarize Helix team updates").click());
    expect(router.state.location.pathname).toBe(path);
    expect(log().textContent).toContain("Summarize Helix team updates");
    expect(log().textContent).toContain("What needs approval?");
    expect(log().querySelectorAll('[aria-label="Copy message"]')).toHaveLength(2);
  });

  it("keeps temporary conversations out of persistent storage", async () => {
    session.landing.mockResolvedValue(signedIn);
    await open("/chats");
    const suggestion = [...container.querySelectorAll("button")].find(item => item.textContent === "Team updates")!;
    await act(async () => suggestion.click());
    expect(container.querySelector('[role="log"]')).not.toBeNull();
    await act(async () => root.unmount());
    root = createRoot(container);
    await open("/chats");
    expect(container.querySelector('[data-sidebar="content"]')?.textContent).not.toContain("Summarize Helix team updates");
    expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).includes("__module=chats"))).toBe(false);
  });

  it("preserves the one-time verifier when redirecting old profile links", async () => {
    session.landing.mockResolvedValue(signedIn);
    await open("/member/profile?neon_auth_session_verifier=test#contact");
    expect(router.state.location.pathname).toBe("/profile");
    expect(router.state.location.search).toBe("?neon_auth_session_verifier=test");
    expect(router.state.location.hash).toBe("#contact");
    expect(container.textContent).toContain("Private CV editor");
  });

  it.each(["unavailable", "rejected"])("shows a retry and keeps private content hidden when verification is %s", async (failure) => {
    if (failure === "rejected") session.landing.mockRejectedValue(new Error("network failure"));
    else session.landing.mockResolvedValue({ ...signedOut, phase: "unavailable", status: 503 });
    await open("/");
    expect(router.state.location.pathname).toBe("/");
    expect(container.textContent).toContain("Try again");
    expect(container.querySelector("#home-attention")).toBeNull();
    expect(reportMemberRender.mock.calls).toEqual([["/", "failed"]]);
    session.landing.mockResolvedValue(signedIn);
    await act(async () => container.querySelector("button")?.click());
    expect(container.querySelector("#home-attention")).not.toBeNull();
  });

  it("changes only the internal host and rejects unsafe internal return URLs", () => {
    const origin = "https://internal.helixnmbu.no";
    expect(isMemberPlatform(origin)).toBe(true);
    expect(isMemberPlatform("https://helix-webpage-git-internal-member-platform-mvp-helix-nmbu.vercel.app")).toBe(true);
    expect(isMemberPlatform("https://helixnmbu.no")).toBe(false);
    expect(isMemberPlatform("https://www.helixnmbu.no")).toBe(false);
    expect(isMemberPlatform("https://internal.helixnmbu.no.evil.invalid")).toBe(false);
    expect(memberPaths(origin)).toEqual({ home: "/", login: "/login", profile: "/profile" });
    expect(googleSignInRequest(undefined, origin)).toEqual({ provider: "google", callbackURL: `${origin}/`, errorCallbackURL: `${origin}/login`, additionalParams: { prompt: "select_account" } });
    expect(googleSignInRequest("/member/profile?tab=cv", origin).callbackURL).toBe(`${origin}/profile?tab=cv`);
    for (const value of ["//evil.invalid", "https://evil.invalid", "/login", "/garage", "/\\evil.invalid"]) {
      expect(googleSignInRequest(value, origin).callbackURL).toBe(`${origin}/`);
      expect(memberLoginDestination({ from: value })).toBe("/");
    }
    expect(memberLoginDestination({ from: "/profile" })).toBe("/profile");
  });
  it("shows a temporary error when a connection is unavailable", async () => {
    session.landing.mockResolvedValue(signedIn);
    await open("/settings");
    expect(container.querySelector('[data-sonner-toaster]')!.closest(".member-platform")).not.toBeNull();
    const connect = [...container.querySelectorAll<HTMLButtonElement>("button")].find((item) => item.textContent === "Connect ChatGPT")!;
    await act(async () => {
      connect.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(container.querySelector('[data-sonner-toast][data-type="error"]')?.textContent).toContain("Connection unavailable");
    expect(container.querySelector("article")).toBeNull();
  });
});
