// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider, Outlet } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { currentSeason } from "@libs/lib/season";
import { RecruitmentAccessProvider, RecruitmentAccess } from "../MemberPlatform/RecruitmentAccess";
import { TooltipProvider } from "@libs/components/ui/tooltip";
import RecruitmentPortal from "./RecruitmentPortal";

const mocks = vi.hoisted(() => ({ token: vi.fn(), landing: vi.fn(), social: vi.fn(), signOut: vi.fn(), watch: vi.fn(), error: vi.fn(), success: vi.fn(), warning: vi.fn() }));
vi.mock("../MemberPlatform/MemberNotifications", () => ({ useNotify: () => mocks.error }));
vi.mock("../MemberCV/session", () => ({
  memberSessionToken: mocks.token, ensureMemberLanding: mocks.landing, authClient: { signIn: { social: mocks.social } },
  googleSignInRequest: () => ({ provider: "google", additionalParams: { prompt: "select_account" } }),
  signOutMember: mocks.signOut, watchMemberSession: mocks.watch,
}));

let root: Root; let container: HTMLDivElement; let router: ReturnType<typeof createMemoryRouter>;
const fetchMock = vi.fn();
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true); vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset(); mocks.token.mockResolvedValue("member-jwt"); mocks.landing.mockResolvedValue({ phase: "signed-out" });
  mocks.watch.mockReturnValue(() => undefined); mocks.social.mockResolvedValue({});
  container = document.createElement("div"); document.body.append(container); root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.unstubAllGlobals(); });
async function open(path: string) {
  router = createMemoryRouter([
    { path: "/login", element: <p>Member sign in</p> }, { element: <RecruitmentAccessProvider userId="member"><Outlet /></RecruitmentAccessProvider>, children: [{ path: "/recruiting", element: <RecruitmentAccess><RecruitmentPortal /></RecruitmentAccess> }, {path: "/elsewhere", element: <p>Another page</p>}] },
    { path: "/", element: <p>Home</p> },
  ], { initialEntries: [path] });
  await act(async () => root.render(<TooltipProvider><RouterProvider router={router} /></TooltipProvider>));
}
describe("recruitment Neon UI", () => {
  it("does not display private data when the server rejects an otherwise valid member JWT", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: "Your account does not have recruiter access." }), { status: 403 }));
    await open("/recruiting");
    expect(router.state.location.pathname).toBe("/");
    expect(container.textContent).not.toContain("Motivation");
    expect(mocks.error).toHaveBeenCalled();
  });
  it("fetches applications using a member bearer token and removes data when leaving the session", async () => {
    fetchMock.mockImplementation(async (url: string) => url.includes("action=session") ? Response.json({ email: "member@helixnmbu.no" }) : url.includes("manage-positions") ? Response.json({ positions: [] }) : new Response(JSON.stringify({ applications: [{ id: "test", created_at: "2026-10-26", season: currentSeason(), full_name: "Test Applicant", email: "test@example.test", position_title: "Software Engineer", study_program: "Robotics" }], nextOffset: null })));
    await open("/recruiting");
    expect(container.textContent).toContain("Test Applicant");
    expect(fetchMock).toHaveBeenCalledWith("/api/website?action=applications&offset=0", expect.objectContaining({ headers: { Authorization: "Bearer member-jwt" } }));
    await act(async () => router.navigate("/login"));
    expect(container.textContent).not.toContain("Test Applicant");
    expect(router.state.location.pathname).toBe("/login");
  });
  it("requests every application page and the positions once per recruiting visit", async () => {
    let name = "First Applicant";
    fetchMock.mockImplementation(async (url: string) => {
      const params = new URL(url, "https://member.example").searchParams;
      if (params.get("action") === "session") return Response.json({ email: "member@example.test" });
      if (params.get("action") === "manage-positions") return Response.json({ positions: [] });
      const offset = Number(params.get("offset"));
      const applicant = { id: String(offset), created_at: "2026-10-26", season: currentSeason(),
        full_name: offset ? name : "Another Applicant", email: "test@example.test", position_title: "Engineer", study_program: "Robotics" };
      return Response.json({ applications: [applicant], nextOffset: offset === 0 ? 1 : null });
    });
    const requests = () => fetchMock.mock.calls.map(([url]) => url).sort();
    const access = "/api/website?action=session";
    const visit = ["/api/website?action=applications&offset=0", "/api/website?action=applications&offset=1", "/api/website?action=manage-positions"];
    await open("/elsewhere");
    expect(requests()).toEqual([access]);
    await act(async () => router.navigate("/recruiting"));
    expect(requests()).toEqual([access, ...visit].sort());
    expect(container.textContent).toContain("First Applicant");
    expect(container.querySelector('[aria-label="Refresh applications"]')).toBeNull();
    await act(async()=>router.navigate("/elsewhere"));
    name = "New Applicant";
    await act(async()=>router.navigate("/recruiting"));
    expect(container.textContent).toContain("New Applicant");
    expect(container.textContent).not.toContain("First Applicant");
    expect(requests()).toEqual([access, ...visit, ...visit].sort());
  });
  it("reports transient errors through notifications and keeps a retry control", async () => {
    fetchMock.mockImplementation(async (url: string) => url.includes("action=session") ? Response.json({ email: "member@helixnmbu.no" }) : Response.json({ error: "Temporarily unavailable" }, { status: 503 }));
    await open("/recruiting");
    expect(router.state.location.pathname).toBe("/recruiting");
    expect(mocks.error).toHaveBeenCalled();
    expect(container.textContent).not.toContain("Temporarily unavailable");
    expect(container.querySelector('[aria-label="Refresh applications"]')).toBeNull();
    const recovery = mocks.error.mock.calls.find(call => call[2]?.action)?.[2].action;
    expect(recovery?.label).toBe("Try again");
    fetchMock.mockImplementation(async (url: string) => url.includes("manage-positions") ? Response.json({positions: []}) : Response.json({applications: [], nextOffset: null}));
    await act(async()=>recovery.onClick());
    expect(container.textContent).toContain("No applications found.");
  });
});
