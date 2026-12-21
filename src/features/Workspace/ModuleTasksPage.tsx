import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { Button } from "@libs/components/ui/button";
import { useManufacturingDrawings } from "../Bom/useManufacturingDrawings";
import { TaskListSkeleton } from "../MemberPlatform/LoadingSkeletons";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { clearProjectWorkspaceCache, projectRepository, ProjectRequestError } from "../ProjectManagement/repository";
import { boardAssignmentMutation, boardPropertyMutation } from "../ProjectManagement/TaskBoard";
import { TaskComposer } from "../ProjectManagement/TaskComposer";
import { canManageProject } from "../ProjectManagement/permissions";
import { taskScopes, type TaskScope } from "../ProjectManagement/task-scopes";
import type { ProjectMutation, ProjectWorkspace, Task } from "../ProjectManagement/types";
import { ProjectTaskList } from "./ProjectTaskList";
import { useWorkspace } from "./WorkspaceContext";
import { cleanModuleFilters, moduleTaskWorkspace } from "./module-task-scope";
import type { WorkspaceDirectory } from "./types";

function PendingTasks({ moduleKey, loading, retry }: { moduleKey: TaskScope; loading: boolean; retry: () => void }) {
  const { t } = useMemberLanguage();
  const location = useLocation();
  return loading
    ? <TaskListSkeleton moduleTitle={t(taskScopes[moduleKey].title)} label={t("Loading tasks")} board={new URLSearchParams(location.search).get("view") === "board"} />
    : <Button variant="outline" onClick={retry}>{t("Try again")}</Button>;
}

export default function ModuleTasksPage({ moduleKey }: { moduleKey: TaskScope }) {
  const session = useWorkspace();
  const directory = session?.data;
  if (!directory) return <PendingTasks moduleKey={moduleKey} loading={!!session?.loading} retry={() => void session?.refresh()} />;
  if (!directory.projectAccess) return <Navigate to="/projects" replace />;
  return <ModuleTasks key={[moduleKey, directory.viewerId, directory.season].join(":")}
    directory={directory} moduleKey={moduleKey} refresh={session.refresh} />;
}

