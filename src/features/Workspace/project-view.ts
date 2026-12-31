import { priorities } from "../ProjectManagement/ProjectIndicators";
import { addDays, osloDate } from "../ProjectManagement/model";
import { STATUS_LABELS, TASK_STATUSES, TASK_WORKFLOW_STATUSES, type ProjectInput, type ProjectModuleKey } from "../ProjectManagement/types";
import type { WorkspaceDirectory, WorkspaceProject } from "./types";

const colors = ["text-chart-2", "text-(--success)", "text-(--forecast-moderate)", "text-(--forecast-optimistic)"];

export function projectIconColor(id: string) {
  const index = Array.from(id).reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return colors[index % colors.length];
}

export const PROJECT_COLUMNS = [
  ["milestones", "Milestones"],
  ["department", "Department"],
  ["priority", "Priority"],
  ["leads", "Lead"],
  ["start", "Start date"],
  ["deadline", "Target date"],
  ["tasks", "Tasks"],
  ["status", "Status"],
] as const;
export type ProjectColumn = (typeof PROJECT_COLUMNS)[number][0];
export const PROJECT_ORDER = [
  ["name", "Name"],
  ...PROJECT_COLUMNS.filter(([key]) => key !== "milestones"),
  ["progress", "Progress"],
] as const;
export const PROJECT_COMPLETION_OPTIONS = [
  { value: "all", label: "All projects" },
  { value: "open", label: "Hide completed" },
  { value: "completed", label: "Completed only" },
  { value: "empty", label: "No tasks yet" },
];
export const PROJECT_AREAS: { value: ProjectModuleKey; label: string }[] = [
  { value: "production", label: "Engineering" },
  { value: "business", label: "Business & Marketing" },
];
type Layout = "list" | "board" | "timeline";

export function defaultProjectGrouping(view: Layout) {
  return view === "timeline" ? "department" : view === "board" ? "status" : "none";
}

export function projectView(params: URLSearchParams) {
  const layout = params.get("view");
  const view: Layout = layout === "timeline" || layout === "board" ? layout : "list";
  const group = params.get("group");
  const columns = params.get("columns")?.split(",");
  const sort = PROJECT_ORDER.find(([key]) => key === params.get("sort"))?.[0] ?? "deadline";
  return {
    view,
    area: PROJECT_AREAS.find(({ value }) => value === params.get("area"))?.value ?? ("all" as const),
    department: params.get("department") ?? "all",
    lead: params.get("lead") ?? "all",
    priority: params.get("priority") ?? "all",
    status: TASK_STATUSES.find((status) => status === params.get("status")) ?? "all",
    due: ["overdue", "week", "none"].find((value) => value === params.get("due")) ?? "all",
    completion:
      PROJECT_COMPLETION_OPTIONS.find((option) => option.value === params.get("completion"))?.value ?? "all",
    sort,
    descending: params.has("direction") ? params.get("direction") === "desc" : sort === "progress",
    group:
      group === "department" || group === "lead" || group === "priority" || group === "status" || (group === "none" && view !== "board")
        ? group
        : defaultProjectGrouping(view),
    scale: params.get("scale") === "month" ? "month" : params.get("scale") === "quarter" ? "quarter" : "year",
    columns: PROJECT_COLUMNS.map(([key]) => key).filter((key) =>
      columns ? columns.includes(key) : key !== "start",
    ),
  };
}
export type ProjectView = ReturnType<typeof projectView>;

export function projectVisibility(data: WorkspaceDirectory) {
  return { viewer: data.viewerId, season: data.season, ids: new Set(data.projects.map(project => project.id)) };
}

export function visibleProjectParams(
  params: URLSearchParams,
  data: WorkspaceDirectory,
  previous?: ReturnType<typeof projectVisibility>,
) {
  const next = new URLSearchParams(params);
  const current = projectVisibility(data);
  const changedViewer = previous && (previous.viewer !== current.viewer || previous.season !== current.season);
  const lostProjects = previous && [...previous.ids].some(id => !current.ids.has(id));
  const clearPrivate = changedViewer || !data.projectAccess;
  if (clearPrivate || lostProjects) next.delete("search");

  const { department, lead, group } = projectView(params);
  if (clearPrivate || (department !== "all" && !data.departments.some(item => item.id === department))) {
    next.delete("department");
  } else if (params.has("department")) next.set("department", department);
  if (clearPrivate || (!["none", "all"].includes(lead) && !data.members.some(item => item.id === lead))) {
    next.delete("lead");
  } else if (params.has("lead")) next.set("lead", lead);

  // Team groups use names, while the department filter uses an ID.
  if (params.has("collapsed")) {
    const allowed = new Set<string>();
    if (group === "status") TASK_STATUSES.forEach(status => allowed.add(status));
    if (group === "priority") priorities.forEach(item => allowed.add(item.value));
    if (!clearPrivate && (group === "department" || group === "lead")) {
      allowed.add("none");
      if (group === "department") data.departments.forEach(team => allowed.add(team.name));
      else data.members.forEach(member => allowed.add(member.id));
    }
    const collapsed = params.get("collapsed")!.split(",").filter(value => allowed.has(value));
    if (collapsed.length) next.set("collapsed", collapsed.join(","));
    else next.delete("collapsed");
  }
  return next;
}

export const projectComplete = (project: WorkspaceProject) =>
  project.status === "done" || (project.total > 0 && project.done >= project.total);

export function projectDue(project: WorkspaceProject, today: string) {
  if (!project.deadline) return "none";
  if (projectComplete(project) || project.status === "cancelled") return null;
  if (project.deadline < today) return "overdue";
  return project.deadline <= addDays(today, 7) ? "week" : null;
}

