import type { CommentRepository } from "../PartnerDeals/types";
import { createLocalProjectRepository } from "./local-repository";
import { canCommentOnTask } from "./permissions";
import { ProjectRequestError } from "./repository";
import type { TaskComment } from "./types";

const KEY = "helix-member-local-task-comments-v1";
const read = () => JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, TaskComment[]>;

/** Loading the workspace rechecks the dedicated loopback mode and the viewer's access. */
async function access(taskId: string) {
  const workspace = await createLocalProjectRepository().load();
  const task = workspace.tasks.find(item => item.id === taskId && item.kind === "task");
  if (!task) throw new ProjectRequestError("You do not have access to this task.", 403);
  return { workspace, task };
}

export const localTaskComments: CommentRepository = {
  async comments(taskId) {
    await access(taskId);
    return read()[taskId] ?? [];
  },
  async changeComment(taskId, action) {
    const { workspace, task } = await access(taskId);
    if (!canCommentOnTask(task, workspace)) throw new ProjectRequestError("You do not have access to this task.", 403);
    const all = read();
    const thread = all[taskId] ?? [];
    if (action.action === "postComment") {
      const body = action.body.trim();
      if (!body || body.length > 4000) throw new ProjectRequestError("Enter a comment of up to 4,000 characters.", 400);
      all[taskId] = [...thread, { id: crypto.randomUUID(), authorId: workspace.viewerId, body, createdAt: new Date().toISOString() }];
    } else {
      all[taskId] = thread.filter(item => item.id !== action.commentId || item.authorId !== workspace.viewerId);
      if (all[taskId].length === thread.length) throw new ProjectRequestError("This comment is unavailable or belongs to another member.", 404);
    }
    localStorage.setItem(KEY, JSON.stringify(all));
  },
};