function ModuleTasks({ directory, moduleKey, refresh }: {
  directory: WorkspaceDirectory;
  moduleKey: TaskScope;
  refresh: () => Promise<void>;
}) {
  const [work, setWork] = useState<ProjectWorkspace | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const [denied, setDenied] = useState<number | null>(null);
  const alive = useRef(false);
  const saving = useRef(false);
  const [creating, setCreating] = useState<Task["status"]>();
  const opener = useRef<HTMLButtonElement | null>(null);
  const [restoreFocus, setRestoreFocus] = useState(false);

  // Saving refreshes the workspace and temporarily disables the list and board triggers.
  useEffect(() => {
    if (!restoreFocus || loading || busy) return;
    opener.current?.focus();
    opener.current = null;
    setRestoreFocus(false);
  }, [restoreFocus, loading, busy]);

  const { t } = useMemberLanguage();
  const notify = useNotify();
  const location = useLocation();
  const navigate = useNavigate();

  // A failed write may already have committed. Recover by reading current
  // permissions and revisions, never by replaying a captured mutation.
  const retryLoad = useCallback(() => {
    if (!alive.current || saving.current) return;
    clearProjectWorkspaceCache();
    setLoading(true);
    setReload(current => current + 1);
    void refresh();
  }, [refresh]);

  const fail = useCallback((error: unknown, savingTask = false) => {
    const status = error instanceof ProjectRequestError ? error.status : 0;
    const forbidden = status === 401 || status === 403;
    const transient = !status || status === 408 || status === 429 || status >= 500;
    if (!savingTask || forbidden || status === 404 || status === 409) clearProjectWorkspaceCache();
    if (forbidden || status === 404 || (!savingTask && !transient)) setWork(null);
    if (forbidden) {
      setDenied(status);
      void refresh();
    } else if (savingTask && (status === 404 || status === 409)) {
      // Leave the board mounted while its authorized replacement loads.
      setLoading(true);
      setReload(current => current + 1);
      void refresh();
    }
    notify(t(savingTask ? "Could not update task" : "Could not load tasks"),
      error instanceof Error ? t(error.message) : t("Try again."), {
        variant: "error", href: null,
        ...(transient ? { action: { label: t("Reload tasks"), onClick: retryLoad } } : {}),
      });
  }, [notify, refresh, retryLoad, t]);

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  useEffect(() => {
    if (denied || busy) return;
    let active = true;
    setLoading(true);
    void projectRepository().then(repo => repo.load()).then(next => {
      if (!active) return;
      if (next.viewerId !== directory.viewerId || (directory.season && next.season !== directory.season)) {
        clearProjectWorkspaceCache();
        setWork(null);
      } else setWork(next);
    }).catch(error => {
      if (active) fail(error, false);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [directory, moduleKey, fail, denied, busy, reload]);

  const workspace = useMemo(() => work && moduleTaskWorkspace(directory, work, moduleKey), [directory, work, moduleKey]);
  const renderReference = useManufacturingDrawings(directory, moduleKey === "production" ? workspace : null, fail);
  const cleaned = workspace && cleanModuleFilters(workspace, new URLSearchParams(location.search)).toString();
  useEffect(() => {
    if (cleaned !== null && cleaned !== new URLSearchParams(location.search).toString()) {
      navigate({ pathname: location.pathname, search: cleaned, hash: location.hash }, { replace: true, state: location.state });
    }
  }, [cleaned, location, navigate]);

  function open(task: Task) {
    navigate(`/tasks/${task.id}`, { state: { from: location.pathname + location.search + location.hash } });
  }

  const manageable = moduleKey === "finance" && workspace
    ? workspace.projects.filter(project => canManageProject(project, workspace)) : [];

  async function save(change: ProjectMutation) {
    if (saving.current || loading || !workspace || !("id" in change)) return false;
    if (change.action === "save_task" && change.expectedRevision === 0) {
      if (change.task.kind !== "task" || !manageable.some(project => project.id === change.task.projectId)) return false;
    } else if (!workspace.tasks.some(task => task.kind === "task" && task.id === change.id && task.revision === change.expectedRevision)) return false;
    saving.current = true;
    setBusy(true);
    try {
      const next = await (await projectRepository()).mutate(change);
      if (!alive.current) return false;
      setWork(next);
      window.dispatchEvent(new Event("helix-workspace-updated"));
      return true;
    } catch (error) {
      if (alive.current) fail(error, true);
      return false;
    } finally {
      saving.current = false;
      if (alive.current) setBusy(false);
    }
  }

  if (denied) return <Navigate replace to={denied === 401 ? "/login" : "/projects"} />;
  if (!workspace) return <PendingTasks moduleKey={moduleKey} loading={loading} retry={retryLoad} />;
  const tasks = workspace.tasks.filter(item => item.kind === "task");
  return <div className="h-full min-h-0 min-w-0">
    <ProjectTaskList
      renderReference={renderReference}
      moduleKey={moduleKey} tasks={tasks} allTasks={tasks}
      milestones={workspace.tasks.filter(item => item.kind === "milestone")}
      selectedMilestone={null} workspace={workspace} busy={busy || loading}
      canCreate={manageable.length > 0} filterLabel={null} onClear={() => undefined}
      onCreate={(status, trigger) => { opener.current = trigger; setCreating(status); }}
      onOpen={open}
      onStatusChange={(task, status, blockedReason) => save({ action: "set_status", id: task.id, expectedRevision: task.revision, status, blockedReason })}
      onSaveAssignees={(task, ids) => save(boardAssignmentMutation(task, ids))}
      onSaveProperties={(task, changes) => save(boardPropertyMutation(task, changes))}
      heading={t(taskScopes[moduleKey].title)}
    />
    {creating && manageable.length > 0 && (
      <TaskComposer
        allowMilestones={false}
        workspace={workspace}
        projectId={new URLSearchParams(location.search).get("project")}
        initialStatus={creating}
        busy={busy || loading}
        onSave={save}
        onClose={() => setCreating(undefined)}
        onCloseAutoFocus={event => { event.preventDefault(); setRestoreFocus(true); }}
      />
    )}
  </div>;
}
