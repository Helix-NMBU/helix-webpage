import type { VercelRequest, VercelResponse } from "@vercel/node";
import { describe, expect, it, vi } from "vitest";
import { createGmailStatusHandler } from "../../../api/_lib/gmail-status-handler.js";
import type { GmailConnectionStore } from "../../../api/_lib/gmail-connection.js";
import { requireFeatureEnabled } from "../../../api/_lib/feature-toggles.js";

vi.mock("../../../api/_lib/feature-toggles.js", () => ({ requireFeatureEnabled: vi.fn() }));

function response() {
  let status = 200;
  let body: unknown;
  const res = {
    setHeader: vi.fn(),
    status: vi.fn((code: number) => { status = code; return res; }),
    json: vi.fn((value: unknown) => { body = value; return res; }),
  };
  return { res: res as unknown as VercelResponse, result: () => ({ status, body }) };
}

function store(connection: Awaited<ReturnType<GmailConnectionStore["read"]>>): GmailConnectionStore {
  return {
    memberEmail: vi.fn(async () => "member@helixnmbu.no"),
    save: vi.fn(async () => undefined),
    read: vi.fn(async () => connection),
    readCredentials: vi.fn(async () => null),
    disconnect: vi.fn(async () => null),
  };
}

describe("GET /api/gmail-status", () => {
  it("fails closed when feature access cannot be checked", async () => {
    const { res, result } = response();
    const getStore = vi.fn();
    const handler = createGmailStatusHandler(getStore, vi.fn());
    vi.mocked(requireFeatureEnabled).mockRejectedValueOnce(new Error("Private database error"));
    await handler({ method: "GET", headers: { authorization: "Bearer token" } } as VercelRequest, res);
    expect(requireFeatureEnabled).toHaveBeenLastCalledWith("inbox");
    expect(result()).toEqual({ status: 503, body: { error: "Could not load Gmail connection status." } });
    expect(getStore).not.toHaveBeenCalled();
  });

  it("returns the connected Gmail account for the authenticated member", async () => {
    const { res, result } = response();
    const handler = createGmailStatusHandler(
      () => store({ email: "member@helixnmbu.no", connectedAt: "2026-10-25T19:00:00.000Z" }),
      async () => ({ userId: "member-1", googleSub: "google-1", email: "member@helixnmbu.no", name: "Member" }),
    );

    await handler({ method: "GET", headers: { authorization: "Bearer member-token" } } as VercelRequest, res);

    expect(result()).toEqual({
      status: 200,
      body: { connected: true, email: "member@helixnmbu.no", connectedAt: "2026-10-25T19:00:00.000Z" },
    });
  });

  it("returns a safe disconnected result when no connection exists", async () => {
    const { res, result } = response();
    const handler = createGmailStatusHandler(
      () => store(null),
      async () => ({ userId: "member-1", googleSub: "google-1", email: "member@helixnmbu.no", name: "Member" }),
    );

    await handler({ method: "GET", headers: { authorization: "Bearer member-token" } } as VercelRequest, res);

    expect(result()).toEqual({ status: 200, body: { connected: false } });
  });
});
