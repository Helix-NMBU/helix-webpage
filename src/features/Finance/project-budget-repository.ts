import { publishFinanceUpdate } from "./finance-events";
import { memberSessionToken, watchMemberSession } from "../MemberCV/session";
import {
  isLocalMemberMode,
  localMemberSignedIn,
} from "../MemberPlatform/local-mode";
import type {
  ProjectBudgetDetail,
  ProjectBudgetMutation,
  ProjectBudgetMutationResult,
  ProjectBudgetWorkspace,
} from "./project-budget-types";
import { createLocalProjectBudgetRepository } from "./project-budget-local";

export type { ProjectBudgetSystemChoice } from "./project-budget-types";
export type ProjectBudgetWorkspaceView = ProjectBudgetWorkspace;
export interface ProjectBudgetFilters {
  projectId?: string;
  departmentId?: string;
}
export interface ProjectBudgetRepository {
  load(filters?: ProjectBudgetFilters, signal?: AbortSignal): Promise<ProjectBudgetWorkspaceView>;
  detail(id: string): Promise<ProjectBudgetDetail>;
  mutate(change: ProjectBudgetMutation): Promise<ProjectBudgetMutationResult>;
  watchSession?(onEnd: () => void): () => void;
}
export class ProjectBudgetRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

// The budget tab and sidebar ask for the same summary. Share only a live GET
// for an identical member session. Never retain a settled financial response.
type SummaryRead = {
  owner: string;
  token: string;
  controller: AbortController;
  result: Promise<ProjectBudgetWorkspace>;
  readers: number;
};
const pendingSummaries = new Map<string, SummaryRead>();

function readProjectSummary(
  projectId: string,
  owner: string,
  token: string,
  signal: AbortSignal | undefined,
  read: (signal: AbortSignal) => Promise<ProjectBudgetWorkspace>,
) {
  signal?.throwIfAborted();
  let pending = pendingSummaries.get(projectId);
  if (!pending || pending.owner !== owner || pending.token !== token) {
    const controller = new AbortController();
    const result = read(controller.signal).finally(() => {
      if (pendingSummaries.get(projectId)?.result === result) pendingSummaries.delete(projectId);
    });
    pending = { owner, token, controller, result, readers: 0 };
    pendingSummaries.set(projectId, pending);
  }
  const current = pending;
  current.readers++;
  if (!signal) return current.result;
  return new Promise<ProjectBudgetWorkspace>((resolve, reject) => {
    const cancel = () => {
      // A superseding refresh must start a fresh read. Let other subscribers
      // finish even if the sidebar timed out or unmounted.
      if (pendingSummaries.get(projectId) === current) pendingSummaries.delete(projectId);
      if (--current.readers === 0) current.controller.abort();
      reject(signal.reason);
    };
    signal.addEventListener("abort", cancel, { once: true });
    current.result.then(resolve, reject).finally(() => signal.removeEventListener("abort", cancel));
  });
}

export function createProjectBudgetRepository(): ProjectBudgetRepository {
  if (isLocalMemberMode() && localMemberSignedIn())
    return createLocalProjectBudgetRepository();
  const owner = { current: null as string | null };
  async function request<T>(
    token: string,
    parameters: Record<string, string | undefined>,
    change?: ProjectBudgetMutation,
    signal?: AbortSignal,
  ): Promise<T> {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(parameters))
      if (value) query.set(key, value);
    const result = await fetch(`/api/finance${query.size ? `?${query}` : ""}`, {
      method: change ? "POST" : "GET",
      signal,
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${token}`,
        ...(change ? { "Content-Type": "application/json" } : {}),
      },
      ...(change ? { body: JSON.stringify(change) } : {}),
    });
    const body = (await result.json().catch(() => ({}))) as T & {
      error?: string;
    };
    if (!result.ok)
      throw new ProjectBudgetRequestError(
        body.error ?? "Could not load the project budget. Try again.",
        result.status,
      );
    return body;
  }
  return {
    async load(filters = {}, signal) {
      const token = await memberSessionToken(owner);
      const read = (transport?: AbortSignal) =>
        request<ProjectBudgetWorkspace>(token, { action: "projectBudgets", ...filters }, undefined, transport);
      if (!owner.current || !filters.projectId || filters.departmentId) return read(signal);
      return readProjectSummary(filters.projectId, owner.current, token, signal, read);
    },
    detail: async (id) => request<ProjectBudgetDetail>(await memberSessionToken(owner), { action: "projectBudget", projectBudgetId: id }),
    mutate: async change => {
      const result = await request<ProjectBudgetMutationResult>(await memberSessionToken(owner), {}, change);
      pendingSummaries.clear();
      publishFinanceUpdate();
      return result;
    },
    watchSession: (onEnd) => watchMemberSession(onEnd, undefined, owner),
  };
}
