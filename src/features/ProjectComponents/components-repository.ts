import { publishFinanceUpdate } from "../Finance/finance-events";
import { memberSessionToken } from "../MemberCV/session";
import { isLocalMemberMode } from "../MemberPlatform/local-mode";
import { clearProjectWorkspaceCache, ProjectRequestError } from "../ProjectManagement/repository";
import { changesPlan, type ComponentsRepository, type MemberComponent, type ProjectComponents } from "./components";

const owner = { current: null as string | null };
export async function projectRequest<T>(query: Record<string, string>, body?: unknown): Promise<T> {
  const token = await memberSessionToken(owner);
  const response = await fetch(`/api/projects?${new URLSearchParams(query)}`, {
    method: body ? "POST" : "GET", cache: "no-store",
    headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new ProjectRequestError(typeof data?.error === "string" ? data.error : "Please try again.", response.ok ? 503 : response.status);
  return data as T;
}
const remote: ComponentsRepository = {
  load: projectId => projectRequest<ProjectComponents>({ view: "components", projectId }),
  change: (projectId, change) => projectRequest<ProjectComponents>({ view: "components", projectId }, change),
  mine: () => projectRequest<MemberComponent[]>({ view: "my-components" }),
};
const repository = async () => isLocalMemberMode() ? (await import("./local-components")).localComponents : remote;

export const componentsRepository: ComponentsRepository = {
  load: async projectId => (await repository()).load(projectId),
  async change(projectId, change) {
    const components = await (await repository()).change(projectId, change);
    // The steps of a component are tasks.
    if (changesPlan(change) || change.action === "deleteComponent") clearProjectWorkspaceCache();
    // An open budget shows the new entries without a reload.
    if (change.action === "addToBudget") publishFinanceUpdate();
    return components;
  },
  mine: async () => (await repository()).mine(),
};
