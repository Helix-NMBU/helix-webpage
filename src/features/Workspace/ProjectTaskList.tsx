import { useSearchParams } from "react-router-dom";
import { EmptyIllustration } from "../MemberPlatform/EmptyIllustration";
import { BoardAssignees, TaskBoard, MilestonePill, type SaveBoardAssignees, type SaveTaskProperties } from "../ProjectManagement/TaskBoard";
import { canManageTask } from "../ProjectManagement/permissions";
import { ProjectTaskViewMenu } from "./ProjectTaskViewMenu";
import { projectTaskView, visibleProjectTasks } from "./project-task-view";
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
  tasks,
  allTasks,
  milestones,
  selectedMilestone,
  workspace,
  busy,
  canCreate,
  filterLabel,
  onClear,
  onOpen,
  onStatusChange,
  onSaveAssignees,
  onSaveProperties,
  onCreate,
  heading,
  filterLabelText = "Milestone:",
}: {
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
  const [params, setParams] = useSearchParams();
  const search = params.get("search") ?? "";
  const groups = useListGroups();
  const options = projectTaskView(params);
  const board = options.view === "board";
  const visible = visibleProjectTasks(tasks, options, search);
  function change(key: string, value: string) {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete("cancelled");
        next.set(key, value);
        return next;
      },
      { replace: true },
    );
  }
  function setSearch(value: string) {
    setParams(current => {
      const next = new URLSearchParams(current);
      if (value) next.set("search", value);
      else next.delete("search");
      return next;
    }, { replace: true });
  }
  function resetFilters() {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const key of [
          "status",
          "priority",
          "assignee",
          "completed",
          "cancelled",
          "sort",
          "group",
          "search",
          "collapsed",
        ])
          next.delete(key);
        return next;
      },
      { replace: true },
    );
  }
  function clearAll() {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const key of [
          "milestone",
          "status",
          "priority",
          "assignee",
          "completed",
          "cancelled",
          "sort",
          "search",
          "collapsed",
        ])
          next.delete(key);
        return next;
      },
      { replace: true },
    );
  }
  const hidden = allTasks.length - visible.length;
  return (
    <section
      aria-label="Project tasks"
      className={
        board
          ? "flex h-full min-h-0 min-w-0 flex-col gap-4"
          : "min-w-0 space-y-4"
      }
    >
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-medium">
          {heading ?? "Tasks"}{" "}
          <span className="ml-1 text-sm text-muted-foreground">
            {allTasks.length}
          </span>
        </h2>
        <div className="flex items-center gap-2">
          <ProjectTaskViewMenu
            workspace={workspace}
            options={options}
            onChange={change}
            onReset={resetFilters}
          />
          {canCreate && (
            <Button
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={e => onCreate("todo", e.currentTarget)}
            >
              New task
            </Button>
          )}
        </div>
      </div>
      <Input
        aria-label="Search project tasks"
        placeholder="Search tasks…"
        className="h-8 max-w-sm shrink-0"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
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
          onCreate={canCreate ? onCreate : undefined}
          tasks={visible}
          workspace={workspace}
          busy={busy}
          columns={["priority", "milestone", "assignee", "deadline"]}
          onOpen={onOpen}
          onStatusChange={onStatusChange}
          onSaveAssignees={onSaveAssignees}
          onSaveProperties={onSaveProperties}
        />
      ) : (
        <div className="space-y-5">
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
                  status ? `${STATUS_LABELS[status]} tasks` : "All tasks"
                }
              >
                {status && (
                  <ListGroup id={status} groups={groups} count={group.length === total ? total : `${group.length} / ${total}`}>
                    <TaskStatusIcon status={status} />
                    {STATUS_LABELS[status]}
                  </ListGroup>
                )}
                {open && (
                  <ul>
                    {group.map((task) => {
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
                          <div className="min-w-0 flex-1">
                            <button
                              type="button"
                              className="block w-full text-left text-sm leading-5 hover:underline"
                              onClick={() => onOpen(task)}
                            >
                              {task.title}
                            </button>
                            {task.status === "blocked" &&
                              task.blockedReason && (
                                <p className="mt-1 text-xs text-muted-foreground">
                                  {task.blockedReason}
                                </p>
                              )}
                          </div>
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
        </div>
      )}
      {!visible.length && options.view !== "board" && (
        <Empty className="min-h-48 border">
          {!milestones.length && !allTasks.length && <EmptyIllustration kind="diamond" />}
          <EmptyHeader>
            <EmptyTitle>
              {allTasks.length ? "No matching tasks" : "No tasks yet"}
            </EmptyTitle>
            <EmptyDescription>
              {allTasks.length
                ? "Choose another milestone or clear the filters."
                : "Tasks added to this project’s milestones will appear here."}
            </EmptyDescription>
          </EmptyHeader>
          {(filterLabel || search) && (
            <Button variant="outline" size="sm" onClick={clearAll}>
              Clear filters
            </Button>
          )}
        </Empty>
      )}
      {hidden > 0 && (
        <div className="flex shrink-0 flex-wrap items-center justify-center gap-3 py-4 text-xs text-muted-foreground">
          <span>
            {hidden} task
            {hidden === 1 ? "" : "s"} hidden by filters
          </span>
          <Button variant="ghost" size="sm" onClick={clearAll}>
            Clear filters
          </Button>
        </div>
      )}
    </section>
  );
}
