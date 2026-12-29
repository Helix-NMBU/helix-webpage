import { useRecordOpener, ProjectLink } from "../Workspace/ProjectLink";
import { useDealFollowUps } from "./useDealFollowUps";
import { TaskTypeLabel } from "./TaskFields";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { ListGroup, useListGroups } from "./ListGroup";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { IconCube, IconRefresh } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@libs/components/ui/table";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@libs/components/ui/empty";
import { Badge } from "@libs/components/ui/badge";
import { TaskStatusControl, type SaveTaskStatus } from "./TaskStatus";
import { PriorityIndicator } from "./MilestoneTableControls";
import { InlineTaskDrafts } from "./InlineTaskDrafts";
import { BoardAssignees, TaskBoard, MilestonePill, type SaveBoardAssignees, type SaveTaskProperties } from "./TaskBoard";
import { TaskComposer } from "./TaskComposer";
import { canManageProject, canManageTask } from "./permissions";
import { MilestoneDateControl, MilestonePriorityControl } from "./MilestoneTableControls";
import { taskLayouts, ViewSwitch } from "../MemberPlatform/ViewSwitch";
import { PersonalTaskViewMenu } from "./PersonalTaskViewMenu";
import {
  assignedTasks,
  personalTaskGroups,
  personalTaskView,
} from "./personal-task-view";
import { type ProjectMutation, type ProjectWorkspace, type Task } from "./types";
import { osloDate } from "./model";
import { projectDateLabel } from "./ProjectIndicators";

