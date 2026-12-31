import { departmentPath } from "../Workspace/types";
import { taskScopeForPath } from "./task-scopes";
import { ORGANIZATION_DEPARTMENTS } from "./types";

const departmentPaths = new Set(ORGANIZATION_DEPARTMENTS.map(departmentPath));
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function isProjectTaskPath(path: string): boolean {
  const pathname = path.split(/[?#]/, 1)[0];
  if (taskScopeForPath(pathname) || /^\/(?:production|business)\/projects$/.test(pathname)) return true;
  if (pathname.startsWith("/tasks/")) return uuid.test(pathname.slice("/tasks/".length));
  return /^\/(?:tasks|season-overview|project-management(?:\/(?:overview|production|partnership-deliverables|marketing|operations))?)$/.test(pathname);
}

export function isWorkspacePath(path: string): boolean {
  const pathname = path.split(/[?#]/, 1)[0];
  if (["/production/systems", "/production/bom", "/production/schedule", "/production/inventory", "/members", "/projects", "/departments", "/user-guide"].includes(pathname)) return true;
  if (pathname === "/departments/management/vehicle-systems" || pathname === "/departments/management/season-structure") return true;
  if (pathname.startsWith("/departments/")) return departmentPaths.has(pathname.replace(/\/(projects|tasks)$/, ""));
  if (/^\/teams\/mechanical-production\/[a-z0-9-]+$/.test(pathname)) return true;
  const [prefix, section, id, view, ...rest] = pathname.split("/");
  if (prefix || rest.length || !uuid.test(id)) return false;
  if (section === "members") return !view || ["assigned", "created", "projects"].includes(view);
  return !view && (section === "projects" || section === "chats");
}
