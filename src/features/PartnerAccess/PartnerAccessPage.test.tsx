// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { toast } from "sonner";
import { TooltipProvider } from "@libs/components/ui/tooltip";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MemberErrors } from "../MemberPlatform/MemberNotifications";
import PartnerAccessPage from "./PartnerAccessPage";
import type { PartnerAccount } from "./types";

const access = vi.hoisted(() => ({ value: {} as Record<string, unknown>, changed: () => {} }));
vi.mock("../MemberCV/session", () => ({ memberSessionToken: async () => "member-token" }));
vi.mock("../MemberPlatform/MemberFeatureAccess", async () => {
  const { useSyncExternalStore } = await import("react");
  const subscribe = (notify: () => void) => { access.changed = notify; return () => { access.changed = () => {}; }; };
  return { useMemberFeatureAccess: () => useSyncExternalStore(subscribe, () => access.value) };
});

const reload = vi.fn();
const grant = (requests: boolean) => ({ authUserId: "user", status: "ready", reload, member: { sponsorPages: { requests } } });
const partner: PartnerAccount = {
  id: "one", name: "Example Racing", active: true, tier: "silver", startsOn: "2026-08-01", endsOn: "2027-07-31", state: "active", revision: 4,
  contacts: [{ id: "contact", name: "Kim", email: "kim@example.test", active: true, expiresAt: null }],
};
let root: Root;
let container: HTMLDivElement;
let router: ReturnType<typeof createMemoryRouter>;
let respond: (init?: RequestInit) => Response;

const render = () => act(async () => root.render(<MemberErrors><TooltipProvider><RouterProvider router={router} /></TooltipProvider></MemberErrors>));
const button = (name: string) => [...document.querySelectorAll("button")].find(item => (item.getAttribute("aria-label") ?? item.textContent)?.includes(name))!;
const click = (name: string) => act(async () => button(name).click());
const field = (id: string) => document.querySelector<HTMLInputElement>(`#${id}`)!;
const type = (id: string, value: string) => act(async () => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field(id), value);
  field(id).dispatchEvent(new Event("input", { bubbles: true }));
});
const submit = () => act(async () => { document.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
const posted = () => vi.mocked(fetch).mock.calls.filter(([, init]) => init?.method === "POST").map(([, init]) => JSON.parse(String(init!.body)));

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  reload.mockReset();
  access.value = grant(true);
  respond = init => Response.json({ partners: [partner], ...(init?.method === "POST" ? { savedId: "one" } : {}) });
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => respond(init)));
  vi.spyOn(toast, "error");
  vi.spyOn(toast, "success");
  router = createMemoryRouter([{ path: "/", element: <p>Home</p> }, { path: "/partner-access", element: <PartnerAccessPage /> }], { initialEntries: ["/partner-access"] });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it("never requests partner records for a member without the grant", async () => {
  access.value = grant(false);
  await render();
  expect(router.state.location.pathname).toBe("/");
  expect(fetch).not.toHaveBeenCalled();
});

it("saves the agreement and contacts against the revision that was opened", async () => {
  await render();
  expect(vi.mocked(fetch).mock.calls[0][0]).toBe("/api/sponsor?action=partner-access");
  await click("Example Racing");
  await click("Edit access for Example Racing");
  await type("partner-ends", "2028-07-31");
  await submit();
  await click("Add contact");
  await type("contact-email", "sam@example.test");
  await submit();
  await click("Edit access for Kim");
  await act(async () => field("contact-active").click());
  await submit();
  expect(posted()).toEqual([
    { operation: "partner", id: "one", expectedRevision: 4, active: true, tier: "silver", startsOn: "2026-08-01", endsOn: "2028-07-31" },
    { operation: "contact", partnerId: "one", expectedRevision: 4, name: "", email: "sam@example.test", active: true },
    { operation: "contact", id: "contact", partnerId: "one", expectedRevision: 4, name: "Kim", email: "kim@example.test", active: false },
  ]);
  expect(document.querySelector("form")).toBeNull();
  expect(toast.success).not.toHaveBeenCalled();
});

it("keeps the form after a failed save and offers a reload", async () => {
  await render();
  await click("Example Racing");
  await click("Add contact");
  await type("contact-email", "sam@example.test");
  respond = () => Response.json({ error: "This partner changed since you opened it. Reload it before saving again." }, { status: 409 });
  await submit();
  expect(field("contact-email").value).toBe("sam@example.test");
  expect(toast.error).toHaveBeenCalledWith("Could not save partner access", expect.objectContaining({
    description: "This partner changed since you opened it. Reload it before saving again.", action: expect.objectContaining({ label: "Reload list" }),
  }));
});

it("offers recovery instead of an empty list, and rechecks a refused grant", async () => {
  respond = () => Response.json({ error: "Administrator access is required." }, { status: 403 });
  await render();
  expect(reload).toHaveBeenCalled();
  expect(container.textContent).not.toContain("No partners have portal access yet.");
  respond = () => Response.json({ partners: [partner] });
  await click("Try again");
  expect(button("Example Racing")).toBeDefined();
});

it("removes partner records when the grant is revoked", async () => {
  await render();
  await click("Example Racing");
  await act(async () => { access.value = grant(false); access.changed(); });
  expect(container.textContent).not.toContain("kim@example.test");
  expect(router.state.location.pathname).toBe("/");
});
