import { TaskTypeLabel } from "./TaskFields";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { MemberIconButton } from "../MemberPlatform/MemberIconButton";
import { useId, useRef, type ReactNode } from "react";
import { useTaskBoardMove } from "./useTaskBoardMove";
import { BlockedTaskDropDialog } from "./BlockedTaskDropDialog";
import { ProjectLink } from "../Workspace/ProjectLink";
import { IconCube, IconDiamonds, IconPlus, IconUserPlus } from "@tabler/icons-react";
import { Card, CardContent } from "@libs/components/ui/card";
import { BoardTransfer, BoardTransferCard, BoardTransferColumn } from "@libs/components/ui/board-transfer";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@libs/components/ui/select";
import { InlineTaskDrafts, type DraftRecovery } from "./InlineTaskDrafts";
import { taskControlKey } from "./useTaskRevisionReview";
import { AssigneeAvatars, TaskAssigneePicker } from "./TaskAssignees";
import { canManageTask } from "./permissions";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import {
  TaskStatusControl,
  TaskStatusIcon,
  type SaveTaskStatus,
} from "./TaskStatus";
import { MilestoneDateControl, MilestonePriorityControl, PriorityIndicator, TargetDate } from "./MilestoneTableControls";
import { ProgressRing } from "./ProgressRing";
import { milestoneProgress } from "./progress";
import { osloDate } from "./model";
import {
  STATUS_LABELS,
  TASK_STATUSES,
  TASK_WORKFLOW_STATUSES,
  type ProjectWorkspace,
  type ProjectMutation,
  type Task,
  type TaskInput,
} from "./types";
import type { PersonalTaskColumn } from "./personal-task-view";

export type SaveBoardAssignees = (task: Task, assigneeIds: string[]) => Promise<boolean>;
export type TaskPropertyChanges = Partial<Pick<TaskInput, "priority" | "assigneeIds" | "deadline" | "milestoneId">>;
export type SaveTaskProperties = (task: Task, changes: TaskPropertyChanges) => Promise<boolean>;
export function boardPropertyMutation(task: Task, changes: TaskPropertyChanges): ProjectMutation {
  if (task.kind === "milestone" && "milestoneId" in changes) throw new Error("A milestone cannot be assigned to another milestone.");
  return task.kind === "milestone"
    ? { action: "update_milestone", id: task.id, expectedRevision: task.revision, changes }
    : { action: "save_task", id: task.id, expectedRevision: task.revision, task: { ...task, ...changes } };
}

export function MilestonePill({ milestone, projectId }: { milestone: Task; projectId: string }) {
  const { t } = useMemberLanguage();
  return <ProjectLink draggable={false} to={`/projects/${projectId}?milestone=${encodeURIComponent(milestone.id)}`} title={milestone.title} aria-label={t("Open milestone {name}", { name: milestone.title })} className="relative z-10 inline-flex h-6 min-w-0 max-w-40 items-center gap-1.5 rounded-full border px-2 text-xs text-muted-foreground hover:bg-accent"><IconDiamonds aria-hidden="true" className="size-3.5 shrink-0 text-primary" /><span className="truncate">{milestone.title}</span></ProjectLink>;
}

export function TaskMilestoneControl({ task, workspace, busy, onSave, compact = false, property = false }: { task: Task; workspace: ProjectWorkspace; busy: boolean; onSave: SaveTaskProperties; compact?: boolean; property?: boolean }) {
  const { t } = useMemberLanguage();
  const milestones = workspace.tasks.filter(item => item.kind === "milestone" && item.projectId === task.projectId);
  return <Select value={task.milestoneId ?? "none"} disabled={busy} onValueChange={value => void onSave(task, { milestoneId: value })}>
    <SelectTrigger aria-label={t("Change milestone for {title}", { title: task.title })} className={compact ? "size-8 justify-center border-transparent bg-transparent p-0 shadow-none hover:bg-muted [&>svg:last-child]:hidden" : property ? "-mx-2 h-8 max-w-full gap-2 border-transparent bg-transparent px-2 shadow-none hover:bg-muted dark:bg-transparent dark:hover:bg-muted [&>svg:last-child]:opacity-0" : "h-7 max-w-40 gap-1 px-2 text-xs"}><IconDiamonds aria-hidden="true" fill={property && task.milestoneId ? "currentColor" : "none"} className={`size-3.5 shrink-0 ${property && task.milestoneId ? "text-primary" : ""}`} />{compact ? <span className="sr-only"><SelectValue placeholder={t("No milestone")} /></span> : <SelectValue placeholder={t("No milestone")} />}</SelectTrigger>
    <SelectContent position="popper" align="start">{!task.milestoneId && <SelectItem value="none" disabled>{t("No milestone")}</SelectItem>}{milestones.map(item => <SelectItem key={item.id} value={item.id}>{item.title}</SelectItem>)}</SelectContent>
  </Select>;
}
export function boardAssignmentMutation(task: Task, assigneeIds: string[]): ProjectMutation {
  return boardPropertyMutation(task, { assigneeIds });
}

