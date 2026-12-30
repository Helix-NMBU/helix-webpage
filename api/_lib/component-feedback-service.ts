import { FeedbackInputError, parseFeedbackChange, type ComponentFeedback } from "../../src/features/ProjectComponents/feedback.js";
import { MemberCvError } from "./member-cv-error.js";
import type { CvDatabase, WorkspaceIdentity } from "./member-cv-service.js";
import { projectError } from "./project-management-service.js";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const refusals: Record<string, [number, string]> = {
  feedback_forbidden: [403, "You cannot make this change to the comment."],
  feedback_season_closed: [409, "This season is closed."],
  feedback_concept: [409, "This concept was removed. Choose another one."],
  feedback_unavailable: [404, "This comment was removed. Reload the feedback."],
  feedback_resolved: [409, "This comment is already resolved."],
};

/** Reads the feedback on a component, after applying one change when a body is given. */
export function createComponentFeedbackService(deps: { db: CvDatabase; authenticate(token: string): Promise<WorkspaceIdentity> }) {
  return async (token: string, componentId: unknown, body?: unknown): Promise<ComponentFeedback> => {
    try {
      const actor = await deps.authenticate(token);
      if (typeof componentId !== "string" || !UUID.test(componentId)) throw new MemberCvError(400, "Choose a valid component.");
      const scope = [actor.userId, actor.googleSub, actor.email, componentId];
      if (body !== undefined) await deps.db.query("select project_management.change_component_feedback($1::uuid,$2,$3,$4::uuid,$5::jsonb)", [...scope, JSON.stringify(parseFeedbackChange(body))]);
      const feedback = (await deps.db.query<{ feedback: ComponentFeedback | null }>(
        "select project_management.read_component_feedback($1::uuid,$2,$3,$4::uuid) as feedback", scope)).rows[0]?.feedback;
      if (!feedback) throw new MemberCvError(403, "You do not have access to this feedback.");
      return feedback;
    } catch (error) {
      if (error instanceof FeedbackInputError) throw new MemberCvError(400, error.message);
      const message = error instanceof Error ? error.message : "";
      const code = Object.keys(refusals).find(key => message.includes(key));
      if (code) throw new MemberCvError(...refusals[code]);
      return projectError(error);
    }
  };
}
