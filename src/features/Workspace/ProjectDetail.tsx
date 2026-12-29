import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { canBrowseProjectBom } from "../Bom/access";
import { ProjectBom } from "../Bom/ProjectBom";
import { ProjectComponents } from "../ProjectComponents/ProjectComponents";
import { canEditProject } from "./access";
import { ProjectPurchases } from "../Finance/ProjectPurchases";
import { isManagementMember } from "../Finance/purchase-access";
import { ProjectBudgetsPanel } from "../Finance/ProjectBudgetsPanel";
import { canAddTask, canManageProjectWork } from "../ProjectManagement/permissions";
import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@libs/components/ui/button";
import { Input } from "@libs/components/ui/input";
import { TaskListSkeleton, ActivitySkeleton } from "../MemberPlatform/LoadingSkeletons";
import { Textarea } from "@libs/components/ui/textarea";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@libs/components/ui/tabs";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@libs/components/ui/empty";
import { IconDiamonds } from "@tabler/icons-react";
import { TaskStatusIcon } from "../ProjectManagement/TaskStatus";
import { PriorityIndicator } from "../ProjectManagement/MilestoneTableControls";
import { AssigneeAvatars } from "../ProjectManagement/TaskAssignees";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import {
  projectRepository,
  ProjectRequestError,
} from "../ProjectManagement/repository";
import type {
  ProjectMutation,
  ProjectRepository,
  ProjectWorkspace,
  ProjectInput,
  Task,
  TaskInput,
} from "../ProjectManagement/types";
import { STATUS_LABELS } from "../ProjectManagement/types";
import { TaskComposer } from "../ProjectManagement/TaskComposer";
import { formatDate, validateProject } from "../ProjectManagement/model";
import { useWorkspace } from "./WorkspaceContext";
import type { WorkspaceDirectory, WorkspaceProject } from "./types";
import { type TaskStatus } from "../ProjectManagement/types";
import { ProjectTaskList } from "./ProjectTaskList";
import { boardAssignmentMutation, boardPropertyMutation } from "../ProjectManagement/TaskBoard";
import { ProjectSidebar } from "./ProjectSidebar";
import { DriveFilesSection } from "../ProjectManagement/DriveFilesSection";

