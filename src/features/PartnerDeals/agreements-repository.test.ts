import { afterEach, expect, it, vi } from "vitest";
import { CvRequestError } from "../MemberCV/repository";
import { loadAgreementPeriods, loadAgreements } from "./agreements-repository";

vi.mock("../MemberCV/session", () => ({ memberSessionToken: async () => "token" }));
vi.mock("../MemberPlatform/local-mode", async original => ({ ...await original<typeof import("../MemberPlatform/local-mode")>(), isLocalMemberMode: () => false }));
afterEach(() => vi.unstubAllGlobals());

// The Agreements page keeps an open draft through an outage, but clears it when access ends.
it("reports the response status, so an outage can be told apart from lost access", async () => {
  for (const status of [403, 503]) {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "Stopped" }, { status })));
    for (const load of [() => loadAgreements({ current: null }), loadAgreementPeriods]) {
      const error = await load().catch((reason: unknown) => reason);
      expect(error).toBeInstanceOf(CvRequestError);
      expect(error).toMatchObject({ status, message: "Stopped" });
    }
  }
});
