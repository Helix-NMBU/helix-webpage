import { afterEach, expect, it, vi } from "vitest";
import { createPartnerRequestNotifier, partnerRequestMessage } from "../../../api/_lib/partner-request-email.js";
import type { RequestDetail } from "../../../src/features/SponsorWorkspace/request-types.js";

const request: RequestDetail = {
  id: "one", organizationId: "org", organizationName: "Example Racing", type: "thesis_project", title: "Brake cooling", body: "Original message",
  authorEmail: "first@example.test", status: "submitted", revision: 0, assignedAdminId: null, assignedAdminName: null,
  createdAt: "2026-12-26T12:00:00Z", updatedAt: "2026-12-26T12:00:00Z", replies: [], history: [],
};
const live = { HELIX_ENVIRONMENT: "production", WEBSITE_EMAIL_ENABLED: "true", RESEND_API_KEY: "key" };
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

it("addresses the shared mailbox and lets Helix reply to the partner", () => {
  const message = partnerRequestMessage(request, "created", "no-reply@helixnmbu.no");
  expect(message).toMatchObject({ to: "post@helixnmbu.no", replyTo: "first@example.test", subject: "[Partner request] Brake cooling (Example Racing)" });
  expect(message.text).toContain("Original message");
  expect(message.text).toContain("Thesis/project proposal");
  expect(message.text).toContain("https://internal.helixnmbu.no/partner-requests");
});

it("sends from staging only to a listed test recipient and links back to staging", async () => {
  const send = vi.fn(async (_message: { text: string }) => {});
  const staging = { ...live, HELIX_ENVIRONMENT: "staging" };
  await createPartnerRequestNotifier(staging as NodeJS.ProcessEnv, send)(request, "created");
  expect(send).not.toHaveBeenCalled();
  await createPartnerRequestNotifier({ ...staging, WEBSITE_EMAIL_TEST_RECIPIENTS: "post@helixnmbu.no" } as NodeJS.ProcessEnv, send)(request, "created");
  expect(send).toHaveBeenCalledOnce();
  expect(send.mock.calls[0][0].text).toContain("https://internal.staging.helixnmbu.no/partner-requests");
  expect(send.mock.calls[0][0].text).not.toContain("https://internal.helixnmbu.no");
});

it("sends the partner's latest reply from its own author", () => {
  const reply = (id: string, actor: "sponsor" | "admin", authorEmail: string, body: string) => ({ id, actor, authorEmail, body, createdAt: request.createdAt });
  const message = partnerRequestMessage({ ...request, replies: [
    reply("1", "sponsor", "first@example.test", "Old reply"), reply("2", "sponsor", "second@example.test", "New reply"), reply("3", "admin", "admin@helixnmbu.no", "Helix reply"),
  ] }, "reply", "no-reply@helixnmbu.no");
  expect(message).toMatchObject({ replyTo: "second@example.test", subject: "[Partner request] Reply: Brake cooling (Example Racing)" });
  expect(message.text).toContain("New reply");
  expect(message.text).not.toMatch(/Old reply|Helix reply|Original message/);
});

it("sends only when website email is enabled for this environment", async () => {
  const send = vi.fn(async () => {});
  for (const env of [{}, { ...live, WEBSITE_EMAIL_ENABLED: "false" }, { ...live, RESEND_API_KEY: "" }, { ...live, HELIX_ENVIRONMENT: "preview" }, { ...live, HELIX_ENVIRONMENT: "local" }]) {
    await createPartnerRequestNotifier(env as NodeJS.ProcessEnv, send)(request, "created");
  }
  expect(send).not.toHaveBeenCalled();
  await createPartnerRequestNotifier(live as NodeJS.ProcessEnv, send)(request, "created");
  expect(send).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ to: "post@helixnmbu.no" }), "partner-request/one/0");
});

it("never fails the saved request or logs its contents when delivery fails or stalls", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  await expect(createPartnerRequestNotifier(live as NodeJS.ProcessEnv, async () => { throw new Error("first@example.test"); })(request, "created")).resolves.toBeUndefined();
  vi.useFakeTimers();
  const stalled = createPartnerRequestNotifier(live as NodeJS.ProcessEnv, () => new Promise(() => {}))(request, "reply");
  await vi.advanceTimersByTimeAsync(5_000);
  await expect(stalled).resolves.toBeUndefined();
  expect(log).toHaveBeenCalledTimes(2);
  expect(JSON.stringify(log.mock.calls)).not.toMatch(/example\.test|Original message|Brake/);
});
