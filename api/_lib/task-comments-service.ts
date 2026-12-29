import type { TaskComment } from "../../src/features/ProjectManagement/types.js";
import type { CvDatabase, WorkspaceIdentity } from "./member-cv-service.js";
import { MemberCvError } from "./member-cv-error.js";
import { projectError } from "./project-management-service.js";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Reads a task's thread, or applies one change when a body is given. */
export function createTaskCommentsService(deps: { db: CvDatabase; authenticate(token: string): Promise<WorkspaceIdentity> }) {
  return async (token: string, taskId: unknown, body?: unknown): Promise<TaskComment[] | { id: string }> => {
    try {
      const actor = await deps.authenticate(token);
      if (typeof taskId !== "string" || !uuid.test(taskId)) throw new MemberCvError(400, "Choose a valid task.");
      const identity = [actor.userId, actor.googleSub, actor.email, taskId];
      if (body === undefined) {
        const rows = (await deps.db.query<{ thread: TaskComment[] | null }>(
          "select project_management.read_task_comments($1::uuid,$2,$3,$4::uuid) as thread", identity)).rows;
        if (!rows[0]?.thread) throw new MemberCvError(403, "You do not have access to this task.");
        return rows[0].thread;
      }
      const change = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
      const text = typeof change.body === "string" ? change.body.trim() : "";
      const removing = change.action === "deleteComment";
      if (removing && (typeof change.commentId !== "string" || !uuid.test(change.commentId)))
        throw new MemberCvError(400, "Choose a comment to delete.");
      if (!removing && (change.action !== "postComment" || !text || text.length > 4000))
        throw new MemberCvError(400, "Enter a comment of up to 4,000 characters.");
      return (await deps.db.query<{ id: string }>(
        "select project_management.change_task_comment($1::uuid,$2,$3,$4::uuid,$5::uuid,$6) as id",
        [...identity, removing ? change.commentId : null, removing ? null : text])).rows[0];
    } catch (error) {
      if (error instanceof Error && error.message.includes("task_comment_unavailable"))
        throw new MemberCvError(404, "This comment is unavailable or belongs to another member.");
      return projectError(error);
    }
  };
}
