// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { toast } from "sonner";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emptyCv } from "../MemberCV/model";
import { reconcileDirectoryFilters } from "./PartnerDirectoryView";
import PartnerPortal from "./PartnerPortal";
import { partnerRepository } from "./repository";
import { hasPartnerAuthSession, PartnerRequestError, sendPartnerOtp, signOutPartner, verifyPartnerOtp, watchPartnerAuthSession } from "./session";
import type { PartnerCv, PartnerDirectory, PartnerSession } from "./types";

vi.mock("./session", async (original) => ({ ...await original<typeof import("./session")>(),
  hasPartnerAuthSession: vi.fn(), sendPartnerOtp: vi.fn(), signOutPartner: vi.fn(), verifyPartnerOtp: vi.fn(), watchPartnerAuthSession: vi.fn(),
}));
vi.mock("./repository", () => ({ partnerRepository: { session: vi.fn(), directory: vi.fn(), profile: vi.fn(), view: vi.fn(), download: vi.fn(), requests: vi.fn(), request: vi.fn(), createRequest: vi.fn(), mutateRequest: vi.fn() } }));
const session: PartnerSession = { user: { email: "first@example.test", name: "First partner" }, organizations: [{ id: "organization", name: "Partner company", entitlements: { directory: true, requests: true } }] };
const member: PartnerCv = { memberId: "member", fullName: "Published member", fieldOfStudy: "Robotics", graduationYear: 2027, contactEmail: null, phone: null, departments: ["Powertrain"], skills: ["CAD"], hasPdf: true };
const details = {
  member: { id: member.memberId, fullName: member.fullName, programme: "Robotics", graduationYear: "2027",
    headline: "", departments: member.departments, skills: member.skills, canViewCv: true },
  profile: { ...emptyCv(member.fullName), summary: "Published profile" },
};
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

