import { addDays, isOpen, osloDate } from "../ProjectManagement/model";
import { TASK_STATUSES, TASK_TYPES, type ProjectWorkspace, type Task } from "../ProjectManagement/types";
export function projectTaskView(params: URLSearchParams, filterByType = false) {
  const taskType = filterByType ? TASK_TYPES.find(type => type === params.get("type")) : undefined;
  const status = params.get("status") ?? "all";
  return {
    view: params.get("view") === "board" ? "board" : "list",
    taskType: taskType ?? "all",
    status:
      status === "all" || TASK_STATUSES.includes(status as Task["status"])
        ? status
        : "all",
    project: params.get("project") ?? "all",
    team: params.get("team") ?? "all",
    deadline: params.get("deadline") ?? "all",
    assignee: params.get("assignee") ?? "all",
    priority: params.get("priority") ?? "all",
    sort: params.get("sort") ?? "deadline",
    completed: params.get("completed") !== "hide",
    group: params.get("group") === "none" ? "none" : "status",
  };
}
export type ProjectTaskView = ReturnType<typeof projectTaskView>;
export function visibleProjectTasks(
  tasks: Task[],
  options: ProjectTaskView,
  search: string,
  kind: Task["kind"] = "task",
  moduleWork?: ProjectWorkspace,
  today = osloDate(),
) {
  const team = moduleWork?.departments.find(item => item.id === options.team);
  const projectIds = moduleWork && new Set(moduleWork.projects
    .filter(project => (options.project === "all" || project.id === options.project) &&
      (options.team === "all" || (team && project.departments.includes(team.name))))
    .map(project => project.id));
  const end = addDays(today, 6);
  function inScope(task: Task) {
    if (!projectIds) return true;
    if (!task.projectId || !projectIds.has(task.projectId)) return false;
    if (options.deadline === "none") return !task.deadline;
    if (options.deadline === "overdue") return isOpen(task) && !!task.deadline && task.deadline < today;
    if (options.deadline === "week") return !!task.deadline && task.deadline >= today && task.deadline <= end;
    return true;
  }
  const priorities = ["urgent", "high", "normal", "low", "none"];
  return tasks
    .filter(
      (task) =>
        task.kind === kind && inScope(task) &&
        (options.taskType === "all" || (kind === "task" && !task.followUpDealId && (task.taskType ?? "general") === options.taskType)) &&
        (options.status === "all" || task.status === options.status) &&
        (options.priority === "all" || task.priority === options.priority) &&
        (options.assignee === "all" ||
          (options.assignee === "none"
            ? !task.assigneeIds.length
            : task.assigneeIds.includes(options.assignee))) &&
        (options.completed || task.status !== "done") &&
        `${task.title} ${task.description} ${task.partnerName}`
          .toLowerCase()
          .includes(search.toLowerCase()),
    )
    .sort(
      (a, b) =>
        (options.sort === "title"
          ? a.title.localeCompare(b.title)
          : options.sort === "priority"
            ? priorities.indexOf(a.priority) - priorities.indexOf(b.priority)
            : options.sort === "created"
              ? b.createdAt.localeCompare(a.createdAt)
              : (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999")) ||
        a.title.localeCompare(b.title) ||
        a.id.localeCompare(b.id),
    );
}
