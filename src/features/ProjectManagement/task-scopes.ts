import type { Project } from "./types";

export const taskScopes = {
  production: { path: "/production/tasks", title: "Engineering tasks" },
  business: { path: "/business/tasks", title: "Business & Marketing tasks" },
  deliverables: { path: "/business/partner-deliverables", title: "Deliverables" },
  finance: { path: "/finance/tasks", title: "Finance tasks" },
} as const;

export type TaskScope = keyof typeof taskScopes;
export const taskScopeKeys = Object.keys(taskScopes) as TaskScope[];

export function taskScopeForPath(path: string) {
  const value = path.replace(/\/$/, "");
  return taskScopeKeys.find(key => taskScopes[key].path === value);
}

// These are views of projects the server already returned, never access grants.
export function inTaskScope(project: Pick<Project, "departments" | "category" | "moduleKeys">, scope: TaskScope) {
  if (scope === "finance") return project.departments?.includes("Finance") ?? false;
  if (scope === "deliverables") return project.category === "partnership-deliverables" && project.moduleKeys?.includes("business");
  return project.moduleKeys?.includes(scope);
}