export function BoardAssignees({ task, workspace, busy, onSave, onOpen }: { task: Task; workspace: ProjectWorkspace; busy: boolean; onSave?: SaveBoardAssignees; onOpen: (task: Task) => void }) {
  const { t } = useMemberLanguage();
  const notify = useNotify();
  if (!onSave || task.season !== workspace.season || !canManageTask(task, workspace)) return task.assigneeIds.length ? <AssigneeAvatars assigneeIds={task.assigneeIds} members={workspace.members} maxVisible={2} assignmentRole={task.kind === "milestone" ? "lead" : "assignee"} /> : <span role="img" aria-label={t(task.kind === "milestone" ? "No leads" : "Unassigned")} title={t(task.kind === "milestone" ? "No leads" : "Unassigned")} className="flex size-7 items-center justify-center rounded-full border border-dashed border-muted-foreground/50 text-muted-foreground"><IconUserPlus aria-hidden="true" className="size-4" /></span>;
  return <TaskAssigneePicker key={taskControlKey(task, workspace)} id={`board-assignees-${task.id}`}
    task={task} members={workspace.members} disabled={busy} compact
    triggerLabel={t(task.kind === "milestone" ? "Assign leads to {title}" : "Assign {title}", { title: task.title })}
    onCommit={ids => {
      if (task.kind === "task" && (!task.projectId || !task.milestoneId)) {
        notify(t("Organize this task first"), t("Choose a project and milestone before assigning this task."), { variant: "warning", href: null, action: { label: t("Open task"), onClick: () => onOpen(task) } });
        return Promise.resolve(false);
      }
      return onSave(task, ids);
    }} />;
}