// Scope the directory once, including the timeline range and details sheet.
// Explicit membership overrides the category. Filters never determine membership.
export function moduleProjects(data: WorkspaceDirectory, module: ProjectModuleKey): WorkspaceDirectory {
  if (!data.projectAccess) return { ...data, projects: [] };
  const projects = new Map<string, WorkspaceProject>();
  for (const project of data.projects) {
    if (data.season && project.season !== data.season) continue;
    if (project.moduleKeys?.includes(module)) projects.set(project.id, project);
  }
  return { ...data, projects: [...projects.values()] };
}

export function visibleProjects(
  data: WorkspaceDirectory,
  options: ProjectView,
  search: string,
  today = osloDate(),
) {
  const department = data.departments.find((item) => item.id === options.department);
  const members = new Map(data.members.map((member) => [member.id, member.name]));
  const priorityOrder = priorities.map((item) => item.value);
  const query = search.trim().toLowerCase();
  function sortValue(project: WorkspaceProject) {
    switch (options.sort) {
      case "start":
        return project.startDate;
      case "name":
        return project.name;
      case "priority":
        return priorityOrder.indexOf(project.priority ?? "normal");
      case "progress":
        return project.total ? project.done / project.total : null;
      case "tasks":
        return project.total;
      case "department":
        return project.departments.join(", ") || null;
      case "leads":
        return project.leadIds?.map((id) => members.get(id)).join(", ") || null;
      case "status":
        return TASK_STATUSES.indexOf(project.status ?? "todo");
      default:
        return project.deadline;
    }
  }
  return data.projects
    .filter(
      (project) =>
        (options.area === "all" || Boolean(project.moduleKeys?.includes(options.area))) &&
        (options.department === "all" || Boolean(department && project.departments.includes(department.name))) &&
        (options.lead === "all" ||
          (options.lead === "none" ? !project.leadIds?.length : project.leadIds?.includes(options.lead))) &&
        (options.priority === "all" || (project.priority ?? "normal") === options.priority) &&
        (options.status === "all" || (project.status ?? "todo") === options.status) &&
        (options.due === "all" || projectDue(project, today) === options.due) &&
        (options.completion === "all" ||
          (options.completion === "completed"
            ? projectComplete(project)
            : options.completion === "empty"
              ? project.total === 0
              : !projectComplete(project))) &&
        `${project.name} ${project.description} ${project.departments.join(" ")}`.toLowerCase().includes(query),
    )
    .sort((a, b) => {
      const left = sortValue(a);
      const right = sortValue(b);
      // Always keep missing dates, ownership and progress after known values.
      if ((left == null) !== (right == null)) return left == null ? 1 : -1;
      const order =
        typeof left === "number" && typeof right === "number"
          ? left - right
          : String(left).localeCompare(String(right));
      return (options.descending ? -order : order) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
    });
}

/** "none" is a real priority, but not a department or lead. */
export const acceptsProject = (column: string, group: ProjectView["group"]) =>
  column !== "cancelled" && (column !== "none" || group === "priority");
export function projectGroupChanges(
  group: ProjectView["group"],
  column: string,
  source?: { project: WorkspaceProject; from: string },
): Partial<ProjectInput> {
  // Moving one assignment leaves the other assignments intact.
  const move = (values: string[] = []) => [
    ...new Set([...values.filter((v) => v !== source?.from), column]),
  ];
  switch (group) {
    case "lead":
      return { leadIds: move(source?.project.leadIds) };
    case "department":
      return { departments: move(source?.project.departments) };
    case "priority":
      return { priority: priorities.find((item) => item.value === column)?.value };
    default:
      return { status: TASK_WORKFLOW_STATUSES.find((status) => status === column) };
  }
}

export function projectGroups(
  projects: WorkspaceProject[],
  data: WorkspaceDirectory,
  group: string,
  t = (text: string) => text,
  board = false,
) {
  if (group === "priority") {
    return priorities.map(({ value, label }) => ({
      id: value, name: t(label), projects: projects.filter(project => (project.priority ?? "normal") === value),
    })).filter(item => board || item.projects.length);
  }
  if (group === "status") {
    return TASK_STATUSES.map((id) => ({
      id,
      name: t(STATUS_LABELS[id]),
      status: id,
      projects: projects.filter((project) => (project.status ?? "todo") === id),
    })).filter((item) => item.projects.length || (board && item.id !== "cancelled"));
  }
  if (group !== "department" && group !== "lead") return [{ id: "all", name: "", projects }];
  const groups = new Map<string, { id: string; name: string; projects: WorkspaceProject[] }>();
  if (board) {
    for (const item of group === "lead" ? data.members : data.departments) {
      const id = group === "lead" ? item.id : item.name;
      groups.set(id, { id, name: item.name, projects: [] });
    }
  }
  for (const project of projects) {
    const entries =
      group === "department"
        ? project.departments.length
          ? project.departments.map((name) => ({ id: name, name }))
          : [{ id: "none", name: t("No department") }]
        : project.leadIds?.length
          ? project.leadIds.map((id) => ({
              id,
              name: data.members.find((member) => member.id === id)?.name ?? t("Unknown Lead"),
            }))
          : [{ id: "none", name: t("No Lead") }];
    for (const entry of entries) {
      const existing = groups.get(entry.id);
      if (existing) {
        if (!existing.projects.some((item) => item.id === project.id)) existing.projects.push(project);
      } else groups.set(entry.id, { ...entry, projects: [project] });
    }
  }
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}
