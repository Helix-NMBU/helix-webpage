import { useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { IconChevronDown, IconCube, IconPlus, IconArrowDown, IconArrowUp } from "@tabler/icons-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@libs/components/ui/collapsible";
import { Button } from "@libs/components/ui/button";
import { Table, TableRow, TableCell, TableHead, TableHeader, TableBody } from "@libs/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@libs/components/ui/dropdown-menu";
import { EmptyIllustration } from "../MemberPlatform/EmptyIllustration";
import { AssigneeAvatars } from "../ProjectManagement/TaskAssignees";
import { TaskComposer } from "../ProjectManagement/TaskComposer";
import { canManageProject, canManageTask } from "../ProjectManagement/permissions";
import {
  TaskStatusControl,
  TaskStatusIcon,
  TaskStatusIndicator,
  type SaveTaskStatus,
} from "../ProjectManagement/TaskStatus";
import {
  TaskBoard,
  BoardAssignees,
  boardPropertyMutation,
  type SaveTaskProperties,
} from "../ProjectManagement/TaskBoard";
import {
  PriorityIndicator,
  MilestonePriorityControl,
  MilestoneDateControl,
  TargetDate,
} from "../ProjectManagement/MilestoneTableControls";
import { ProgressRing } from "../ProjectManagement/ProgressRing";
import {
  CATEGORY_LABELS,
  type Project,
  type Task,
  type ProjectWorkspace,
  type ProjectMutation,
  type TaskStatus,
} from "../ProjectManagement/types";
import { PERSONAL_TASK_COLUMNS } from "../ProjectManagement/personal-task-view";
import type { WorkspaceDirectory, WorkspaceProject } from "./types";
import { taskGroups, priorityRank, type Fields } from "./profile-view";

function shortDate(value: string) {
  return new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
export function ProfileProjects({
  projects,
  columns,
  params,
  data,
  sort,
}: {
  projects: WorkspaceProject[];
  columns: string[];
  params: URLSearchParams;
  data: WorkspaceDirectory;
  sort: (name: string) => void;
}) {
  const key = params.get("sort") ?? "Name";
  const reverse = params.has("reverse");
  const rows = projects
    .filter(
      (p) =>
        (!params.get("priority") || (p.priority ?? "normal") === params.get("priority")) &&
        (!params.get("status") || (p.status ?? "todo") === params.get("status")) &&
        p.name.toLowerCase().includes((params.get("search") ?? "").toLowerCase()),
    )
    .sort((a, b) => {
      const value =
        key === "Priority"
          ? priorityRank(a.priority ?? "normal") - priorityRank(b.priority ?? "normal")
          : key === "Target date"
            ? (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999")
            : key === "Issues"
              ? b.total - a.total
              : key === "Status"
                ? (a.status ?? "todo").localeCompare(b.status ?? "todo")
                : a.name.localeCompare(b.name);
      return (value || a.name.localeCompare(b.name)) * (reverse ? -1 : 1);
    });
  if (!rows.length) return <EmptyWork projects />;
  return (
    <div className="overflow-auto">
      <Table
        aria-label="Member projects"
        className="text-[13px] [&_tr]:border-0 [&_th]:text-xs [&_th]:text-muted-foreground [&_td]:h-12"
      >
        <TableHeader>
          <TableRow>
            {["Name", ...columns].map((name) => (
              <TableHead
                key={name}
                className={name === "Name" ? "w-full pl-4" : ""}
                aria-sort={name === key ? (reverse ? "descending" : "ascending") : undefined}
              >
                {name === "Lead" ? (
                  name
                ) : (
                  <button
                    className="flex items-center gap-1 hover:text-foreground"
                    aria-label={"Order by " + name}
                    onClick={() => sort(name)}
                  >
                    {name}
                    {name === key && (reverse ? <IconArrowUp size={13} /> : <IconArrowDown size={13} />)}
                  </button>
                )}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((p) => (
            <TableRow key={p.id} className="relative">
              <TableCell className="pl-4">
                <Link
                  className="flex items-center gap-2 font-medium after:absolute after:inset-0"
                  to={"/projects/" + p.id}
                >
                  <IconCube size={15} />
                  {p.name}
                </Link>
              </TableCell>
              {columns.includes("Priority") && (
                <TableCell>
                  <PriorityIndicator priority={p.priority ?? "normal"} />
                </TableCell>
              )}
              {columns.includes("Lead") && (
                <TableCell>
                  <AssigneeAvatars
                    assignmentRole="lead"
                    assigneeIds={p.leadIds ?? []}
                    members={data.members}
                  />
                </TableCell>
              )}
              {columns.includes("Target date") && (
                <TableCell>{p.deadline ? <TargetDate deadline={p.deadline} /> : "—"}</TableCell>
              )}
              {columns.includes("Issues") && <TableCell>{p.total}</TableCell>}
              {columns.includes("Status") && (
                <TableCell>
                  <span className="inline-flex items-center gap-2">
                    <TaskStatusIndicator status={p.status ?? "todo"} showLabel={false} />
                    <ProgressRing
                      label={p.name}
                      total={p.total}
                      done={p.done}
                      percent={p.total ? Math.round((100 * p.done) / p.total) : 0}
                      showTotal={false}
                    />
                  </span>
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
function EmptyWork({ projects = false }: { projects?: boolean }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 pb-16 text-muted-foreground">
      <EmptyIllustration kind={projects ? "cube" : "diamond"} />
      <p>{projects ? "No matching projects" : "No matching issues"}</p>
    </div>
  );
}

export function ProfileIssues({
  workspace,
  tasks,
  params,
  fields,
  columns,
  busy,
  save,
  assignee,
}: {
  workspace: ProjectWorkspace;
  tasks: Task[];
  params: URLSearchParams;
  fields: Fields;
  columns: string[];
  busy: boolean;
  save: (mutation: ProjectMutation) => Promise<boolean>;
  assignee?: string;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.pathname + location.search;
  const opener = useRef<HTMLButtonElement | null>(null);
  const openingComposer = useRef(false);
  const [composer, setComposer] = useState<{
    project: Project;
    status: TaskStatus;
    priority: Task["priority"];
    milestoneId: string | null;
  }>();
  const status: SaveTaskStatus = (task, status, blockedReason) =>
    save({ action: "set_status", id: task.id, expectedRevision: task.revision, status, blockedReason });
  const properties: SaveTaskProperties = (task, changes) => save(boardPropertyMutation(task, changes));
  const open = (task: Task) => navigate("/tasks/" + task.id, { state: { from } });
  const actions = {
    workspace,
    busy,
    onOpen: open,
    onStatusChange: status,
    onSaveProperties: properties,
    onSaveAssignees: (task: Task, assigneeIds: string[]) => properties(task, { assigneeIds }),
  };
  const show = (column: string) => columns.includes(column);
  if (params.get("view") === "board") {
    if (!tasks.length) return <EmptyWork />;
    return (
      <TaskBoard
        {...actions}
        populatedFirst
        tasks={tasks}
        columns={PERSONAL_TASK_COLUMNS.filter(([, label]) => show(label)).map(([key]) => key)}
      />
    );
  }
  const manageable = workspace.projects.filter((p) => canManageProject(p, workspace));
  const group = params.get("group") ?? "status";
  const sub = params.get("subgroup") ?? "none";
  const entries = taskGroups(tasks, fields, group, params.has("empty"));
  if (!tasks.length && !entries.some((row) => row.label)) return <EmptyWork />;
  const projects = new Map(workspace.projects.map((p) => [p.id, p]));
  const milestones = new Map(fields.milestone.map((m) => [m.value, m.label]));
  function row(task: Task) {
    const project = task.projectId && projects.get(task.projectId);
    const editable = canManageTask(task, workspace) && task.milestoneId;
    return (
      <div
        key={task.id}
        className="profile-issue relative flex h-11 items-center gap-1.5 rounded-lg pr-3 pl-7 text-muted-foreground hover:bg-muted/60 focus-within:bg-muted/60"
      >
        {show("Priority") &&
          (editable ? (
            <MilestonePriorityControl task={task} busy={busy} compact onSave={properties} />
          ) : (
            <PriorityIndicator priority={task.priority} />
          ))}
        {show("ID") && (
          <span className="profile-code" title={task.id}>
            {task.id.slice(-6).toUpperCase()}
          </span>
        )}
        {show("Status") && (
          <TaskStatusControl task={task} workspace={workspace} busy={busy} onSave={status} />
        )}
        <Link
          title={task.title}
          className="min-w-0 flex-1 truncate font-medium text-foreground after:absolute after:inset-0"
          to={"/tasks/" + task.id}
          state={{ from }}
        >
          {task.title}
        </Link>
        {show("Labels") && (
          <span className="profile-tag profile-label">
            <span className="mr-1 inline-block size-2 rounded-full bg-[var(--chart-2)]" />
            {CATEGORY_LABELS[task.category]}
          </span>
        )}
        {show("Milestone") && task.milestoneId && (
          <span className="profile-tag">{milestones.get(task.milestoneId)}</span>
        )}
        {show("Project") && project && (
          <Link
            className="profile-tag relative z-10 hover:bg-accent"
            to={"/projects/" + project.id}
            title={project.name}
          >
            <IconCube className="mr-1 inline size-3.5" />
            {project.name}
          </Link>
        )}
        {show("Due date") &&
          task.deadline &&
          (editable ? (
            <MilestoneDateControl task={task} busy={busy} pill onSave={properties} />
          ) : (
            <TargetDate deadline={task.deadline} />
          ))}
        {show("Creator") && task.creatorId && (
          <AssigneeAvatars assigneeIds={[task.creatorId]} members={workspace.members} />
        )}
        {show("Assignee") && (
          <BoardAssignees
            task={task}
            workspace={workspace}
            busy={busy}
            onOpen={open}
            onSave={editable ? actions.onSaveAssignees : undefined}
          />
        )}
        {(["Created", "Updated"] as const).map((name) => {
          const date = name === "Created" ? task.createdAt : task.updatedAt;
          return (
            show(name) && (
              <time
                key={name}
                dateTime={date}
                title={name + " " + new Date(date).toLocaleString()}
                className="profile-date ml-1 text-xs"
              >
                {shortDate(date)}
              </time>
            )
          );
        })}
      </div>
    );
  }
  function section(entry: (typeof entries)[number], key: string, parent?: URLSearchParams): React.ReactNode {
    const context = new URLSearchParams(parent ?? params);
    if (entry.value) context.set(key, entry.value);
    const children =
      !parent && sub !== "none" && sub !== group
        ? taskGroups(entry.tasks, fields, sub).map((g) => section(g, sub, context))
        : entry.tasks.map(row);
    if (!entry.label) return children;
    const initial = fields.status.find((s) => s.value === context.get("status"))?.value ?? "todo";
    const priority = fields.priority.find((p) => p.value === context.get("priority"))?.value ?? "normal";
    const milestoneId = context.get("milestone");
    const targets = manageable.filter(
      (p) =>
        (!context.get("project") || p.id === context.get("project")) &&
        (!context.get("category") || p.category === context.get("category")) &&
        (!milestoneId ||
          workspace.tasks.some(
            (t) =>
              t.kind === "milestone" &&
              t.id === milestoneId &&
              t.projectId === p.id &&
              t.status !== "cancelled",
          )),
    );
    return (
      <Collapsible key={key + entry.value} defaultOpen className={parent ? "ml-4" : "mb-1"}>
        <div
          data-status={key === "status" ? entry.value : undefined}
          className="profile-group flex h-9 items-center rounded-lg bg-muted/70 pr-1"
        >
          <CollapsibleTrigger className="flex h-full min-w-0 flex-1 items-center gap-2 rounded-lg px-3 text-left font-medium [&[data-state=closed]>svg:first-child]:-rotate-90">
            <IconChevronDown className="size-3 text-muted-foreground" />
            {key === "status" && <TaskStatusIcon status={initial} />}
            <span className="truncate">{entry.label}</span>
            <span className="text-muted-foreground">{entry.tasks.length}</span>
          </CollapsibleTrigger>
          {targets.length > 0 && initial !== "cancelled" && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  disabled={busy}
                  aria-label={"Create new issue in " + entry.label}
                  onPointerDownCapture={(event) => {
                    opener.current = event.currentTarget;
                  }}
                  onFocus={(event) => {
                    opener.current = event.currentTarget;
                  }}
                >
                  <IconPlus />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                onCloseAutoFocus={(event) => {
                  if (openingComposer.current) event.preventDefault();
                  openingComposer.current = false;
                }}
              >
                {targets.map((project) => (
                  <DropdownMenuItem
                    key={project.id}
                    onSelect={() => {
                      openingComposer.current = true;
                      setComposer({ project, status: initial, priority, milestoneId });
                    }}
                  >
                    {project.name}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
        <CollapsibleContent>{children}</CollapsibleContent>
      </Collapsible>
    );
  }
  return (
    <div className="min-h-0 flex-1 overflow-auto pb-4">
      {entries.map((entry) => section(entry, group))}
      {composer && (
        <TaskComposer
          workspace={workspace}
          busy={busy}
          initialStatus={composer.status}
          initialPriority={composer.priority}
          initialMilestoneId={composer.milestoneId}
          initialAssigneeIds={assignee && workspace.members.some((m) => m.id === assignee) ? [assignee] : []}
          projectId={composer.project.id}
          category={composer.project.category}
          onSave={save}
          onClose={() => setComposer(undefined)}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            opener.current?.focus();
          }}
        />
      )}
    </div>
  );
}
