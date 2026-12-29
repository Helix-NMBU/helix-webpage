// @vitest-environment happy-dom
import { act, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemberFeatureAccessProvider, RequireEnabledFeature, useMemberFeatureAccess } from "./MemberFeatureAccess";
import { MEMBER_ACCESS_CHANGED, memberFeatureRequest } from "./member-access-api";

const { notify } = vi.hoisted(() => ({ notify: vi.fn() }));
vi.mock("./MemberNotifications", () => ({ useNotify: () => notify }));
vi.mock("../MemberCV/session", () => ({
  memberSessionToken: async ({ current }: { current: string }) => `token-for-${current}`,
}));

const granted = { pipeline: true, directory: true, agreements: true, financeReviews: true, requests: true };
const denied = { pipeline: false, directory: false, agreements: false, financeReviews: false, requests: false };

function accessResponse(memberId: string, sponsorPages?: typeof granted) {
  return Response.json({ memberId, roles: [], features: [], sponsorPages });
}

function deferredResponse() {
  let resolve!: (value: Response) => void;
  const pending = new Promise<Response>(finish => { resolve = finish; });
  return { pending, resolve };
}

describe("member feature access refresh", () => {
  let root: Root;
  let container: HTMLDivElement;
  let value: ReturnType<typeof useMemberFeatureAccess>;
  let request: ReturnType<typeof vi.fn<typeof fetch>>;

  function Probe() {
    value = useMemberFeatureAccess();
    return <RequireEnabledFeature feature="inbox" inline><input aria-label="Draft" /></RequireEnabledFeature>;
  }

  function render(userId: string) {
    root.render(<StrictMode><MemberFeatureAccessProvider userId={userId}><Probe /></MemberFeatureAccessProvider></StrictMode>);
  }

  beforeEach(() => {
    notify.mockReset();
    request = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", request);
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    container = document.createElement("div");
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  });

  it("coalesces focus refreshes and removes grants after the response changes", async () => {
    const refresh = deferredResponse();
    request.mockResolvedValueOnce(accessResponse("member", granted)).mockReturnValueOnce(refresh.pending);
    await act(async () => render("member"));
    expect(request).toHaveBeenCalledTimes(1);
    expect(value.member?.sponsorPages).toEqual(granted);

    await act(async () => {
      window.dispatchEvent(new Event("focus"));
      window.dispatchEvent(new Event("focus"));
    });
    expect(request).toHaveBeenCalledTimes(2);
    await act(async () => refresh.resolve(accessResponse("member", denied)));
    expect(value.member?.sponsorPages).toEqual(denied);
  });

  it("refreshes after an access change that occurs while a read is pending", async () => {
    const beforeChange = deferredResponse();
    request.mockReturnValueOnce(beforeChange.pending).mockResolvedValueOnce(accessResponse("member", denied));
    await act(async () => render("member"));
    await act(async () => window.dispatchEvent(new Event(MEMBER_ACCESS_CHANGED)));
    expect(request).toHaveBeenCalledTimes(1);
    await act(async () => beforeChange.resolve(accessResponse("member", granted)));
    expect(request).toHaveBeenCalledTimes(2);
    expect(value.member?.sponsorPages).toEqual(denied);
  });

  it("keeps a confirmed toggle change when a focus refresh read the previous settings", async () => {
    const beforeChange = deferredResponse();
    const access = (inbox: boolean) => Response.json({
      roles: [{ key: "platform_administrator" }], features: [], featureToggles: { calendar: true, inbox },
    });
    request.mockResolvedValueOnce(access(true))
      .mockReturnValueOnce(beforeChange.pending)
      .mockResolvedValueOnce(Response.json({ saved: true }))
      .mockResolvedValueOnce(access(false));
    await act(async () => render("admin"));
    await act(async () => window.dispatchEvent(new Event("focus")));
    await act(async () => value.setFeatureToggle("inbox", false));
    expect(value.member?.featureToggles.inbox).toBe(false);
    await act(async () => beforeChange.resolve(access(true)));
    expect(request).toHaveBeenCalledTimes(4);
    expect(value.member?.featureToggles).toMatchObject({ calendar: true, inbox: false, feedback: true });
  });

  it("refreshes access on a forbidden feature request and unmounts the disabled feature", async () => {
    request.mockResolvedValueOnce(accessResponse("member"))
      .mockResolvedValueOnce(Response.json({ error: "Disabled" }, { status: 403 }))
      .mockResolvedValueOnce(Response.json({ roles: [], features: [], featureToggles: { inbox: false } }));
    await act(async () => render("member"));
    expect(value.member?.featureToggles.inbox).toBe(true);
    await act(async () => { await memberFeatureRequest("/api/gmail-status", { current: "member" }); });
    expect(value.member?.featureToggles.inbox).toBe(false);
    expect(container.querySelector("input")).toBeNull();
  });

  it("clears unavailable grants and retries via the shared notification", async () => {
    request
      .mockResolvedValueOnce(accessResponse("member", granted))
      .mockResolvedValueOnce(Response.json({ error: "Unavailable" }, { status: 503 }))
      .mockResolvedValueOnce(accessResponse("member"));
    await act(async () => render("member"));
    expect(value.member?.sponsorPages).toEqual(granted);
    const draft = container.querySelector("input")!;
    draft.value = "Unsent text";

    await act(async () => window.dispatchEvent(new Event(MEMBER_ACCESS_CHANGED)));
    expect(value.status).toBe("unavailable");
    expect(value.member).toBeNull();
    expect(draft.style.display).toBe("none");
    expect(notify).toHaveBeenCalledWith("Could not load platform access", "Please try again.", expect.objectContaining({
      action: expect.objectContaining({ label: "Try again" }),
    }));
    await act(async () => notify.mock.calls[0][2].action.onClick());
    expect(value.status).toBe("ready");
    expect(container.querySelector("input")?.value).toBe("Unsent text");
    expect(draft.style.display).not.toBe("none");
    expect(value.member?.sponsorPages).toEqual(denied);
  });

  it("drops previous account permissions and ignores its pending response", async () => {
    const oldRefresh = deferredResponse();
    const newAccount = deferredResponse();
    request
      .mockResolvedValueOnce(accessResponse("first", granted))
      .mockReturnValueOnce(oldRefresh.pending)
      .mockReturnValueOnce(newAccount.pending);
    await act(async () => render("first"));
    await act(async () => window.dispatchEvent(new Event("focus")));
    await act(async () => render("second"));
    expect(value.authUserId).toBe("second");
    expect(value.member).toBeNull();
    expect(request).toHaveBeenLastCalledWith("/api/member-access?action=self", expect.objectContaining({
      headers: { Authorization: "Bearer token-for-second" },
    }));

    await act(async () => newAccount.resolve(accessResponse("second", denied)));
    await act(async () => oldRefresh.resolve(accessResponse("first", granted)));
    expect(value.member?.memberId).toBe("second");
    expect(value.member?.sponsorPages).toEqual(denied);
  });
});
