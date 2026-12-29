import { canBrowseBom, canBrowseProjectBom } from "../Bom/access";
import { vehicleCatalogPath } from "../VehicleCatalog/access";
import { financeRoutes } from "../Finance/routes";
import { departmentPath, type WorkspaceDirectory } from "../Workspace/types";
import { inTaskScope, taskScopeForPath, taskScopes, type TaskScope } from "../ProjectManagement/task-scopes";
import { memberReturnPath } from "./return-path";

export function hasModuleWork(directory: WorkspaceDirectory | null | undefined, module: TaskScope, projectId?: string) {
  return !!directory?.projectAccess && directory.projects.some(project =>
    (!projectId || project.id === projectId) &&
    (!directory.season || directory.season === project.season) &&
    inTaskScope(project, module),
  );
}

type Destination = {
  activeUrl: string;
  breadcrumb?: { href: string; label: string; name?: string };
};

// Treat history state as an untrusted hint. A path that survives sign-in still
// needs to be an appropriate, currently permitted origin for this record.
export function sidebarDestination(pathname: string, from: unknown, directory?: WorkspaceDirectory | null, financeAllowed = false): Destination {
  const path = pathname.replace(/\/$/, "") || "/";
  if (path === vehicleCatalogPath) return { activeUrl: path };
  if (path.startsWith("/departments/")) return { activeUrl: "/departments" };
  if (path.startsWith("/members/")) return { activeUrl: "/members" };
  if (path.startsWith(financeRoutes.budgets + "/")) return { activeUrl: financeRoutes.budgets };
  if (path === "/finance/funding-applications" || path === "/finance/sponsor-reviews") return { activeUrl: financeRoutes.overview };

  const detail = /^\/(projects|tasks)\/([^/]+)$/.exec(path);
  if (!detail) return { activeUrl: path };
  const [, kind, id] = detail;
  const personal = kind === "tasks";
  const fallback = personal ? "/tasks" : "/projects";
  const label = personal ? "My tasks" : "Projects";
  const href = typeof from === "string" ? memberReturnPath(from, "router") : "";
  const source = href.split(/[?#]/, 1)[0].replace(/\/$/, "");
  if (source === "/production/bom" && directory?.projectAccess &&
      (personal ? canBrowseBom(directory) : canBrowseProjectBom(directory, id))) {
    return { activeUrl: source, breadcrumb: { href, label: "Bill of materials" } };
  }
  if (source === fallback) return { activeUrl: fallback, breadcrumb: { href, label } };
  if (source === "/season-overview" && directory?.projectAccess) {
    return { activeUrl: source, breadcrumb: { href, label: "Season Overview" } };
  }
  const sourceKind = source.endsWith("/tasks") ? "tasks" : kind;
  if (source === "/tasks" && directory?.projects.some(project => project.id === id)) {
    return { activeUrl: source, breadcrumb: { href, label: "My tasks" } };
  }
  const scope = taskScopeForPath(source);
  if (scope && (scope !== "finance" || financeAllowed) && hasModuleWork(directory, scope, personal ? undefined : id)) {
    return { activeUrl: source, breadcrumb: { href, label: taskScopes[scope].title } };
  }
  for (const module of ["production", "business"] as const) {
    if (personal || source !== `/${module}/projects` || !hasModuleWork(directory, module, id)) continue;
    const label = module === "production" ? "Engineering projects" : "Business & Marketing projects";
    return { activeUrl: source, breadcrumb: { href, label } };
  }
  const team = directory?.departments.find(item => source === `${departmentPath(item.name)}/${sourceKind}`);
  if (directory && team && (directory.canManageProjects || team.memberIds.includes(directory.viewerId))) {
    return { activeUrl: "/departments", breadcrumb: { href, label: sourceKind === "tasks" ? "Tasks" : "Projects", name: team.name } };
  }
  if (personal && directory) {
    const project = directory.projects.find(item => source === `/projects/${item.id}`);
    if (project) return { activeUrl: "/projects", breadcrumb: { href, label: "Projects", name: project.name } };
  }
  return { activeUrl: fallback, breadcrumb: { href: fallback, label } };
}
