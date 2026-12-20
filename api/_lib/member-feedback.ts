import { feedbackTitle, parseFeedback, validFeedbackId } from "../../src/features/MemberPlatform/feedback-model.js";
import { requireFeatureEnabled } from "./feature-toggles.js";
import type { CvDatabase, WorkspaceIdentity } from "./member-cv-service.js";
import { MemberCvError } from "./member-cv-error.js";

export class FeedbackUnavailable extends MemberCvError {
  constructor() { super(503, "The feedback backlog is unavailable."); }
}

export async function submitFeedback(db: CvDatabase, identity: WorkspaceIdentity, body: unknown) {
  await requireFeatureEnabled("feedback", db);
  const report = parseFeedback(body);
  if (!report) throw new MemberCvError(400, "Check the report type, title and description.");
  const project = process.env.MEMBER_FEEDBACK_PROJECT_ID;
  const milestone = process.env.MEMBER_FEEDBACK_MILESTONE_ID;
  try {
    // Missing configuration must still allow an already committed receipt to replay.
    await db.query("select project_management.submit_member_feedback($1,$2,$3,$4,$5,$6,$7,$8)", [
      identity.userId, identity.googleSub, identity.email, report.submissionId,
      feedbackTitle(report), report.description,
      validFeedbackId(project) ? project : null, validFeedbackId(milestone) ? milestone : null,
    ]);
    return { submissionId: report.submissionId };
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "feedback_forbidden") throw new MemberCvError(403, "Member access required.");
      if (error.message === "feedback_conflict") throw new MemberCvError(409, "This submission already has different content.");
      if (error.message === "feedback_unavailable") throw new FeedbackUnavailable();
    }
    throw error;
  }
}
