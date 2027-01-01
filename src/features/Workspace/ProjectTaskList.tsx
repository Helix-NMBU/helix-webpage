import type { ReactNode } from "react";
import type { TaskScope } from "../ProjectManagement/task-scopes";
import { DirectoryHeader } from "../MemberPlatform/DirectoryHeader";
import { useRecordOpener } from "../Workspace/ProjectLink";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { TaskTypeLabel } from "../ProjectManagement/TaskFields";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { EmptyIllustration } from "../MemberPlatform/EmptyIllustration";
import { BoardAssignees, TaskBoard, MilestonePill, type SaveBoardAssignees, type SaveTaskProperties } from "../ProjectManagement/TaskBoard";
import { canManageTask } from "../ProjectManagement/permissions";
import { taskLayouts, ViewSwitch } from "../MemberPlatform/ViewSwitch";
import { ProjectTaskViewMenu } from "./ProjectTaskViewMenu";
import { projectTaskView, visibleProjectTasks } from "./project-task-view";
import { InlineTaskDrafts } from "../ProjectManagement/InlineTaskDrafts";
import { ListGroup, useListGroups } from "../ProjectManagement/ListGroup";
import { Button } from "@libs/components/ui/button";
import {
  TaskStatusControl,
  TaskStatusIcon,
  type SaveTaskStatus,
} from "../ProjectManagement/TaskStatus";
import { Input } from "@libs/components/ui/input";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@libs/components/ui/empty";
import {
  MilestoneDateControl,
  MilestonePriorityControl,
  PriorityIndicator,
  TargetDate,
} from "../ProjectManagement/MilestoneTableControls";
import {
  STATUS_LABELS,
  TASK_STATUSES,
  type ProjectWorkspace,
  type Task,
} from "../ProjectManagement/types";
export function ProjectTaskList({
  moduleKey,
  renderReference,
  tasks,
  allTasks,
  milestones,
  selectedMilestone,
  workspace,
  busy,
  canCreate,
  filterLabel,
  onClear,
  onOpen: openRecord,
  onStatusChange,
  onSaveAssignees,
  onSaveProperties,
  onCreate,
  heading,
  filterLabelText = "Milestone:",
}: {
  moduleKey?: TaskScope;
  renderReference?: (task: Task) => ReactNode;
  tasks: Task[];
  allTasks: Task[];
  milestones: Task[];
  selectedMilestone: string | null;
  workspace: ProjectWorkspace;
  busy: boolean;
  canCreate: boolean;
  filterLabel: string | null;
  onClear: () => void;
  onOpen: (task: Task) => void;
  onStatusChange: SaveTaskStatus;
  onSaveAssignees?: SaveBoardAssignees;
  onSaveProperties?: SaveTaskProperties;
  onCreate: (status: Task["status"], opener: HTMLButtonElement) => void;
  heading?: string;
  filterLabelText?: string;
}) {
  const [params] = useSearchParams();
  const { t } = useMemberLanguage();
  const location = useLocation();
  const navigate = useNavigate();
  const search = params.get("search") ?? "";
  const groups = useListGroups();
  const { region, onOpen } = useRecordOpener(workspace, openRecord);
  const filterByType = moduleKey === "production";
  const options = projectTaskView(params, filterByType);
  const visible = visibleProjectTasks(tasks, options, search, "task", moduleKey ? workspace : undefined);
  function update(next: URLSearchParams) {
    navigate({ pathname: location.pathname, search: next.toString(), hash: location.hash }, { replace: true, state: location.state });
  }
  function change(key: string, value: string) {
    // BrowserRouter updates the URL before React renders the previous filter change.
    const next = new URLSearchParams(window.location.search);
    next.delete("cancelled");
    if (value) next.set(key, value);
    else next.delete(key);
    update(next);
  }
  function resetFilters(clearMilestone = false) {
    const next = new URLSearchParams(window.location.search);
    const keys = ["status", "priority", "assignee", "completed", "cancelled", "sort", "search", "collapsed"];
    if (filterByType) keys.push("type");
    if (moduleKey) keys.push("project", "team", "deadline");
    if (clearMilestone) keys.push("milestone");
    else keys.push("group");
    for (const key of keys) next.delete(key);
    update(next);
  }
  function clearAll() { resetFilters(true); }
  const recovery = { tasks: allTasks, clearFilters: clearAll };
  const hidden = allTasks.length - visible.length;
  const actions = (
    <div className="ml-auto flex items-center gap-2">
      <ViewSwitch
        label="Task layout"
        options={taskLayouts}
        value={options.view}
        onChange={(value) => change("view", value)}
      />
      <ProjectTaskViewMenu
        workspace={workspace}
        moduleFilters={!!moduleKey}
        filterByType={filterByType}
        options={options}
        onChange={change}
        onReset={() => resetFilters()}
      />
      {canCreate && (
        <Button
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={e => onCreate("todo", e.currentTarget)}
        >
          {t("New task")}
        </Button>
      )}
    </div>
  );
  return (
    <section
      ref={region}
      tabIndex={-1}
      aria-label={moduleKey ? heading : t("Project tasks")}
      className="flex h-full min-h-0 min-w-0 flex-col gap-4"
    >
      {moduleKey ? (
        <DirectoryHeader className="-mx-4 -mt-4" title={heading ?? t("Tasks")} count={allTasks.length}>
          {actions}
        </DirectoryHeader>
      ) : (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
          <h2 className={heading ? "sr-only" : "text-xl font-medium"}>
            {heading ?? t("Tasks")}{" "}
            <span className="ml-1 text-sm text-muted-foreground">{allTasks.length}</span>
          </h2>
          {actions}
        </div>
      )}
      <Input
        aria-label={t("Search project tasks")}
        placeholder={t("Search tasks…")}
        className="h-8 max-w-sm shrink-0"
        value={search}
        onChange={(event) => change("search", event.target.value)}
      />
      {filterLabel && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">{filterLabelText}</span>
          <span>{filterLabel}</span>
          <Button variant="ghost" size="sm" onClick={onClear}>
            Clear milestone filter
          </Button>
        </div>
      )}
      {options.view === "board" ? (
        <TaskBoard
          recovery={recovery}
          onCreate={canCreate ? onCreate : undefined}
          renderReference={renderReference}
          tasks={visible}
          workspace={workspace}
          busy={busy}
          columns={moduleKey ? ["project", "priority", "milestone", "assignee", "deadline"] : ["priority", "milestone", "assignee", "deadline"]}
          onOpen={onOpen}
          onStatusChange={onStatusChange}
          onSaveAssignees={onSaveAssignees}
          onSaveProperties={onSaveProperties}
        />
      ) : (
        <div className="min-h-0 space-y-5 overflow-y-auto">
          <InlineTaskDrafts recovery={recovery} workspace={workspace} canAssign={!!onSaveAssignees}
            tasks={options.group === "none" ? visible : visible.filter(task => groups.isOpen(task.status))}>
          {(options.group === "none" ? [null] : TASK_STATUSES).map((status) => {
            const group = status
              ? visible.filter((task) => task.status === status)
              : visible;
            if (!group.length) return null;
            const open = !status || groups.isOpen(status);
            const total = allTasks.filter(
              (task) => task.status === status,
            ).length;
            return (
              <section
                key={status ?? "all"}
                aria-label={
                  status ? t("{status} tasks", { status: t(STATUS_LABELS[status]) }) : t("All tasks")
                }
              >
                {status && (
                  <ListGroup id={status} groups={groups} count={group.length === total ? total : `${group.length} / ${total}`}>
                    <TaskStatusIcon status={status} />
                    {t(STATUS_LABELS[status])}
                  </ListGroup>
                )}
                {open && (
                  <ul>
                    {group.map((task) => {
                      const reference = renderReference?.(task);
                      const milestone = workspace.tasks.find(item => item.kind === "milestone" && item.id === task.milestoneId && item.projectId === task.projectId);
                      return (
                        <li
                          key={task.id}
                          className={`flex flex-wrap items-center gap-2 px-3 py-1 ${task.status === "done" || task.status === "cancelled" ? "text-muted-foreground" : ""}`}
                        >
                          {onSaveProperties && canManageTask(task, workspace) ? <MilestonePriorityControl task={task} busy={busy} onSave={onSaveProperties} /> : <PriorityIndicator priority={task.priority} />}
                          <TaskStatusControl
                            task={task}
                            workspace={workspace}
                            busy={busy}
                            onSave={onStatusChange}
                          />
                          <div className={reference ? "min-w-0 flex-[1_1_15rem]" : "min-w-0 flex-1"}>
                            <button
                              type="button"
                              data-record-open={task.id}
                              className="block w-full rounded text-left text-sm leading-5 hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                              onClick={() => onOpen(task)}
                            >
                              {task.title}
                            </button>
                            {moduleKey && <p className="truncate text-xs text-muted-foreground">{workspace.projects.find(project => project.id === task.projectId)?.name}</p>}
                            {reference}
                            {task.status === "blocked" &&
                              task.blockedReason && (
                                <p className="mt-1 text-xs text-muted-foreground">
                                  {task.blockedReason}
                                </p>
                              )}
                          </div>
                          <TaskTypeLabel task={task} />
                          {!selectedMilestone && milestone && task.projectId && <MilestonePill milestone={milestone} projectId={task.projectId} />}
                          <span className="shrink-0">
                            <BoardAssignees task={task} workspace={workspace} busy={busy} onSave={onSaveAssignees} onOpen={onOpen} />
                          </span>
                          <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">
                            {onSaveProperties && canManageTask(task, workspace) ? <MilestoneDateControl task={task} busy={busy} onSave={onSaveProperties} /> : <TargetDate deadline={task.deadline} />}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            );
          })}
          </InlineTaskDrafts>
        </div>
      )}
      {!visible.length && options.view !== "board" && (
        <Empty className="min-h-48 border">
          {!milestones.length && !allTasks.length && <EmptyIllustration kind="diamond" />}
          <EmptyHeader>
            <EmptyTitle>
              {t(allTasks.length ? "No matching tasks" : moduleKey === "deliverables" ? "No deliverables yet" : "No tasks yet")}
            </EmptyTitle>
            <EmptyDescription>
              {moduleKey
                ? t(allTasks.length ? "Try another filter or clear the filters."
                  : moduleKey === "deliverables" ? "Deliverables from won deals you can access will appear here."
                  : "Tasks from projects in this module will appear here.")
                : allTasks.length ? "Choose another milestone or clear the filters."
                : "Tasks added to this project’s milestones will appear here."}
            </EmptyDescription>
          </EmptyHeader>
          {!moduleKey && (filterLabel || search) && (
            <Button variant="outline" size="sm" onClick={clearAll}>
              {t("Clear filters")}
            </Button>
          )}
        </Empty>
      )}
      {hidden > 0 && (
        <div className="flex shrink-0 flex-wrap items-center justify-center gap-3 py-4 text-xs text-muted-foreground">
          <span>
            {t(hidden === 1 ? "{count} task hidden by filters" : "{count} tasks hidden by filters", { count: hidden })}
          </span>
          <Button variant="ghost" size="sm" onClick={clearAll}>
            {t("Clear filters")}
          </Button>
        </div>
      )}
    </section>
  );
}