export function PersonalTasks({
  workspace: projectWorkspace,
  busy,
  loading,
  onRefresh,
  onCreate,
  onOpen: openRecord,
  onStatusChange: saveProjectStatus,
  onSaveAssignees,
  onSaveProperties,
}: {
  workspace: ProjectWorkspace;
  busy: boolean;
  loading: boolean;
  onRefresh: () => void;
  onCreate: (mutation: ProjectMutation) => Promise<boolean>;
  onOpen: (task: Task) => void;
  onStatusChange: SaveTaskStatus;
  onSaveAssignees: SaveBoardAssignees;
  onSaveProperties: SaveTaskProperties;
}) {
  const [params, setParams] = useSearchParams();
  // Each click must see the preceding change even before the router renders it.
  const latestParams = useRef(params);
  useLayoutEffect(() => { latestParams.current = params; }, [params]);
  function replaceParams(next: URLSearchParams) {
    latestParams.current = next;
    setParams(next, { replace: true });
  }
  const { t, language } = useMemberLanguage();
  const followUps = useDealFollowUps(projectWorkspace);
  const onStatusChange: SaveTaskStatus = (task, status, reason) => {
    if (!task.followUpDealId) return saveProjectStatus(task, status, reason);
    return status === "done" ? followUps.complete(task) : Promise.resolve(false);
  };
  const workspace = { ...projectWorkspace, tasks: [...projectWorkspace.tasks, ...followUps.tasks] };
  const navigate = useNavigate();
  const { region, onOpen } = useRecordOpener(workspace, (task: Task) => {
    if (task.followUpDealId) navigate("/sponsor-pipeline?deal=" + encodeURIComponent(task.followUpDealId));
    else openRecord(task);
  }, followUps.loading);
  const options = personalTaskView(params);
  const [creating, setCreating] = useState<Task["status"]>();
  const boardOpener = useRef<HTMLButtonElement | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const manageable = workspace.projects.filter(project => canManageProject(project, workspace));
  const selected = manageable.find(project => project.id === options.project);
  const today = osloDate();
  const assigned = assignedTasks(workspace);
  const disclosure = useListGroups();
  const recovery = {
    tasks: assigned,
    clearFilters() {
      const next = new URLSearchParams(latestParams.current);
      for (const key of ["status", "area", "project", "milestone", "completed", "collapsed"]) next.delete(key);
      replaceParams(next);
    },
  };
  const groups = personalTaskGroups(
    workspace,
    options.view === "board" ? { ...options, group: "status" } : options,
    today,
  );
  const projects = new Map(
    workspace.projects.map((project) => [project.id, project]),
  );
  const milestones = new Map(
    workspace.tasks
      .filter((task) => task.kind === "milestone")
      .map((task) => [task.id, task]),
  );
  const location = useLocation();
  useEffect(() => {
    const next = new URLSearchParams(location.search);
    for (const [name, records] of [["project", projects], ["milestone", milestones]] as const) {
      const value = next.get(name);
      if (value && value !== "all" && value !== "none" && !records.has(value)) next.delete(name);
    }
    if (next.has("collapsed") && ["project", "milestone"].includes(options.group)) {
      const records = options.group === "project" ? projects : milestones;
      const groups = next.get("collapsed")!.split(",").filter(id => id === "none" || records.has(id));
      if (groups.length) next.set("collapsed", groups.join(","));
      else next.delete("collapsed");
    }
    if (next.toString() !== params.toString()) {
      navigate({ pathname: location.pathname, search: next.toString(), hash: location.hash }, { replace: true, state: location.state });
    }
  }, [location, navigate, params, options.group, projects, milestones]);
  const show = (column: (typeof options.columns)[number]) =>
    options.columns.includes(column);
  const columns = 1 + options.columns.length;
  function change(key: string, value: string) {
    const next = new URLSearchParams(latestParams.current);
    next.delete("cancelled");
    next.set(key, value);
    if (key === "project") next.delete("milestone");
    replaceParams(next);
  }
  return (
    <section
      ref={region}
      tabIndex={-1}
      className={`mx-auto flex min-h-0 w-full min-w-0 flex-1 flex-col ${options.view === "board" ? "pt-5" : "max-w-7xl py-5"}`}
      aria-labelledby="my-tasks-title"
      aria-busy={busy || loading || followUps.loading}
    >
      <div className="mb-5 flex shrink-0 items-center justify-end gap-3">
        <h1 id="my-tasks-title" className="sr-only">
          My tasks
        </h1>
        <div className="flex items-center gap-2">
          {manageable.length > 0 && (
            <Button ref={trigger} size="sm" disabled={busy || loading} onClick={() => setCreating("todo")}>
              New task
            </Button>
          )}
          <ViewSwitch
            label="Task layout"
            options={taskLayouts}
            value={options.view}
            onChange={(value) => change("view", value)}
          />
          <PersonalTaskViewMenu
            workspace={workspace}
            assigned={assigned}
            options={options}
            onChange={change}
            onReset={() => replaceParams(new URLSearchParams())}
          />
          <Button
            variant="outline"
            size="icon-sm"
            disabled={busy || loading}
            onClick={() => { followUps.reload(); onRefresh(); }}
            aria-label="Refresh tasks"
            title="Refresh tasks"
          >
            <IconRefresh aria-hidden="true" className="size-4" />
          </Button>
        </div>
      </div>
      {creating && manageable.length > 0 && (
        <TaskComposer
          workspace={projectWorkspace}
          projectId={selected?.id ?? null}
          initialStatus={creating}
          initialMilestoneId={options.milestone}
          busy={busy || loading}
          onSave={onCreate}
          onClose={() => setCreating(undefined)}
          onCloseAutoFocus={event => { event.preventDefault(); (boardOpener.current ?? trigger.current)?.focus(); boardOpener.current = null; }}
        />
      )}
      {!manageable.length && (
        <p className="mb-4 text-sm text-muted-foreground">
          {workspace.canManage
            ? "Create a project before adding tasks."
            : "Ask your department lead or a project manager to create and assign tasks."}
        </p>
      )}
      <div
        className={
          options.view === "board"
            ? "flex min-h-0 min-w-0 flex-1 flex-col"
            : "min-h-0 overflow-auto rounded-xl border bg-background [&>[data-slot=table-container]]:max-h-full [&>[data-slot=table-container]]:scroll-pt-10"
        }
      >
        {followUps.loading && !groups.length && !assigned.length ? (
          <p role="status" className="p-4 text-sm text-muted-foreground">{t("Loading tasks")}</p>
        ) : options.view === "board" ? (
          <TaskBoard
            recovery={recovery}
            onCreate={manageable.length ? (status, button) => { boardOpener.current = button; setCreating(status); } : undefined}
            tasks={groups.flatMap((group) => group.tasks)}
            workspace={workspace}
            busy={busy || loading}
            columns={options.columns}
            onOpen={onOpen}
            onStatusChange={onStatusChange}
            onSaveAssignees={onSaveAssignees}
            onSaveProperties={onSaveProperties}
          />
        ) : (
          <InlineTaskDrafts recovery={recovery} workspace={workspace} canAssign={show("assignee")}
            tasks={groups.flatMap(group => !group.label || disclosure.isOpen(group.id) ? group.tasks : [])}>
          {groups.length ? <Table>
            <TableHeader className="sticky top-0 z-20 bg-background">
              <TableRow>
                <TableHead className="min-w-64 px-4">Task</TableHead>
                {show("deadline") && (
                  <TableHead className="min-w-32">Due date</TableHead>
                )}
                {show("project") && (
                  <TableHead className="min-w-40">Project</TableHead>
                )}
                {show("milestone") && (
                  <TableHead className="min-w-40">Milestone</TableHead>
                )}
                {show("assignee") && (
                  <TableHead className="min-w-24">Assigned to</TableHead>
                )}
                {show("priority") && <TableHead>Priority</TableHead>}
                {show("partner") && <TableHead>Partner</TableHead>}
              </TableRow>
            </TableHeader>
            {groups.map((group) => (
              <TableBody key={group.id} aria-label={group.label || "Tasks"}>
                {group.label && (
                  <TableRow>
                    <TableCell colSpan={columns} className="p-0">
                      <ListGroup id={group.id} groups={disclosure} count={group.tasks.length}>{group.label}</ListGroup>
                    </TableCell>
                  </TableRow>
                )}
                {(!group.label || disclosure.isOpen(group.id)) && group.tasks.map((task) => {
                  const closed =
                    task.status === "done" || task.status === "cancelled";
                  const project = projects.get(task.projectId ?? "");
                  const candidate = milestones.get(task.milestoneId ?? "");
                  const milestone =
                    candidate?.projectId === task.projectId
                      ? candidate
                      : undefined;
                  return (
                    <TableRow
                      key={task.id}
                      className={closed ? "text-muted-foreground" : ""}
                    >
                      <TableCell className="px-4 py-3">
                        <div className="flex items-start gap-3">
                          <TaskStatusControl
                            key={task.followUpDealId ? task.revision : undefined}
                            task={task}
                            workspace={workspace}
                            busy={busy || loading}
                            onSave={onStatusChange}
                          />
                          <div className="min-w-0 pt-1">
                            <button
                              className={`text-left leading-5 underline-offset-4 hover:underline ${closed ? "line-through decoration-muted-foreground/50" : "font-medium"}`}
                              data-record-open={task.id}
                              onClick={() => onOpen(task)}
                            >
                              {task.title}
                            </button>
                            <TaskTypeLabel task={task} />
                            {task.status === "blocked" && (
                              <div className="mt-1 flex flex-wrap items-center gap-2">
                                <Badge variant="secondary" className="text-xs">
                                  Blocked
                                </Badge>
                                {task.blockedReason && (
                                  <span className="text-xs text-muted-foreground">
                                    {task.blockedReason}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </TableCell>
                      {show("deadline") && (
                        <TableCell
                          className={`whitespace-nowrap ${!closed && task.deadline && task.deadline < today ? "text-[oklch(0.577_0.245_27.325)] dark:text-[#D18A8A]" : "text-muted-foreground"}`}
                        >
                          {canManageTask(task, workspace) ? <MilestoneDateControl task={task} busy={busy || loading} onSave={onSaveProperties} /> : task.deadline
                            ? <time dateTime={task.deadline}>{projectDateLabel(task.deadline, language)}</time>
                            : "No due date"}
                        </TableCell>
                      )}
                      {show("project") && (
                        <TableCell>
                          {project ? (
                            <ProjectLink
                              className="inline-flex max-w-52 items-center gap-2 underline-offset-4 hover:underline"
                              title={project.name}
                              to={`/projects/${project.id}`}
                            >
                              <IconCube
                                aria-hidden="true"
                                className="size-4 shrink-0 text-muted-foreground"
                              />
                              <span className="truncate">{project.name}</span>
                            </ProjectLink>
                          ) : (
                            <span className="text-muted-foreground">
                              {task.followUpDealId ? t("Pipeline") : "No project"}
                            </span>
                          )}
                        </TableCell>
                      )}
                      {show("milestone") && (
                        <TableCell>
                          {milestone && project ? <MilestonePill milestone={milestone} projectId={project.id} /> : <span className="text-muted-foreground">No milestone</span>}
                        </TableCell>
                      )}
                      {show("assignee") && (
                        <TableCell>
                          <BoardAssignees task={task} workspace={workspace} busy={busy || loading} onSave={onSaveAssignees} onOpen={onOpen} />
                        </TableCell>
                      )}
                      {show("priority") && (
                        <TableCell>
                          {canManageTask(task, workspace) ? <MilestonePriorityControl task={task} busy={busy || loading} onSave={onSaveProperties} /> : <PriorityIndicator priority={task.priority} />}
                        </TableCell>
                      )}
                      {show("partner") && (
                        <TableCell>
                          {task.partnerName || (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })}
              </TableBody>
            ))}
          </Table> : (
          <Empty className="min-h-64">
            <EmptyHeader>
              <EmptyTitle>
                {assigned.length
                  ? "No matching tasks"
                  : "No tasks assigned to you"}
              </EmptyTitle>
              <EmptyDescription>
                {assigned.length
                  ? "Adjust the filters or view settings."
                  : "Tasks assigned to you will appear here."}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>)}
          </InlineTaskDrafts>
        )}
      </div>
      {options.view !== "board" && (
        <p className="mt-3 text-xs text-muted-foreground">
          {t("Select a status icon to update a task for all its assignees.")}{" "}
          {followUps.tasks.length > 0 && t("Open the Pipeline card to change or clear a follow-up.")}
        </p>
      )}
    </section>
  );
}
