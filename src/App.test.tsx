// @vitest-environment happy-dom
import { act, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import App from "./App";
import { clearMemberLanding, ensureMemberLanding } from "./features/MemberCV/session";

const startup = vi.hoisted(() => {
  vi.stubEnv("VITE_NEON_AUTH_URL", "/api/auth");
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  return { pending, release, requested: vi.fn(), getSession: vi.fn(), token: vi.fn() };
});

vi.mock("@neondatabase/neon-js/auth", () => ({ createAuthClient: () => startup }));
vi.mock("./features/MemberPlatform/MemberPlatform", async () => {
  startup.requested();
  await startup.pending;
  return { default: () => null };
});
vi.mock("./features/PartnerPortal/PartnerPortal", () => ({ default: () => null }));
vi.mock("./features/PublicApp/PublicApp", () => ({ default: () => null }));

let root: Root;
beforeEach(() => {
  vi.stubEnv("VITE_MEMBER_PLATFORM", "true");
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ ok: true })));
  startup.getSession.mockResolvedValue({ data: { user: { id: "member" } } });
  startup.token.mockResolvedValue({ data: { token: "test-token" } });
  root = createRoot(document.createElement("div"));
});
afterEach(async () => {
  await act(async () => root.unmount());
  clearMemberLanding();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

async function open(path: string) {
  window.history.replaceState(null, "", path);
  await act(async () => root.render(<StrictMode><App /></StrictMode>));
}

it("starts the session while member code is pending and shares it with the route", async () => {
  await act(async () => root.render(<App />));
  await vi.waitFor(() => expect(startup.requested).toHaveBeenCalled());
  const beforeModule = startup.getSession.mock.calls.length;
  await act(async () => { startup.release(); await vi.dynamicImportSettled(); });
  const landing = await ensureMemberLanding();
  expect(landing.phase).toBe("signed-in");
  expect({ beforeModule, afterModule: startup.getSession.mock.calls.length }).toEqual({ beforeModule: 1, afterModule: 1 });
  expect(startup.token).toHaveBeenCalledOnce();
  expect(fetch).toHaveBeenCalledOnce();
  expect(fetch).toHaveBeenCalledWith("/api/member-login", expect.anything());
});

it("lets the route handle an early outage without an automatic retry", async () => {
  startup.getSession.mockResolvedValueOnce({ error: { status: 503 } });
  vi.spyOn(console, "error").mockImplementation(() => {});
  await open("/projects");
  expect((await ensureMemberLanding()).phase).toBe("unavailable");
  expect(startup.getSession).toHaveBeenCalledOnce();
  expect((await ensureMemberLanding()).phase).toBe("signed-in");
});

it("exchanges a callback verifier once and removes it from the URL", async () => {
  await open("/profile?neon_auth_session_verifier=one-time&tab=work");
  expect(window.location.search).toBe("?tab=work");
  expect((await ensureMemberLanding()).phase).toBe("signed-in");
  expect(startup.getSession).toHaveBeenCalledOnce();
  expect(fetch).toHaveBeenCalledOnce();
});

it.each(["/", "/tasks/00000000-0000-4000-8000-000000000001"])("starts session work on a phone for %s", async path => {
  vi.stubGlobal("innerWidth", 390);
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue("iPhone");
  await open(path);
  expect((await ensureMemberLanding()).phase).toBe("signed-in");
  expect(startup.getSession).toHaveBeenCalledOnce();
});

it.each(["narrow", "phone", "hidden", "public", "/sponsor", "/login", "/login?error=denied"])(
  "skips speculative session work for %s",
  async scenario => {
    if (scenario === "narrow") vi.stubGlobal("innerWidth", 640);
    if (scenario === "phone") vi.spyOn(navigator, "userAgent", "get").mockReturnValue("iPhone");
    if (scenario === "hidden") vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    if (scenario === "public") vi.stubEnv("VITE_MEMBER_PLATFORM", "false");
    await open(scenario.startsWith("/") ? scenario : ["narrow", "phone"].includes(scenario) ? "/projects" : "/");
    expect(startup.getSession).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  },
);
