import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { TaskListSkeleton } from "../MemberPlatform/LoadingSkeletons";
import { Button } from "@libs/components/ui/button";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { clearProjectWorkspaceCache, projectRepository, ProjectRequestError } from "../ProjectManagement/repository";
import type { ProjectMutation, ProjectWorkspace, Task } from "../ProjectManagement/types";
import type { SaveTaskStatus } from "../ProjectManagement/TaskStatus";
import { ProjectTaskList } from "./ProjectTaskList";
import { boardAssignmentMutation, boardPropertyMutation } from "../ProjectManagement/TaskBoard";
import { ProjectsPage } from "./ProjectsPage";
import { useWorkspace } from "./WorkspaceContext";
import { LoadDirectory } from "./DirectoryComponents";
import { departmentPath, type WorkspaceDirectory } from "./types";

function useDepartmentAccess() {
  const directory = useWorkspace()?.data;
  const { departmentId } = useParams();
  const navigate = useNavigate();
  const { t } = useMemberLanguage();
  const notify = useNotify();
  const department = directory?.departments.find(
    (item) => departmentPath(item.name) === `/departments/${departmentId}`,
  );
  const denied = Boolean(
    directory && (!department || (!directory.canManageProjects && !department.memberIds.includes(directory.viewerId))),
  );
  useEffect(() => {
    if (denied) {
      notify(t("Department access required"), t("You can open departments you belong to."), {
        variant: "error",
        href: null,
      });
      navigate("/departments", { replace: true });
    }
  }, [denied, navigate, notify, t]);
  return { directory, department, denied };
}

export function DepartmentProjectsPage() {
  const { department, denied } = useDepartmentAccess();
  if (denied) return null;
  if (!department) return <LoadDirectory title="Projects" columns={5} />;
  return <ProjectsPage departmentIdScope={department.id} />;
}

export function DepartmentTasksPage() {
  const { directory, department, denied } = useDepartmentAccess();
  const directorySession = useWorkspace();
  const [params] = useSearchParams();
  const { t } = useMemberLanguage();
  if (!directory) return directorySession?.loading
    ? <TaskListSkeleton department label={t("Loading department tasks")} board={params.get("view") === "board"} />
    : <Button variant="outline" onClick={() => void directorySession?.refresh()}>{t("Try again")}</Button>;
  if (denied || !department) return null;
  return <TeamTasks key={JSON.stringify([directory.viewerId, directory.season, department.id])} directory={directory} department={department} />;
}

function TeamTasks({ directory, department }: { directory: WorkspaceDirectory; department: WorkspaceDirectory["departments"][number] }) {
  const [params] = useSearchParams();
  const location = useLocation();
  const [workspace, setWorkspace] = useState<ProjectWorkspace | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const repository = useRef<ReturnType<typeof projectRepository> | null>(null);
  const alive = useRef(false);
  const generation = useRef(0);
  const saving = useRef(false);
  const navigate = useNavigate();
  const { t } = useMemberLanguage();
  const notify = useNotify();
  const refresh = useWorkspace()?.refresh;
  const denied = useCallback((error: unknown) => {
    if (!(error instanceof ProjectRequestError) || ![401, 403, 404].includes(error.status)) return false;
    generation.current++;
    clearProjectWorkspaceCache();
    setWorkspace(null);
    setLoading(false);
    if (error.status !== 401) void refresh?.();
    navigate(error.status === 401 ? "/login" : "/departments", { replace: true });
    return true;
  }, [navigate, refresh]);
  const checkScope = useCallback((work: ProjectWorkspace) => {
    if (work.viewerId !== directory.viewerId || (directory.season && work.season !== directory.season)) {
      throw new ProjectRequestError("Please reopen the workspace.", 403);
    }
    return work;
  }, [directory.viewerId, directory.season]);

  const getRepository = useCallback(
    () => (repository.current ??= projectRepository()),
    [],
  );
  const load = useCallback(async () => {
    if (!alive.current || saving.current) return;
    const current = ++generation.current;
    setLoading(true);
    try {
      const next = await (await getRepository()).load();
      if (alive.current && generation.current === current) setWorkspace(checkScope(next));
    } catch (error) {
      if (!alive.current || generation.current !== current) return;
      const revoked = denied(error);
      notify(t("Could not load department tasks"), error instanceof Error ? t(error.message) : t("Try again."), {
        variant: "error",
        href: null,
        action: revoked ? undefined : { label: t("Try again"), onClick: () => void load() },
      });
    } finally {
      if (alive.current && generation.current === current) setLoading(false);
    }
  }, [getRepository, checkScope, denied, notify, t]);

  useEffect(() => {
    alive.current = true;
    void load();
    return () => {
      alive.current = false;
      generation.current++;
    };
  }, [load]);

  const save = async (mutation: ProjectMutation) => {
    if (!alive.current || saving.current || loading || !workspace) return false;
    saving.current = true;
    setBusy(true);
    try {
      const next = await (await getRepository()).mutate(mutation);
      if (!alive.current) return false;
      setWorkspace(checkScope(next));
      return true;
    } catch (error) {
      if (!alive.current) return false;
      const revoked = denied(error);
      notify(t("Could not update task"), error instanceof Error ? t(error.message) : t("Try again."), {
        variant: "error",
        href: null,
        action: revoked ? undefined : { label: t("Reload"), onClick: () => void load() },
      });
      return false;
    } finally {
      saving.current = false;
      if (alive.current) setBusy(false);
    }
  };
  const saveStatus: SaveTaskStatus = (task, status, blockedReason) => save({ action: "set_status", id: task.id, expectedRevision: task.revision, status, blockedReason });

  if (!workspace) return loading ? <TaskListSkeleton department label={t("Loading department tasks")} board={params.get("view") === "board"} /> : <Button variant="outline" onClick={() => void load()}>{t("Try again")}</Button>;

  const projectIds = new Set(
    directory.projects
      .filter((project) => project.season === workspace.season && project.departments.includes(department.name))
      .map((project) => project.id),
  );
  const tasks = workspace.tasks.filter((task) => task.season === workspace.season && task.projectId && projectIds.has(task.projectId));
  const taskOnly = tasks.filter((task) => task.kind === "task");
  const milestones = tasks.filter((task) => task.kind === "milestone");
  const departmentWorkspace: ProjectWorkspace = {
    ...workspace,
    projects: workspace.projects.filter((project) => projectIds.has(project.id)),
    tasks,
  };
  return (
    <ProjectTaskList
      tasks={taskOnly}
      allTasks={taskOnly}
      milestones={milestones}
      selectedMilestone={null}
      workspace={departmentWorkspace}
      busy={busy || loading}
      canCreate={false}
      filterLabel={null}
      onClear={() => undefined}
      onOpen={(task: Task) => navigate(`/tasks/${task.id}`, { state: { from: location.pathname + location.search + location.hash } })}
      onStatusChange={saveStatus}
      onSaveAssignees={(task, assigneeIds) => save(boardAssignmentMutation(task, assigneeIds))}
      onSaveProperties={(task, changes) => save(boardPropertyMutation(task, changes))}
      onCreate={() => undefined}
      heading={t("Tasks")}
    />
  );
}