export function TaskBoard({
  recovery,
  tasks,
  onCreate,
  kind = "task",
  renderReference,
  workspace,
  busy,
  columns,
  onOpen,
  onStatusChange,
  onSaveAssignees,
  onSaveProperties,
}: {
  recovery?: DraftRecovery;
  tasks: Task[];
  onCreate?: (status: Task["status"], opener: HTMLButtonElement) => void;
  kind?: Task["kind"];
  renderReference?: (task: Task) => ReactNode;
  workspace: ProjectWorkspace;
  busy: boolean;
  columns: readonly PersonalTaskColumn[];
  onOpen: (task: Task) => void;
  onStatusChange: SaveTaskStatus;
  onSaveAssignees?: SaveBoardAssignees;
  onSaveProperties?: SaveTaskProperties;
}) {
  const { t, language } = useMemberLanguage();
  const board = useRef<HTMLDivElement>(null);
  const titles = useRef(new Map<string, HTMLButtonElement>());
  const records = tasks.filter((task) => task.kind === kind);
  const tasksById = new Map(records.map(task => [task.id, task]));
  const movement = useTaskBoardMove(tasksById, workspace, busy, onStatusChange, recovery?.tasks);
  const statuses = TASK_STATUSES.filter(
    (status) => status !== "cancelled" || records.some((task) => task.status === status),
  );
  const groups = statuses.map(status => [status, records.filter(task => task.status === status)] as const);
  const lists = Object.fromEntries(groups.map(([status, group]) => [status, group.map(task => task.id)]));
  const instructionsId = useId();
  const projects = new Map(
    workspace.projects.map((project) => [project.id, project]),
  );
  const milestones = new Map(
    workspace.tasks
      .filter((task) => task.kind === "milestone")
      .map((task) => [task.id, task]),
  );
  const noun = kind === "milestone" ? "milestone" : "task";
  const today = osloDate();
  const show = (property: PersonalTaskColumn) => columns.includes(property);
  return (
    <InlineTaskDrafts recovery={recovery} workspace={workspace} tasks={records} canAssign={show("assignee") && !!onSaveAssignees}>
      <p id={instructionsId} className="sr-only">
        {t(`Drag ${noun}s between columns or use the status menu. Moving to Blocked requires a reason.`)} {t("To move a focused card, press Space, then Left or Right, then Space again.")}
      </p>
      <BoardTransfer
        ref={board}
        lists={lists}
        canMove={(id) => {
          const task = tasksById.get(id);
          return !!task && movement.canMove(task);
        }}
        accepts={(column) => TASK_WORKFLOW_STATUSES.some(status => status === column)}
        columnLabel={(column) => {
          const status = statuses.find(value => value === column);
          return status ? t(STATUS_LABELS[status]) : column;
        }}
        // The shared live region can outlive a revoked card. Keep titles on the card itself.
        announcement={({ type, list, position, total }) => {
          if (type === "drop") return t("Move requested to {list}.", { list });
          if (type === "cancel") return t("Move cancelled. Back in {list}.", { list });
          return t(type === "grab" ? "Picked up card in {list}, position {position} of {total}." : "{list}, position {position} of {total}.",
            { list, position, total });
        }}
        onMove={(id, column) => {
          const task = tasksById.get(id);
          const status = TASK_WORKFLOW_STATUSES.find(value => value === column);
          if (task && status) movement.move(task, status);
        }}
        aria-describedby={instructionsId}
        aria-busy={busy || movement.pending}
        role="region"
        aria-label={t(kind === "milestone" ? "Milestone board" : "Task board")}
        tabIndex={0}
        className="flex min-h-0 min-w-0 flex-1 gap-3 overflow-x-auto overscroll-x-contain pb-3"
      >
        {groups.map(([status, group]) => {
          return (
            <BoardTransferColumn
              key={status}
              value={status}
              aria-label={t("{status} column", { status: t(STATUS_LABELS[status]) })}
              className="flex w-[22rem] flex-none flex-col rounded-xl bg-muted/60 p-2 transition-colors dark:bg-black/20 data-over:bg-accent data-over:ring-2 data-over:ring-inset data-over:ring-primary dark:data-over:bg-accent"
            >
              <h3 className="flex shrink-0 items-center gap-2 px-2 py-3 text-sm font-medium">
                <TaskStatusIcon status={status} />
                {t(STATUS_LABELS[status])}
                <span
                  className="text-xs tabular-nums text-muted-foreground"
                  aria-label={t(`{count} ${noun}${group.length === 1 ? "" : "s"}`, { count: group.length })}
                >
                  {group.length}
                </span>
                {onCreate && status !== "cancelled" && <MemberIconButton icon={IconPlus} label="Create task in {group}"
                  values={{ group: t(STATUS_LABELS[status]) }} className="ml-auto" disabled={busy}
                  onClick={event => onCreate(status, event.currentTarget)} />}
              </h3>
              <div
                tabIndex={0}
                role="region"
                aria-label={t("{status} cards", { status: t(STATUS_LABELS[status]) })}
                className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-y-contain px-0.5 py-1"
              >
                {group.map((task) => {
                  const project = projects.get(task.projectId ?? "");
                  const candidate = milestones.get(task.milestoneId ?? "");
                  const milestone =
                    candidate?.projectId === task.projectId
                      ? candidate
                      : undefined;
                  const closed =
                    task.status === "done" || task.status === "cancelled";
                  const overdue =
                    !closed && task.deadline && task.deadline < today;
                  return (
                    <BoardTransferCard
                      key={task.id}
                      value={task.id}
                      movable={movement.canMove(task)}
                      render={<Card />}
                      data-slot="card"
                      className="relative min-h-32 shrink-0 gap-0 bg-card py-2.5 transition-colors hover:border-muted-foreground/40 dark:bg-card dark:ring-foreground/5 dark:hover:ring-foreground/35 data-movable:touch-pan-y data-movable:cursor-grab data-movable:active:cursor-grabbing data-dragging:opacity-50 focus-visible:outline-2 focus-visible:outline-ring"
                      role="article"
                      aria-label={task.title}
                    >
                      <CardContent className="flex h-full min-w-0 flex-col gap-2 px-3">
                        <div className="flex min-w-0 shrink-0 items-start gap-1.5">
                          <div className="relative z-10 -ml-1 -mt-1">
                            <TaskStatusControl
                              key={task.followUpDealId ? task.revision : undefined}
                              task={task}
                              workspace={workspace}
                              busy={busy || movement.locked}
                              onSave={onStatusChange}
                            />
                          </div>
                          <button
                            type="button"
                            title={task.title}
                            ref={node => { if (node) titles.current.set(task.id, node); else titles.current.delete(task.id); }}
                            data-record-open={task.id}
                            data-board-drag-handle
                            className="touch-pan-y min-w-0 flex-1 text-left text-sm font-medium leading-5 after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
                            onClick={() => onOpen(task)}
                          >
                            <span className="line-clamp-2 [overflow-wrap:anywhere]">
                              {task.title}
                            </span>
                          </button>
                          {show("assignee") && (
                            <span className="relative z-10 shrink-0">
                              <BoardAssignees task={task} workspace={workspace} busy={busy || movement.locked} onSave={onSaveAssignees} onOpen={onOpen} />
                            </span>
                          )}
                        </div>
                        <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                          <TaskTypeLabel task={task} />
                          {show("priority") && (
                            <span className="relative z-10 inline-flex shrink-0 items-center">
                              {onSaveProperties && canManageTask(task, workspace) ? <MilestonePriorityControl task={task} busy={busy || movement.locked} onSave={onSaveProperties} compact /> : <PriorityIndicator priority={task.priority} />}
                            </span>
                          )}
                          {show("deadline") && <span className={`relative z-10 ${overdue ? "text-[oklch(0.577_0.245_27.325)] dark:text-[#D18A8A]" : "text-muted-foreground"}`}>{onSaveProperties && canManageTask(task, workspace) ? <MilestoneDateControl task={task} busy={busy || movement.locked} onSave={onSaveProperties} pill /> : <span className="inline-flex h-6 items-center rounded-full border px-2">{task.deadline ? <TargetDate deadline={task.deadline} /> : t("No target date")}</span>}</span>}
                          {show("project") && task.followUpDealId && <span className="inline-flex h-6 items-center rounded-full border px-2">{t("Pipeline")}</span>}
                          {kind === "task" && show("project") && project && <ProjectLink draggable={false} to={`/projects/${project.id}`} title={project.name} aria-label={t("Open project {name}", { name: project.name })} className="relative z-10 inline-flex h-6 min-w-0 max-w-44 items-center gap-1.5 rounded-full border px-2 hover:bg-accent"><IconCube aria-hidden="true" className="size-3.5 shrink-0 text-primary" /><span className="truncate">{project.name}</span></ProjectLink>}
                          {kind === "task" && show("milestone") && milestone && project && <MilestonePill milestone={milestone} projectId={project.id} />}
                          {kind === "milestone" && (
                            <span className="inline-flex h-6 shrink-0 items-center rounded-full border px-2">
                              <ProgressRing
                                {...milestoneProgress(
                                  workspace.tasks.filter(
                                    (item) => item.projectId === task.projectId,
                                  ),
                                  task.id,
                                )}
                                label={task.title}
                                valueFormat="count"
                              />
                            </span>
                          )}
                          {show("partner") && task.partnerName && (
                            <button
                              type="button"
                              onClick={() => onOpen(task)}
                              className="relative z-10 h-6 min-w-0 max-w-40 flex-1 truncate rounded-full border px-2 text-left leading-[22px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              title={task.partnerName}
                            >
                              {task.partnerName}
                            </button>
                          )}
                        </div>
                        {renderReference?.(task)}
                        {task.createdAt && <p className="text-xs text-muted-foreground"><time dateTime={task.createdAt}>{t("Created")} {new Intl.DateTimeFormat(language === "nb" ? "nb-NO" : "en-GB", { day: "numeric", month: "short", timeZone: "Europe/Oslo" }).format(new Date(task.createdAt))}</time></p>}
                      </CardContent>
                    </BoardTransferCard>
                  );
                })}
                {!group.length && (
                  <p className="px-2 py-4 text-xs text-muted-foreground">
                    {t(`No ${noun}s`)}
                  </p>
                )}
              </div>
            </BoardTransferColumn>
          );
        })}
      </BoardTransfer>
      {movement.blockedTask && (
        <BlockedTaskDropDialog
          key={movement.blockedTask.id}
          task={movement.blockedTask}
          busy={busy || movement.pending}
          onClose={movement.closeBlocked}
          onRestoreFocus={id => {
            const title = titles.current.get(id);
            (title?.closest<HTMLElement>('[role="article"][tabindex]') ?? title ?? board.current)?.focus();
          }}
          onSave={movement.saveBlocked}
        />
      )}
    </InlineTaskDrafts>
  );
}