function InlineProjectField({
  label,
  value,
  placeholder,
  multiline = false,
  disabled,
  onSave,
}: {
  label: string;
  value: string;
  placeholder: string;
  multiline?: boolean;
  disabled: boolean;
  onSave: (value: string) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  useEffect(() => {
    if (!editing) setDraft(value);
  }, [editing, value]);

  if (!editing) {
    return (
      <button
        type="button"
        className="rounded-sm text-left outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        disabled={disabled}
        aria-label={`Edit project ${label.toLowerCase()}`}
        onClick={() => setEditing(true)}
      >
        {value || <span className="text-muted-foreground">{placeholder}</span>}
      </button>
    );
  }

  const Field = multiline ? Textarea : Input;
  return (
    <div className="space-y-2">
      <Field
        autoFocus
        aria-label={`Project ${label.toLowerCase()}`}
        value={draft}
        maxLength={multiline ? 2000 : 200}
        rows={multiline ? 3 : undefined}
        disabled={disabled}
        onChange={(event) => setDraft(event.target.value)}
      />
      <div className="flex gap-2">
        <Button
          type="button"
          size="sm"
          disabled={disabled || (!multiline && !draft.trim()) || draft === value}
          onClick={() => void onSave(draft).then(saved => { if (saved) setEditing(false); })}
        >
          Save
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={disabled}
          onClick={() => { setDraft(value); setEditing(false); }}
        >
          Cancel
        </Button>
      </div>
    </div>
  );
}

export function ProjectDetail({
  project,
  directory,
}: {
  project: WorkspaceProject;
  directory: WorkspaceDirectory;
}) {
  const [workspace, setWorkspace] = useState<ProjectWorkspace | null>(null);
  const [loading, setLoading] = useState(directory.projectAccess);
  const [denied, setDenied] = useState(!directory.projectAccess);
  const [busy, setBusy] = useState(false);
  const taskOpener = useRef<HTMLButtonElement | null>(null);
  const [initialStatus, setInitialStatus] = useState<TaskInput["status"]>("todo");
  const [composer, setComposer] = useState<TaskInput["kind"] | null>(null);
  const repository = useRef<Promise<ProjectRepository> | null>(null);
  const generation = useRef(0);
  const alive = useRef(false);
  const saving = useRef(false);
  const [params] = useSearchParams();
  const { t } = useMemberLanguage();
  const showBom = canBrowseProjectBom(directory, project.id);
  const showDesign = directory.projectAccess && project.moduleKeys.includes("production");
  const selectedTab = params.get("tab");
  const tab =
    selectedTab === "overview" || selectedTab === "activity" || selectedTab === "files" || selectedTab === "budget" || (selectedTab === "design" && showDesign) || (selectedTab === "bom" && showBom)
      ? selectedTab
      : "tasks";
  const stackOnNarrow = tab === "design" || tab === "files" || tab === "budget" || tab === "bom";
  const directorySession = useWorkspace();
  const notify = useNotify();
  const navigate = useNavigate();
  const location = useLocation();
  const getRepository = useCallback(
    () => (repository.current ??= projectRepository()),
    [],
  );
  const load = useCallback(async () => {
    if (saving.current) return;
    const current = ++generation.current;
    if (!directory.projectAccess) {
      setWorkspace(null);
      setDenied(true);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const next = await (await getRepository()).load();
      if (alive.current && current === generation.current) {
        setWorkspace(next);
        setDenied(false);
      }
    } catch (error) {
      if (!alive.current || current !== generation.current) return;
      setWorkspace(null);
      const forbidden =
        error instanceof ProjectRequestError &&
        [401, 403].includes(error.status);
      setDenied(forbidden);
      notify(
        "Could not load project tasks",
        error instanceof Error ? error.message : "Try again.",
        {
          variant: "error",
          href: null,
          ...(!forbidden
            ? { action: { label: "Try again", onClick: () => void load() } }
            : {}),
        },
      );
      if (error instanceof ProjectRequestError && error.status === 401)
        navigate("/login", { replace: true });
    } finally {
      if (alive.current && current === generation.current) setLoading(false);
    }
  }, [directory.projectAccess, getRepository, notify, navigate]);
  useEffect(() => {
    alive.current = true;
    void load();
    return () => {
      alive.current = false;
      generation.current++;
    };
  }, [load, project.id]);
  const tasks = (workspace?.tasks ?? [])
    .filter((item) => item.projectId === project.id && item.kind === "task")
    .sort(
      (a, b) =>
        (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999") ||
        a.title.localeCompare(b.title),
    );
  const milestones = (workspace?.tasks ?? [])
    .filter(
      (item) => item.projectId === project.id && item.kind === "milestone",
    )
    .sort(
      (a, b) =>
        (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999") ||
        a.title.localeCompare(b.title),
    );
  const requestedMilestone = params.get("milestone");
  const selectedMilestone =
    requestedMilestone === "none" ||
    milestones.some((item) => item.id === requestedMilestone)
      ? requestedMilestone
      : null;
  const selected = milestones.find((item) => item.id === selectedMilestone);
  const filtered = tasks.filter(
    (item) =>
      !selectedMilestone ||
      (selectedMilestone === "none"
        ? !item.milestoneId
        : item.milestoneId === selectedMilestone),
  );
  const canCreate = !!workspace && canAddTask(project, workspace);
  const canCreateMilestone = !!workspace && canManageProjectWork(project, workspace);
  const canEdit = canEditProject(project, directory);
  function updateView(next: URLSearchParams) {
    navigate({ search: next.toString(), hash: location.hash }, {
      state: location.state,
      replace: Boolean(location.state?.from),
    });
  }
  function selectTab(value: string) {
    const next = new URLSearchParams(params);
    next.delete("component");
    if (value === "tasks") next.delete("tab");
    else next.set("tab", value);
    updateView(next);
  }
  function selectMilestone(id: string) {
    const next = new URLSearchParams(params);
    if (selectedMilestone === id) next.delete("milestone");
    else next.set("milestone", id);
    next.delete("tab");
    updateView(next);
  }
  function clearMilestone() {
    const next = new URLSearchParams(params);
    next.delete("milestone");
    updateView(next);
  }
  async function save(change: ProjectMutation): Promise<boolean> {
    if (saving.current) return false;
    saving.current = true;
    setBusy(true);
    const current = ++generation.current;
    try {
      if (change.action === "save_project") {
        if (!directorySession) return false;
        const next = await directorySession.saveProject(change);
        if (!alive.current || generation.current !== current) return false;
        setWorkspace((value) =>
          value ? { ...value, projects: next.projects } : value,
        );
      } else {
        const next = await (await getRepository()).mutate(change);
        if (!alive.current || generation.current !== current) return false;
        setWorkspace(next);
        void directorySession?.refresh();
      }
      if (change.action === "delete_project") {
        void directorySession?.refresh();
        navigate("/projects", { replace: true });
      }
      return true;
    } catch (error) {
      if (alive.current) {
        notify(
          t(change.action === "delete_project" ? "Could not delete project"
            : change.action === "save_project" ? "Could not save project"
            : change.action === "delete_task" ? "Could not delete task" : "Could not save task"),
          error instanceof Error ? t(error.message) : t("Try again."),
          { variant: "error", href: null },
        );
        if (
          error instanceof ProjectRequestError &&
          [401, 403].includes(error.status)
        ) {
          setWorkspace(null);
          setDenied(true);
          setComposer(null);
          if (error.status === 401) navigate("/login", { replace: true });
        }
      }
      return false;
    } finally {
      saving.current = false;
      if (alive.current) {
        setBusy(false);
        setLoading(false);
      }
    }
  }
  async function saveProjectProperties(changes: Partial<ProjectInput>) {
    try {
      return await save({
        action: "save_project",
        id: project.id,
        expectedRevision: project.revision,
        project: validateProject({ ...project, ...changes }),
      });
    } catch (error) {
      notify(
        "Could not save project",
        error instanceof Error
          ? error.message
          : "Check the project details and try again.",
        { variant: "error", href: null },
      );
      return false;
    }
  }
  function openTask(id: string) {
    navigate(`/tasks/${id}`, { state: { from: `${location.pathname}${location.search}` } });
  }
  function changeStatus(task: Task, status: TaskStatus, blockedReason: string) {
    return save({
      action: "set_status",
      id: task.id,
      expectedRevision: task.revision,
      status,
      blockedReason,
    });
  }
  const projectWork = [...tasks, ...milestones];
  const taskIds = new Set(projectWork.map((task) => task.id));
  const events = (workspace?.progressEvents ?? [])
    .filter((event) => taskIds.has(event.taskId))
    .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt))
    .slice(0, 50);
  const accessState = (
    <Empty className="min-h-64 border">
      <EmptyHeader>
        <EmptyTitle>
          {denied
            ? "Project task access required"
            : "Could not load project tasks"}
        </EmptyTitle>
        <EmptyDescription>
          {denied
            ? "Contact a Helix administrator to request project management access."
            : "Try loading this project again."}
        </EmptyDescription>
      </EmptyHeader>
      {!denied && (
        <Button variant="outline" onClick={() => void load()}>
          Try again
        </Button>
      )}
    </Empty>
  );
  return (
    <section
      aria-label={`${project.name} project`}
      data-project-progress
      aria-busy={busy || loading}
      className="flex min-h-0 flex-1 flex-col pb-8 md:overflow-hidden md:pb-0"
    >
      <h1 className="sr-only">{project.name}</h1>
      <Tabs value={tab} onValueChange={selectTab} className="min-h-0 flex-1 flex-col">
        <TabsList
          aria-label="Project views"
          className="group-data-horizontal/tabs:h-auto max-w-full shrink-0 flex-wrap gap-1 rounded-none bg-transparent p-0"
        >
          {[
            ["overview", "Overview"],
            ...(showDesign ? [["design", t("Design")]] : []),
            ["activity", "Activity"],
            ["tasks", "Tasks"],
            ["files", t("Files")],
            ["budget", "Budget"],
            ...(showBom ? [["bom", t("Bill of materials")]] : []),
          ].map(([value, label]) => (
            <TabsTrigger
              key={value}
              value={value}
              className="h-8 flex-none rounded-full border-border bg-transparent px-3 py-0 text-muted-foreground data-[state=active]:bg-muted data-[state=active]:text-foreground"
            >
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value={tab} className="mt-4 md:min-h-0 md:overflow-hidden">
          <div className={`grid min-w-0 gap-6 md:h-full md:min-h-0 ${stackOnNarrow ? "md:auto-rows-max md:overflow-y-auto xl:auto-rows-auto xl:grid-cols-[minmax(0,1fr)_21rem] xl:overflow-hidden" : "md:grid-cols-[minmax(0,1fr)_18rem] xl:grid-cols-[minmax(0,1fr)_21rem]"}`}>
            <div
              tabIndex={0}
              role="region"
              aria-label="Project content"
              className={`min-w-0 md:overscroll-y-contain md:pb-2 md:pr-2 ${stackOnNarrow ? "xl:min-h-0 xl:overflow-y-auto" : "md:min-h-0"} ${stackOnNarrow ? "" : tab === "tasks" ? "md:flex md:flex-col md:overflow-hidden" : "md:overflow-y-auto"}`}
            >
              {tab === "overview" ? (
                <section aria-label="Project overview" className="mx-auto max-w-4xl space-y-8 py-4">
                  <div className="space-y-3">
                    <h2 className="text-2xl font-semibold tracking-tight">
                      {canEdit ? <InlineProjectField label="name" value={project.name} placeholder="Project name" disabled={busy} onSave={value => saveProjectProperties({ name: value })} /> : project.name}
                    </h2>
                    <div className="text-sm leading-relaxed text-muted-foreground">
                      {canEdit ? <InlineProjectField label="description" value={project.description} placeholder="Add a project description…" multiline disabled={busy} onSave={value => saveProjectProperties({ description: value })} /> : <p className="whitespace-pre-wrap">{project.description || "No project description yet."}</p>}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-3 text-sm" aria-label="Project summary">
                    <span className="text-muted-foreground">Properties</span>
                    <span className="inline-flex items-center gap-2"><TaskStatusIcon status={project.status ?? "todo"} />{STATUS_LABELS[project.status ?? "todo"]}</span>
                    <span className="inline-flex items-center gap-2"><PriorityIndicator priority={project.priority ?? "normal"} />{project.priority === "normal" || !project.priority ? "Medium" : project.priority[0].toUpperCase() + project.priority.slice(1)}</span>
                    <AssigneeAvatars assigneeIds={project.leadIds ?? []} members={directory.members} assignmentRole="lead" showNames />
                    <span className="text-muted-foreground">{formatDate(project.startDate ?? null)} – {formatDate(project.deadline)}</span>
                  </div>
                  <button type="button" onClick={() => selectTab("activity")} className="w-full rounded-xl border px-4 py-5 text-sm text-muted-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">View project activity</button>
                  {isManagementMember(directory) && project.leadIds?.includes(directory.viewerId) && <ProjectPurchases projectId={project.id} />}
                </section>
              ) : tab === "bom" ? (
                <ProjectBom key={project.id} projectId={project.id} />
              ) : tab === "files" ? (
                <div className="mx-auto max-w-4xl py-4"><DriveFilesSection key={project.id} target={{ projectId: project.id }} /></div>
              ) : tab === "design" ? (
                <ProjectComponents key={project.id} project={project} directory={directory} />
              ) : tab === "budget" ? (
                <ProjectBudgetsPanel projectId={project.id} title="Budget" />
              ) : loading && !workspace ? (
                tab === "activity" ? <ActivitySkeleton /> : <TaskListSkeleton label="Loading project tasks" board={params.get("view") === "board"} />
              ) : !workspace ? (
                accessState
              ) : tab === "activity" ? (
                <section aria-label="Project activity" className="mx-auto max-w-4xl space-y-6 py-4">
                  <div className="space-y-1"><h2 className="text-base font-medium">Activity</h2><p className="text-sm text-muted-foreground">Status history for this project’s tasks and milestones.</p></div>
                  {events.length ? <ul className="space-y-1">{events.map((event, index) => {
                    const item = projectWork.find(work => work.id === event.taskId);
                    if (!item) return null;
                    return <li key={`${event.taskId}-${event.recordedAt}-${index}`} className="flex items-start gap-2.5 py-2 text-sm text-muted-foreground">
                      {event.kind === "milestone" ? <IconDiamonds aria-hidden="true" className="mt-0.5 size-4 shrink-0" /> : <span className="mt-0.5 shrink-0"><TaskStatusIcon status={event.status} /></span>}
                      <span className="min-w-0"><button type="button" className="text-left font-medium text-foreground hover:underline" onClick={() => openTask(event.taskId)}>{item.title}</button>{" · "}{event.kind === "milestone" ? "Milestone" : "Task"} status recorded as {STATUS_LABELS[event.status]}{" · "}<time dateTime={event.recordedAt}>{new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Oslo" }).format(new Date(event.recordedAt))}</time></span>
                    </li>;
                  })}</ul> : <Empty className="min-h-48 border"><EmptyHeader><EmptyTitle>No recorded activity yet</EmptyTitle></EmptyHeader></Empty>}
                </section>
              ) : (
                <div className="flex min-h-0 flex-1 flex-col">
                <ProjectTaskList
                  key={project.id}
                  tasks={filtered}
                  allTasks={tasks}
                  milestones={milestones}
                  selectedMilestone={selectedMilestone}
                  workspace={workspace}
                  busy={busy}
                  canCreate={canCreate}
                  filterLabel={
                    selectedMilestone === "none"
                      ? "No milestone"
                      : (selected?.title ?? null)
                  }
                  onClear={clearMilestone}
                  onOpen={item => openTask(item.id)}
                  onStatusChange={changeStatus}
                  onSaveAssignees={(task, assigneeIds) => save(boardAssignmentMutation(task, assigneeIds))}
                  onSaveProperties={(task, changes) => save(boardPropertyMutation(task, changes))}
                  onCreate={(status, opener) => { taskOpener.current = opener; setInitialStatus(status); setComposer("task"); }}
                />
                </div>
              )}
            </div>
            <ProjectSidebar
              stackOnNarrow={stackOnNarrow}
              project={project}
              directory={directory}
              workspace={workspace}
              tasks={tasks}
              milestones={milestones}
              selectedMilestone={selectedMilestone}
              onSelect={selectMilestone}
              onSaveProject={saveProjectProperties}
              canEdit={canEdit}
              canCreate={canCreateMilestone}
              busy={busy}
              onCreateMilestone={() => setComposer("milestone")}
            />
          </div>
        </TabsContent>
      </Tabs>
      {composer && workspace && (composer === "milestone" ? canCreateMilestone : canCreate) && (
        <TaskComposer
          initialKind={composer}
          initialStatus={composer === "task" ? initialStatus : "todo"}
          onCloseAutoFocus={event => {
            if (taskOpener.current?.isConnected) { event.preventDefault(); taskOpener.current.focus(); }
            taskOpener.current = null;
          }}
          initialMilestoneId={selected?.id ?? null}
          workspace={workspace}
          category={project.category}
          projectId={project.id}
          busy={busy}
          onSave={save}
          onClose={() => setComposer(null)}
        />
      )}
    </section>
  );
}
