import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useNavigate } from "react-router-dom";
import { clearKeptRecords } from "../MemberPlatform/kept-records";
import { MEMBER_ACCESS_CHANGED } from "../MemberPlatform/member-access-api";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { taskScopeForPath } from "../ProjectManagement/task-scopes";
import { clearProjectWorkspaceCache, projectRepository } from "../ProjectManagement/repository";
import { workspaceRepository, WorkspaceRequestError } from "./repository";
import { clearDepartmentHomeCache } from "./department-home-repository";
import type { WorkspaceDirectory, WorkspaceRepository } from "./types";

function clearWorkCaches() {
  clearProjectWorkspaceCache();
  clearDepartmentHomeCache();
}

/** What the pages keep in memory is only for the access it was read with. */
const seenScope = (data: WorkspaceDirectory) => `${viewerScope(data)} ${data.projects.map(project => project.id).sort().join()}`;

// These pages also hold independent task or team responses. Discard those
// responses when visibility changes, while retaining editors on normal refreshes.
function accessScope(path: string, data?: WorkspaceDirectory | null) {
  if (!taskScopeForPath(path) && !/^\/(?:tasks|production\/bom|season-overview|finance\/purchases|members\/[^/]+|projects\/[^/]+|departments\/[^/]+)(?:\/|$)/.test(path)) return;
  return data ? viewerScope(data) : "pending";
}
function viewerScope(data: WorkspaceDirectory) {
  return JSON.stringify([
    data.viewerId, data.season, data.projectAccess, data.canManageProjects, data.taskLeadCategories,
    data.departments.map(team => [
      team.id, team.season, team.memberIds.includes(data.viewerId),
      team.viewerIds?.includes(data.viewerId), team.leadIds?.includes(data.viewerId) || team.leadId === data.viewerId,
    ]).sort(),
  ]);
}

// A new visible project does not invalidate an existing draft. Forget the
// mounted snapshot only when the old set loses a project or leadership right.
export function useWorkAccessKey(path: string, data?: WorkspaceDirectory | null) {
  const scope = accessScope(path, data);
  const projects = scope && data ? data.projects : undefined;
  const [previous, setPrevious] = useState({ scope, projects, revision: 0 });
  let revision = previous.revision;
  if (previous.scope !== scope || previous.projects !== projects) {
    if (previous.scope !== scope) revision++;
    else if (previous.projects && projects && data) {
      const visible = new Map(projects.map(project => [project.id, project]));
      const lost = previous.projects.some(project => {
        const current = visible.get(project.id);
        return !current || current.season !== project.season ||
          (project.leadIds?.includes(data.viewerId) && !current.leadIds?.includes(data.viewerId));
      });
      if (lost) revision++;
    }
    setPrevious({ scope, projects, revision });
  }
  return scope ? revision : undefined;
}

const Context = createContext<{
  data: WorkspaceDirectory | null;
  loading: boolean;
  refresh: () => Promise<void>;
  saveMember: WorkspaceRepository["saveMember"];
  saveProject: WorkspaceRepository["saveProject"];
  saveSpaceOrder: WorkspaceRepository["saveSpaceOrder"];
} | null>(null);
export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<WorkspaceDirectory | null>(null);
  const [loading, setLoading] = useState(true);
  const repository = useRef<Promise<WorkspaceRepository> | null>(null);
  const generation = useRef(0);
  const alive = useRef(false);
  const scope = useRef<string>(undefined);
  const notify = useNotify();
  const navigate = useNavigate();
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  const getRepository = useCallback(
    () => (repository.current ??= workspaceRepository()),
    [],
  );
  const failure = useCallback(
    (error: unknown) => {
      if (error instanceof WorkspaceRequestError && error.status === 401) {
        setData(null);
        navigateRef.current("/login", { replace: true });
      }
      notify(
        "Could not load workspace",
        error instanceof Error ? error.message : "Try again.",
        { id: "workspace-load", variant: "error", href: null,
          action: { label: "Try again", onClick: () => void refreshRef.current() } },
      );
    },
    [notify],
  );
  const show = useCallback((next: WorkspaceDirectory) => {
    const seen = seenScope(next);
    if (scope.current !== undefined && scope.current !== seen) clearKeptRecords();
    scope.current = seen;
    setData(next);
  }, []);
  const refresh = useCallback(async () => {
    const current = ++generation.current;
    setLoading(true);
    try {
      const next = await (await getRepository()).load();
      if (alive.current && current === generation.current) {
        show(next);
      }
    } catch (error) {
      if (alive.current && current === generation.current) {
        if (error instanceof WorkspaceRequestError && [401, 403].includes(error.status)) {
          clearWorkCaches();
          clearKeptRecords();
          setData(null);
        }
        failure(error);
      }
    } finally {
      if (alive.current && current === generation.current) setLoading(false);
    }
  }, [getRepository, failure, show]);
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;
  useEffect(() => {
    alive.current = true;
    void refresh();
    return () => {
      alive.current = false;
      generation.current++;
      clearWorkCaches();
      clearKeptRecords();
    };
  }, [refresh]);
  useEffect(() => {
    const updated = () => {
      clearWorkCaches();
      void refresh();
    };
    const accessChanged = () => {
      // An explicit grant change invalidates the open directory while we recheck it.
      setData(null);
      clearKeptRecords();
      updated();
    };
    // Directory reads also revalidate permissions and the active season.
    // Never apply the ordinary-record freshness window to this boundary.
    const onFocus = () => { if (!document.hidden) updated(); };
    window.addEventListener("helix-workspace-updated", updated);
    window.addEventListener(MEMBER_ACCESS_CHANGED, accessChanged);
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("helix-workspace-updated", updated);
      window.removeEventListener(MEMBER_ACCESS_CHANGED, accessChanged);
      window.removeEventListener("focus", onFocus);
    };
  }, [refresh]);
  useEffect(() => {
    if (!data?.projectAccess) return;
    let active = true;
    void projectRepository().then(repo => active ? repo.load() : undefined).catch(() => {});
    return () => { active = false; };
  }, [data?.viewerId, data?.season, data?.projectAccess]);
  async function save(change: Parameters<WorkspaceRepository["saveProject"]>[0] | Parameters<WorkspaceRepository["saveMember"]>[0]) {
    const current = ++generation.current;
    try {
      const repo = await getRepository();
      const next = await (change.action === "save_member" ? repo.saveMember(change) : repo.saveProject(change));
      if (alive.current) {
        clearWorkCaches();
        if (generation.current === current) show(next);
        else void refresh();
      }
      return next;
    } catch (error) {
      if (alive.current && current === generation.current &&
        error instanceof WorkspaceRequestError && [401, 403].includes(error.status)) {
        clearWorkCaches();
        clearKeptRecords();
        setData(null);
        void refresh();
      }
      throw error;
    } finally {
      if (alive.current && generation.current === current) setLoading(false);
    }
  }
  const saveSpaceOrder: WorkspaceRepository["saveSpaceOrder"] = async (order) => {
    const current = generation.current;
    const next = await (await getRepository()).saveSpaceOrder(order);
    if (alive.current && current === generation.current) setData(value => value && { ...value, spaceOrder: next.spaceOrder });
    return next;
  };
  return (
    <Context.Provider
      value={{ data, loading, refresh, saveMember: save, saveProject: save, saveSpaceOrder }}
    >
      {children}
    </Context.Provider>
  );
}
export const useWorkspace = () => useContext(Context);
