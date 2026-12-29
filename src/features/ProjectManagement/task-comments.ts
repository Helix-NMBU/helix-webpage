import { memberSessionToken } from "../MemberCV/session";
import { isLocalMemberMode } from "../MemberPlatform/local-mode";
import type { CommentRepository } from "../PartnerDeals/types";
import { ProjectRequestError } from "./repository";
import type { TaskComment } from "./types";

function createTaskComments(): CommentRepository {
  const owner = { current: null as string | null };
  async function call(taskId: string, body?: unknown): Promise<unknown> {
    const token = await memberSessionToken(owner);
    const response = await fetch(`/api/projects?${new URLSearchParams({ view: "task-comments", taskId })}`, {
      method: body ? "POST" : "GET", cache: "no-store",
      headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new ProjectRequestError(typeof data.error === "string" ? data.error : "Please try again.", response.status);
    return data;
  }
  return {
    comments: async taskId => await call(taskId) as TaskComment[],
    changeComment: async (taskId, action) => { await call(taskId, action); },
  };
}

const remote = createTaskComments();
const repository = async () => isLocalMemberMode() ? (await import("./local-task-comments")).localTaskComments : remote;

export const taskComments: CommentRepository = {
  comments: async taskId => (await repository()).comments(taskId),
  changeComment: async (taskId, action) => (await repository()).changeComment(taskId, action),
};