describe("partner portal recovery and identity isolation", () => {
  let root: Root;
  let container: HTMLDivElement;
  let invalidate: () => void;
  let reload: () => void;
  let revalidate: () => void;
  const stop = vi.fn();
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.mocked(watchPartnerAuthSession).mockImplementation((clear, load, check) => { invalidate = clear; reload = load; revalidate = check; clear(); load(); return stop; });
    vi.mocked(hasPartnerAuthSession).mockResolvedValue(true);
    vi.mocked(partnerRepository.session).mockResolvedValue(session);
    vi.mocked(partnerRepository.directory).mockResolvedValue({ members: [member] });
    vi.mocked(partnerRepository.profile).mockResolvedValue(details);
    vi.mocked(partnerRepository.requests).mockResolvedValue({ requests: [], administrators: [] });
    vi.spyOn(toast, "warning");
    vi.spyOn(toast, "error");
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });
  afterEach(async () => {
    await act(async () => { root.unmount(); toast.dismiss(); });
    container.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });
  async function open() { await act(async () => root.render(<MemoryRouter initialEntries={["/"]}><PartnerPortal /></MemoryRouter>)); }
  function button(text: string) { return [...document.body.querySelectorAll<HTMLButtonElement>("button")].find((item) => item.textContent === text)!; }
  async function click(text: string) { await act(async () => {
    if (text === "Sign out" && ![...document.body.querySelectorAll("button")].some((item) => item.textContent === text)) {
      container.querySelector<HTMLButtonElement>('button[aria-label="Sponsor account menu"]')?.click();
    }
    const target = button(text);
    expect(target).toBeDefined(); target.click();
  }); }
  async function fill(id: string, value: string) {
    await act(async () => {
      const input = container.querySelector<HTMLInputElement>(`#${id}`)!;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }
  async function submit() { await act(async () => container.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))); }
  function lastErrorOptions() {
    const calls = vi.mocked(toast.error).mock.calls;
    return calls[calls.length - 1][1]!;
  }

  it("drops withdrawn filter options and keeps the current spelling on refresh", () => {
    expect(reconcileDirectoryFilters({
      skill: "Welding", department: " powertrain ", field: "ROBOTICS", year: "2027",
    }, [member])).toEqual({
      skill: "", department: "Powertrain", field: "Robotics", year: "2027",
    });
  });

  it("uses the shared theme and directory UI without inline status banners", async () => {
    await open();
    expect(container.textContent).toContain("Published member");
    expect(container.textContent).toContain("Talent Directory");
    expect(container.textContent).toContain("Partner company");
    expect(container.querySelector(".member-platform")).not.toBeNull();
    expect(container.querySelector('[role="alert"], [role="dialog"]')).toBeNull();
    expect(container.textContent).not.toMatch(/demo|mockup|local preview/i);
  });

  it("shows published details and gets a new inline grant on each view", async () => {
    const url = "https://storage.example.test/current.pdf";
    vi.mocked(partnerRepository.view).mockResolvedValue({ url, expiresIn: 120 });
    await open();
    expect(container.textContent).toContain("Helix department");
    expect(container.textContent).toContain("CAD");
    await fill("partner-search", "no such name");
    expect(container.textContent).toContain("No matching members");
    await click("Clear filters");
    await click("View profile");
    expect(partnerRepository.profile).toHaveBeenCalledWith("organization", "member");
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain("Published profile");
    expect(partnerRepository.view).not.toHaveBeenCalled();
    await click("View CV");
    expect(document.querySelector("iframe")?.src).toBe(url);
    await click("Close CV");
    expect(document.querySelector("iframe")).toBeNull();
    await click("View CV");
    expect(partnerRepository.view).toHaveBeenCalledTimes(2);
    await act(async () => invalidate());
    expect(document.querySelector('[role="dialog"], iframe')).toBeNull();
  });

  it("only offers shared contact links and hides both CV actions for a profile without a PDF", async () => {
    vi.mocked(partnerRepository.directory).mockResolvedValue({ members: [{ ...member, hasPdf: false, contactEmail: "shared@example.test" }] });
    vi.mocked(partnerRepository.profile).mockResolvedValue({ member: { ...details.member, canViewCv: false },
      profile: { ...details.profile, contactEmail: "shared@example.test" } });
    await open();
    expect(container.querySelector('a[href="mailto:shared%40example.test"]')).not.toBeNull();
    await click("View profile");
    expect(document.querySelector('a[href^="tel:"]')).toBeNull();
    expect(document.body.textContent).not.toMatch(/View CV|Download CV/);
  });

  it("does not reopen a profile or expose a late grant after dismissal", async () => {
    const late = deferred<{ url: string; expiresIn: number }>();
    vi.mocked(partnerRepository.view).mockReturnValue(late.promise);
    await open();
    await click("View profile");
    await click("View CV");
    await click("Close");
    await act(async () => late.resolve({ url: "https://storage.example.test/late", expiresIn: 120 }));
    await click("View profile");
    expect(document.querySelector("iframe")).toBeNull();
    expect(button("View CV").disabled).toBe(false);
  });

  it("exposes the entitled Engagement Requests page in the partner workspace", async () => {
    await open();
    const requestsLink = container.querySelector<HTMLAnchorElement>('a[href="/requests"]');
    expect(requestsLink?.textContent).toContain("Engagement Requests");
    await act(async () => { requestsLink?.click(); });
    expect(container.textContent).toContain("Engagement Requests");
    expect(container.textContent).toContain("You have no requests yet.");
    expect(partnerRepository.requests).toHaveBeenCalledWith("organization");
  });

  it("shows an access recovery path when no active agreement includes a portal page", async () => {
    vi.mocked(partnerRepository.session).mockResolvedValue({ ...session, organizations: [{
      id: "organization", name: "Partner company", entitlements: { directory: false, requests: false },
    }] });
    await open();
    expect(container.textContent).toContain("Partner portal access unavailable");
    expect(container.querySelector('a[href="/requests"]')).toBeNull();
    expect(container.querySelector('a[href="/directory"]')).toBeNull();
    expect(toast.warning).toHaveBeenCalledWith("No current portal access", expect.any(Object));
  });

  it("does not offer organizations that have no portal entitlement", async () => {
    vi.mocked(partnerRepository.session).mockResolvedValue({ ...session, organizations: [
      session.organizations[0], { id: "no-access", name: "Other company", entitlements: { directory: false, requests: false } },
    ] });
    await open();
    expect(container.querySelector("#partner-organization")).toBeNull();
    expect(container.textContent).toContain("Talent Directory");
  });

  it("shows a return-to-webpage link on the invitation sign-in page", async () => {
    vi.mocked(hasPartnerAuthSession).mockResolvedValue(false);
    await open();
    const back = container.querySelector<HTMLAnchorElement>('a[href="https://www.helixnmbu.no"]');
    expect(back?.textContent).toBe("Go back to the webpage");
    expect(container.textContent).not.toContain("Sign out");
    expect(container.querySelector("nav")).toBeNull();
    expect(container.querySelector("footer")).toBeNull();
  });

  it("uses the settled SDK session without initiating a second session refresh", async () => {
    vi.mocked(watchPartnerAuthSession).mockImplementation((clear, load) => { clear(); load(true); return stop; });
    await open();
    expect(container.textContent).toContain("Published member");
    expect(hasPartnerAuthSession).not.toHaveBeenCalled();
    expect(partnerRepository.session).toHaveBeenCalledOnce();
  });

  it("hides the old directory immediately on account revalidation, then loads the new account in the same organization", async () => {
    await open();
    expect(container.textContent).toContain(member.fullName);
    await act(async () => invalidate());
    expect(container.textContent).not.toContain(member.fullName);
    vi.mocked(partnerRepository.session).mockResolvedValue({ ...session, user: { name: "Second partner", email: "second@example.test" } });
    vi.mocked(partnerRepository.directory).mockResolvedValue({ members: [{ ...member, fullName: "Second account result" }] });
    await act(async () => reload());
    expect(container.textContent).toContain("Second account result");
    expect(container.textContent).not.toContain(member.fullName);
  });

  async function focusWindow() { await act(async () => { window.dispatchEvent(new Event("focus")); }); }

  it("keeps an unsent request while the same partner's access is checked again", async () => {
    await act(async () => root.render(<MemoryRouter initialEntries={["/requests"]}><PartnerPortal /></MemoryRouter>));
    await click("New request");
    const title = document.body.querySelector<HTMLInputElement>('[role="dialog"] input')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(title, "Summer internship");
      title.dispatchEvent(new Event("input", { bubbles: true }));
    });
    vi.mocked(partnerRepository.session).mockResolvedValue(structuredClone(session));
    await focusWindow();
    await act(async () => revalidate());
    expect(partnerRepository.session).toHaveBeenCalledTimes(3);
    expect(document.body.querySelector('[role="dialog"] input')).toBe(title);
    expect(title.value).toBe("Summer internship");
    expect(partnerRepository.requests).toHaveBeenCalledOnce();
  });

  it("keeps an open CV while the same partner's access is checked again", async () => {
    vi.mocked(partnerRepository.view).mockResolvedValue({ url: "https://storage.example.test/inline", expiresIn: 120 });
    await open();
    await click("View profile");
    await click("View CV");
    const frame = document.body.querySelector("iframe");
    expect(frame).not.toBeNull();
    // Hold the check open so an unmounted page cannot be hidden by batching.
    const check = deferred<PartnerSession>();
    vi.mocked(partnerRepository.session).mockReturnValue(check.promise);
    await focusWindow();
    expect(document.body.querySelector("iframe")).toBe(frame);
    await act(async () => check.resolve(structuredClone(session)));
    expect(document.body.querySelector("iframe")).toBe(frame);
    expect(partnerRepository.directory).toHaveBeenCalledOnce();
  });

  it.each([401, 403])("removes private data when a focus check returns %s", async (status) => {
    await open();
    vi.mocked(partnerRepository.session).mockRejectedValueOnce(new PartnerRequestError("Access ended.", status));
    await focusWindow();
    expect(container.textContent).not.toContain(member.fullName);
    expect(toast.error).toHaveBeenCalledWith("Partner access unavailable", expect.objectContaining({ description: "Access ended." }));
  });

  it("replaces the directory when a focus check finds another account", async () => {
    await open();
    vi.mocked(partnerRepository.session).mockResolvedValue({ ...session, user: { name: "Second partner", email: "second@example.test" } });
    vi.mocked(partnerRepository.directory).mockResolvedValue({ members: [{ ...member, fullName: "Second account result" }] });
    await focusWindow();
    expect(container.textContent).toContain("Second account result");
    expect(container.textContent).not.toContain(member.fullName);
  });

  it("keeps the page and offers recovery when a focus check is unavailable", async () => {
    await open();
    vi.mocked(partnerRepository.session).mockRejectedValueOnce(new PartnerRequestError("Temporarily unavailable.", 503));
    await focusWindow();
    expect(container.textContent).toContain(member.fullName);
    const calls = vi.mocked(partnerRepository.session).mock.calls.length;
    await act(async () => { (lastErrorOptions().action as unknown as { onClick: () => void }).onClick(); });
    expect(partnerRepository.session).toHaveBeenCalledTimes(calls + 1);
    expect(partnerRepository.directory).toHaveBeenCalledOnce();
  });

  it("ignores a late focus check after sign-out", async () => {
    await open();
    const late = deferred<PartnerSession>();
    vi.mocked(partnerRepository.session).mockReturnValue(late.promise);
    await focusWindow();
    await click("Sign out");
    await act(async () => late.resolve(session));
    expect(container.textContent).toContain("Sign in with email");
    expect(container.textContent).not.toContain(member.fullName);
  });

  it("discards a late directory response after sign-out", async () => {
    const late = deferred<PartnerDirectory>();
    vi.mocked(partnerRepository.directory).mockReturnValue(late.promise);
    await open();
    await click("Sign out");
    await act(async () => late.resolve({ members: [member] }));
    expect(container.textContent).not.toContain(member.fullName);
    expect(container.textContent).toContain("Sign in with email");
  });

  it("discards a late download after identity invalidation", async () => {
    const late = deferred<{ url: string; expiresIn: number }>();
    const download = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    vi.mocked(partnerRepository.download).mockReturnValue(late.promise);
    await open();
    await click("Download CV");
    await act(async () => invalidate());
    await act(async () => late.resolve({ url: "https://storage.example.test/signed", expiresIn: 120 }));
    expect(download).not.toHaveBeenCalled();
    expect(container.textContent).not.toContain(member.fullName);
  });

  it("removes the directory and recovers through the shared notification after an expired token", async () => {
    await open();
    vi.mocked(partnerRepository.directory).mockRejectedValueOnce(new PartnerRequestError("Sign in again.", 401));
    await click("Refresh members");
    expect(container.textContent).not.toContain(member.fullName);
    expect(container.textContent).toContain("Sign in with email");
    expect(toast.error).toHaveBeenCalledWith("Partner access unavailable", expect.objectContaining({
      description: "Sign in again.", action: expect.objectContaining({ label: "Try again" }),
    }));
    const options = lastErrorOptions();
    await act(async () => { (options.action as unknown as { onClick: () => void }).onClick(); });
    expect(container.textContent).toContain(member.fullName);
  });

  it("recovers from a transient directory error through its notification action", async () => {
    vi.mocked(partnerRepository.directory).mockRejectedValueOnce(new Error("Try again."));
    await open();
    expect(container.textContent).not.toContain("No published profiles yet");
    expect(toast.error).toHaveBeenCalledWith("Could not load members", expect.anything());
    const options = lastErrorOptions();
    await act(async () => { (options.action as unknown as { onClick: () => void }).onClick(); });
    expect(container.textContent).toContain(member.fullName);
  });

  it("keeps a valid OTP separate from partner authorization and allows a denied account to sign out", async () => {
    vi.mocked(hasPartnerAuthSession).mockResolvedValue(false);
    await open();
    await fill("partner-email", "uninvited@example.test");
    await submit();
    expect(sendPartnerOtp).toHaveBeenCalledWith("uninvited@example.test");
    expect(partnerRepository.session).not.toHaveBeenCalled();
    await fill("partner-code", "123456");
    vi.mocked(hasPartnerAuthSession).mockResolvedValue(true);
    vi.mocked(partnerRepository.session).mockRejectedValueOnce(new PartnerRequestError("Contact Helix for partner access.", 403));
    await submit();
    expect(verifyPartnerOtp).toHaveBeenCalledWith("uninvited@example.test", "123456");
    expect(partnerRepository.directory).not.toHaveBeenCalled();
    expect(container.textContent).not.toContain(member.fullName);
    expect(container.querySelector("#partner-code")).toBeNull();
    await click("Sign out");
    expect(signOutPartner).toHaveBeenCalled();
    expect(button("Sign out")).toBeUndefined();
  });

  it("lets a user recover from an invalid code without leaving the code form", async () => {
    vi.mocked(hasPartnerAuthSession).mockResolvedValue(false);
    await open();
    await fill("partner-email", "partner@example.test");
    await submit();
    await fill("partner-code", "000000");
    vi.mocked(verifyPartnerOtp).mockRejectedValueOnce(new PartnerRequestError("Request a new code.", 400));
    await submit();
    expect(container.querySelector<HTMLInputElement>("#partner-code")?.value).toBe("");
    expect(container.textContent).toContain("Enter your sign-in code");
    expect(toast.error).toHaveBeenCalledWith("Code not verified", expect.objectContaining({ description: "Request a new code." }));
    await click("Change email");
    expect(container.querySelector("#partner-email")).not.toBeNull();
  });

  it("retains sign-out recovery after a provider failure", async () => {
    await open();
    vi.mocked(signOutPartner).mockRejectedValueOnce(new Error("Try again."));
    await click("Sign out");
    expect(container.textContent).not.toContain(member.fullName);
    const options = lastErrorOptions();
    await act(async () => { (options.action as unknown as { onClick: () => void }).onClick(); });
    expect(signOutPartner).toHaveBeenCalledTimes(2);
    expect(button("Sign out")).toBeUndefined();
  });
});
