// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { toast } from "sonner";
import { TooltipProvider } from "@libs/components/ui/tooltip";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MemberErrors } from "../MemberPlatform/MemberNotifications";
import type { RequestDetail } from "../SponsorWorkspace/request-types";
import PartnerRequestsPage from "./PartnerRequestsPage";

const token = vi.hoisted(() => vi.fn());
const access = vi.hoisted(() => ({ value: {} as Record<string, unknown>, changed: () => {} }));
vi.mock("../MemberCV/session", () => ({ memberSessionToken: token }));
vi.mock("../MemberPlatform/MemberFeatureAccess", async () => {
  const { useSyncExternalStore } = await import("react");
  const subscribe = (notify: () => void) => { access.changed = notify; return () => { access.changed = () => {}; }; };
  return { useMemberFeatureAccess: () => useSyncExternalStore(subscribe, () => access.value) };
});
vi.mock("../MemberPlatform/MemberAccountContext", () => ({ useMemberAccount: () => ({ email: "Admin@helixnmbu.no" }) }));

const reload = vi.fn();
const grant = (requests: boolean) => ({ authUserId: "user", status: "ready", reload, member: { email: "admin@helixnmbu.no", sponsorPages: { requests } } });
const saved: RequestDetail = {
  id: "one", organizationId: "org", organizationName: "Example Racing", type: "recruitment", title: "Recruitment discussion", body: "Can we talk?",
  authorEmail: "contact@example.com", status: "under_review", revision: 3, assignedAdminId: "admin", assignedAdminName: "admin@helixnmbu.no",
  createdAt: "2026-10-25T12:00:00Z", updatedAt: "2026-10-25T12:00:00Z", replies: [], history: [],
};
let root: Root;
let container: HTMLDivElement;
let router: ReturnType<typeof createMemoryRouter>;
let respond: (url: string, init?: RequestInit) => Response;

const page = () => <MemberErrors><TooltipProvider><RouterProvider router={router} /></TooltipProvider></MemberErrors>;
const render = () => act(async () => root.render(page()));
const changeAccess = (value: Record<string, unknown>) => act(async () => { access.value = value; access.changed(); });
const button = (name: string) => [...container.querySelectorAll("button")].find(item => (item.getAttribute("aria-label") ?? item.textContent)?.includes(name));
async function typeReply(value: string) {
  const field = container.querySelector<HTMLTextAreaElement>("#request-reply")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  token.mockReset().mockResolvedValue("member-token");
  reload.mockReset();
  access.value = grant(true);
  respond = url => Response.json(url.includes("action=requests") ? { requests: [saved], administrators: [{ id: "admin", email: "admin@helixnmbu.no" }] } : { request: saved });
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => respond(url, init)));
  vi.spyOn(toast, "error");
  vi.spyOn(toast, "success");
  router = createMemoryRouter([{ path: "/", element: <p>Home</p> }, { path: "/partner-requests", element: <PartnerRequestsPage /> }], { initialEntries: ["/partner-requests"] });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it("never requests partner data for a member without the grant", async () => {
  access.value = grant(false);
  await render();
  expect(router.state.location.pathname).toBe("/");
  expect(fetch).not.toHaveBeenCalled();
});

it("lets an assigned administrator reply with the current member session and saved revision", async () => {
  await render();
  expect(token).toHaveBeenCalledWith({ current: "user" });
  await act(async () => button("Recruitment discussion")!.click());
  await typeReply("Yes, next week.");
  await act(async () => container.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
  const post = vi.mocked(fetch).mock.calls.find(([, init]) => init?.method === "POST")!;
  expect(post[0]).toBe("/api/sponsor?action=request");
  expect(post[1]?.headers).toMatchObject({ Authorization: "Bearer member-token" });
  expect(JSON.parse(String(post[1]?.body))).toEqual({ id: "one", expectedRevision: 3, operation: "reply", body: "Yes, next week." });
  expect(toast.success).not.toHaveBeenCalled();
});

it("rechecks access when the server refuses a revoked administrator", async () => {
  respond = () => Response.json({ error: "Administrator access is required." }, { status: 403 });
  await render();
  expect(reload).toHaveBeenCalled();
  expect(toast.error).toHaveBeenCalledWith("Could not load requests", expect.objectContaining({ description: "Administrator access is required." }));
  expect(container.textContent).not.toContain("No partner requests yet.");
});

it("offers recovery instead of an empty list when requests cannot load", async () => {
  const working = respond;
  respond = () => Response.json({ error: "Could not load requests. Try again." }, { status: 503 });
  await render();
  expect(container.textContent).not.toContain("No partner requests yet.");
  respond = working;
  await act(async () => button("Try again")!.click());
  expect(button("Recruitment discussion")).toBeDefined();
});

it("keeps an unsent reply through a list refresh and a failed access check, then removes it on revocation", async () => {
  await render();
  await act(async () => button("Recruitment discussion")!.click());
  await typeReply("Draft reply");
  await act(async () => button("Refresh requests")!.click());
  expect(container.querySelector<HTMLTextAreaElement>("#request-reply")!.value).toBe("Draft reply");
  expect(button("Recruitment discussion")!.disabled).toBe(false);

  await changeAccess({ authUserId: "user", status: "unavailable", reload, member: null });
  expect(container.querySelector("#request-reply")!.closest("[hidden]")).not.toBeNull();
  await changeAccess(grant(true));
  expect(container.querySelector("#request-reply")!.closest("[hidden]")).toBeNull();
  expect(container.querySelector<HTMLTextAreaElement>("#request-reply")!.value).toBe("Draft reply");

  await changeAccess(grant(false));
  expect(container.querySelector("#request-reply")).toBeNull();
  expect(router.state.location.pathname).toBe("/");
});
