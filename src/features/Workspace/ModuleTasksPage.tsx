import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { Button } from "@libs/components/ui/button";
import { TaskListSkeleton } from "../MemberPlatform/LoadingSkeletons";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { clearProjectWorkspaceCache, projectRepository, ProjectRequestError } from "../ProjectManagement/repository";
import { boardAssignmentMutation, boardPropertyMutation } from "../ProjectManagement/TaskBoard";
import type { ProjectModuleKey, ProjectMutation, ProjectWorkspace, Task } from "../ProjectManagement/types";
import { ProjectTaskList } from "./ProjectTaskList";
import { useWorkspace } from "./WorkspaceContext";
import { cleanModuleFilters, moduleTaskWorkspace } from "./module-task-scope";
import type { WorkspaceDirectory } from "./types";

function PendingTasks({ loading, retry }: { loading: boolean; retry: () => void }) {
  const { t } = useMemberLanguage();
  const location = useLocation();
  return loading
    ? <TaskListSkeleton label={t("Loading tasks")} board={new URLSearchParams(location.search).get("view") === "board"} />
    : <Button variant="outline" onClick={retry}>{t("Try again")}</Button>;
}

export default function ModuleTasksPage({ moduleKey }: { moduleKey: ProjectModuleKey }) {
  const session = useWorkspace();
  const directory = session?.data;
  if (!directory) return <PendingTasks loading={!!session?.loading} retry={() => void session?.refresh()} />;
  if (!directory.projectAccess) return <Navigate to="/projects" replace />;
  return <ModuleTasks key={[moduleKey, directory.viewerId, directory.season].join(":")}
    directory={directory} moduleKey={moduleKey} refresh={session.refresh} />;
}

// Store only the pending return target for this history entry. Never persist task IDs.
let returnTarget: { entry: string; viewer: string; season: string; taskId: string } | undefined;

function ModuleTasks({ directory, moduleKey, refresh }: {
  directory: WorkspaceDirectory;
  moduleKey: ProjectModuleKey;
  refresh: () => Promise<void>;
}) {
  const [work, setWork] = useState<ProjectWorkspace | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [denied, setDenied] = useState<number | null>(null);
  const alive = useRef(false);
  const saving = useRef(false);
  const { t } = useMemberLanguage();
  const notify = useNotify();
  const location = useLocation();
  const navigate = useNavigate();
  const list = useRef<HTMLDivElement>(null);

  const fail = useCallback((error: unknown, savingTask: boolean) => {
    const status = error instanceof ProjectRequestError ? error.status : 0;
    const forbidden = status === 401 || status === 403;
    if (!savingTask || forbidden || status === 404 || status === 409) {
      clearProjectWorkspaceCache();
      setWork(null);
    }
    if (forbidden) {
      setDenied(status);
      void refresh();
    } else if (savingTask && (status === 404 || status === 409)) void refresh();
    notify(t(savingTask ? "Could not update task" : "Could not load tasks"),
      error instanceof Error ? t(error.message) : t("Try again."), { variant: "error", href: null });
  }, [notify, refresh, t]);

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
  }, [directory, moduleKey, fail, denied, busy]);

  const workspace = useMemo(() => work && moduleTaskWorkspace(directory, work, moduleKey), [directory, work, moduleKey]);
  const cleaned = workspace && cleanModuleFilters(workspace, new URLSearchParams(location.search)).toString();
  useEffect(() => {
    if (cleaned !== null && cleaned !== new URLSearchParams(location.search).toString()) {
      navigate({ pathname: location.pathname, search: cleaned, hash: location.hash }, { replace: true, state: location.state });
    }
  }, [cleaned, location, navigate]);

  useEffect(() => {
    if (!workspace || !returnTarget || !list.current) return;
    const { entry, viewer, season, taskId } = returnTarget;
    returnTarget = undefined;
    if (entry !== location.key || viewer !== workspace.viewerId || season !== workspace.season) return;
    const opener = Array.from(list.current.querySelectorAll<HTMLButtonElement>("[data-task-open]"))
      .find(button => button.dataset.taskOpen === taskId);
    (opener ?? list.current.querySelector("input"))?.focus();
  }, [workspace, location.key]);

  function open(task: Task) {
    returnTarget = { entry: location.key, viewer: directory.viewerId, season: task.season, taskId: task.id };
    navigate(`/tasks/${task.id}`, { state: { from: location.pathname + location.search + location.hash } });
  }

  async function save(change: ProjectMutation) {
    if (saving.current || loading || !workspace || !("id" in change) ||
      !workspace.tasks.some(task => task.kind === "task" && task.id === change.id && task.revision === change.expectedRevision)) return false;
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
  if (!workspace) return <PendingTasks loading={loading} retry={() => { clearProjectWorkspaceCache(); void refresh(); }} />;
  const tasks = workspace.tasks.filter(item => item.kind === "task");
  return <div ref={list} className="h-full min-h-0 min-w-0">
    <ProjectTaskList
      moduleKey={moduleKey} tasks={tasks} allTasks={tasks}
      milestones={workspace.tasks.filter(item => item.kind === "milestone")}
      selectedMilestone={null} workspace={workspace} busy={busy || loading}
      canCreate={false} filterLabel={null} onClear={() => undefined} onCreate={() => undefined}
      onOpen={open}
      onStatusChange={(task, status, blockedReason) => save({ action: "set_status", id: task.id, expectedRevision: task.revision, status, blockedReason })}
      onSaveAssignees={(task, ids) => save(boardAssignmentMutation(task, ids))}
      onSaveProperties={(task, changes) => save(boardPropertyMutation(task, changes))}
      heading={t(moduleKey === "production" ? "Production tasks" : "Business & Marketing tasks")}
    />
  </div>;
}
