import { memberLoadFailure } from "../MemberCV/session";
import { CvRequestError } from "../MemberCV/repository";
import { clearProjectWorkspaceCache } from "../ProjectManagement/repository";
import { isLocalMemberMode, localMemberSignedIn } from "./local-mode";
import { localFeatureToggles, memberFeatureRequest, MEMBER_ACCESS_CHANGED } from "./member-access-api";
import { parseFeedback, type MemberFeedback } from "./feedback-model";

export type { MemberFeedback };

export class FeedbackError extends Error {
  constructor(public readonly status: number) {
    super("Could not submit feedback.");
  }
}

export async function submitMemberFeedback(input: MemberFeedback): Promise<{ submissionId: string }> {
  const report = parseFeedback({ action: "submit_member_feedback", ...input });
  if (!report) throw new FeedbackError(400);
  // Share one deadline across all stages. A late token must never start a new request.
  const controller = new AbortController();
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timeout = setTimeout(() => {
      reject(new FeedbackError(0));
      controller.abort();
    }, 15_000);
  });
  const withinDeadline = <T>(operation: Promise<T>) => Promise.race([operation, deadline]);
  try {
    if (isLocalMemberMode()) {
      if (!localMemberSignedIn()) throw new FeedbackError(401);
      const { createLocalProjectRepository } = await withinDeadline(import("../ProjectManagement/local-repository"));
      if (!localFeatureToggles().feedback) {
        window.dispatchEvent(new Event(MEMBER_ACCESS_CHANGED));
        throw new FeedbackError(403);
      }
      const status = createLocalProjectRepository().submitFeedback(report);
      if (status !== 200) throw new FeedbackError(status);
    } else {
      const response = await withinDeadline(memberFeatureRequest("/api/member-login?__module=workspace", { current: null }, {
        method: "POST", referrerPolicy: "no-referrer", signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "submit_member_feedback", ...report }),
      }));
      const data = await withinDeadline(response.json().catch(() => null));
      if (response.status === 401) memberLoadFailure(new CvRequestError("Sign in again.", 401));
      if (!response.ok) {
        if ([400, 401, 403, 409, 413].includes(response.status)) throw new FeedbackError(response.status);
        if (response.status === 503 && data?.code === "feedback_unavailable") throw new FeedbackError(503);
        throw new FeedbackError(0);
      }
      if (data?.submissionId !== report.submissionId) throw new FeedbackError(0);
    }
    clearProjectWorkspaceCache();
    return { submissionId: report.submissionId };
  } catch (error) {
    if (error instanceof FeedbackError) throw error;
    if (error instanceof CvRequestError) throw new FeedbackError(error.status);
    // Transport failure or a malformed response cannot prove that the task was not created.
    throw new FeedbackError(0);
  } finally {
    clearTimeout(timeout);
  }
}
