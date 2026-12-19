import {
  CATEGORY_LABELS,
  STATUS_LABELS,
  TASK_STATUSES,
  TASK_PRIORITIES,
  type Task,
} from "../ProjectManagement/types";
import type { WorkspaceDirectory } from "./types";

export const priorityName = (key: string) =>
  key === "normal" ? "Medium" : key.charAt(0).toUpperCase() + key.slice(1);
export const priorityRank = (value: string) => [...TASK_PRIORITIES].reverse().findIndex((p) => p === value);
export const properties = [
  "ID",
  "Status",
  "Assignee",
  "Creator",
  "Priority",
  "Project",
  "Due date",
  "Milestone",
  "Labels",
  "Created",
  "Updated",
];
export const defaults = properties.filter((p) => !["Creator", "Milestone", "Updated"].includes(p));
export const projectProperties = ["Priority", "Lead", "Target date", "Issues", "Status"];
export const fieldNames = {
  status: "Status",
  priority: "Priority",
  category: "Labels",
  project: "Project",
  assignee: "Assignee",
  creator: "Creator",
  milestone: "Milestone",
  search: "Title",
};
export type Field = keyof typeof fieldNames;

export function memberWork(data: WorkspaceDirectory, tasks: Task[], id: string) {
  const active = tasks.filter((task) => task.kind === "task");
  const assigned = active.filter((task) => task.assigneeIds.includes(id));
  const projectIds = new Set(assigned.map((task) => task.projectId));
  return {
    assigned,
    created: active.filter((task) => task.creatorId === id),
    projects: data.projects.filter((project) => project.leadIds?.includes(id) || projectIds.has(project.id)),
  };
}

export function taskFields(data: WorkspaceDirectory, tasks: Task[]) {
  return {
    status: TASK_STATUSES.map((value) => ({ value, label: STATUS_LABELS[value] })),
    priority: [...TASK_PRIORITIES].reverse().map((value) => ({ value, label: priorityName(value) })),
    category: Object.entries(CATEGORY_LABELS).map(([value, label]) => ({ value, label })),
    project: data.projects.map((p) => ({ value: p.id, label: p.name })),
    assignee: data.members.map((m) => ({ value: m.id, label: m.name })),
    creator: data.members.map((m) => ({ value: m.id, label: m.name })),
    milestone: tasks.filter((t) => t.kind === "milestone").map((t) => ({ value: t.id, label: t.title })),
    search: [],
  };
}
export type Fields = ReturnType<typeof taskFields>;
export function taskValue(t: Task, key: string): string {
  switch (key) {
    case "status":
      return t.status;
    case "priority":
      return t.priority;
    case "project":
      return t.projectId ?? "";
    case "milestone":
      return t.milestoneId ?? "";
    case "creator":
      return t.creatorId ?? "";
    case "category":
      return t.category;
    default:
      return "";
  }
}
export function filterTasks(tasks: Task[], params: URLSearchParams) {
  const matches = tasks.filter(
    (t) =>
      Object.keys(fieldNames).every((key) => {
        const value = params.get(key);
        if (!value) return true;
        if (key === "search") return t.title.toLowerCase().includes(value.toLowerCase());
        if (key === "assignee") return t.assigneeIds.includes(value);
        return taskValue(t, key) === value;
      }) &&
      (params.get("completed") !== "hide" || !["done", "cancelled"].includes(t.status)),
  );
  return matches.sort((a, b) => {
    const order =
      params.get("sort") === "Priority"
        ? priorityRank(a.priority) - priorityRank(b.priority)
        : params.get("sort") === "Title"
          ? a.title.localeCompare(b.title)
          : params.get("sort") === "Due date"
            ? (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999")
            : params.get("sort") === "Created"
              ? b.createdAt.localeCompare(a.createdAt)
              : b.updatedAt.localeCompare(a.updatedAt);
    return order * (params.has("reverse") ? -1 : 1);
  });
}

export function taskGroups(tasks: Task[], fields: Fields, group: string, empty = false) {
  const choices = fields[group as Field];
  if (!Array.isArray(choices) || group === "assignee" || group === "search")
    return [{ label: "", value: "", tasks }];
  const groups = new Map<string, Task[]>();
  for (const task of tasks) {
    const key = taskValue(task, group);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(task);
  }
  const order = ["blocked", "in_progress", "todo", "backlog", "done", "cancelled"];
  const rows = [...choices];
  if (group === "status") rows.sort((a, b) => order.indexOf(a.value) - order.indexOf(b.value));
  const result = rows
    .map((item) => ({ ...item, tasks: groups.get(item.value) ?? [] }))
    .filter((row) => row.tasks.length || empty);
  const known = new Set(rows.map((row) => row.value));
  const ungrouped = tasks.filter((t) => !known.has(taskValue(t, group)));
  if (ungrouped.length) result.push({ value: "", label: "Unspecified", tasks: ungrouped });
  return result;
}
